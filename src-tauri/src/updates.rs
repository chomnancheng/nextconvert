//! Manual update check / download: reads `latest.json` from the release bucket (S3-compatible, public read),
//! falling back to GitHub Releases. The installer is downloaded and opened by the user (builds are unsigned).

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::LazyLock;

const GITHUB_OWNER: &str = "chomnancheng";
const GITHUB_REPO: &str = "nextconvert";
const UA: &str = "nextconvert-updater";
/// Written by `.github/workflows/build-desktop.yml` (job `publish-bucket`) after the installers are uploaded.
const BUCKET_MANIFEST_URL: &str =
    "https://br-aged-tooth-bi13xagw.storage.c-5.ap-southeast-1.aws.neon.tech/next-convert/nextconvert/latest.json";

/// `latest.json` in the bucket: `{ "version", "notes", "pub_date", "assets": [{ "name", "url" }] }`.
#[derive(Debug, Deserialize)]
struct BucketManifest {
    version: String,
    #[serde(default)]
    assets: Vec<ReleaseAsset>,
}

#[derive(Debug, Deserialize)]
struct ReleaseAsset {
    name: String,
    #[serde(alias = "url")]
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    assets: Vec<ReleaseAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubTag {
    name: String,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub ok: bool,
    pub has_update: bool,
    pub current_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDownloadResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn parse_version(v: &str) -> Vec<u64> {
    v.trim_start_matches(['v', 'V']).split('.').map(|x| x.parse().unwrap_or(0)).collect()
}

fn is_version_newer(latest: &str, current: &str) -> bool {
    let (a, b) = (parse_version(latest), parse_version(current));
    for i in 0..a.len().max(b.len()) {
        let (av, bv) = (a.get(i).copied().unwrap_or(0), b.get(i).copied().unwrap_or(0));
        if av != bv {
            return av > bv;
        }
    }
    false
}

fn version_from_asset_name(name: &str) -> Option<String> {
    static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+\.\d+\.\d+)").unwrap());
    RE.captures(name).map(|m| m[1].to_owned())
}

fn strip_v(tag: &str) -> String {
    tag.trim_start_matches(['v', 'V']).to_owned()
}

fn client(follow_redirects: bool) -> reqwest::Result<reqwest::Client> {
    let mut b = reqwest::Client::builder().user_agent(UA);
    if !follow_redirects {
        b = b.redirect(reqwest::redirect::Policy::none());
    }
    b.build()
}

async fn fetch_api(path: &str) -> Result<(u16, String), String> {
    let res = client(true)
        .map_err(|e| e.to_string())?
        .get(format!("https://api.github.com{path}"))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    Ok((status, res.text().await.unwrap_or_default()))
}

async fn fetch_latest_tag_from_redirect() -> Result<String, String> {
    static TAG: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"/tag/([^/?#]+)").unwrap());
    let res = client(false)
        .map_err(|e| e.to_string())?
        .get(format!("https://github.com/{GITHUB_OWNER}/{GITHUB_REPO}/releases/latest"))
        .header("Accept", "text/html")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let loc = res.headers().get("location").and_then(|v| v.to_str().ok()).unwrap_or("");
    TAG.captures(loc)
        .map(|m| m[1].replace("%2B", "+"))
        .ok_or_else(|| "Could not resolve latest release tag from redirect.".into())
}

async fn fetch_latest_release() -> Result<GithubRelease, String> {
    let (status, body) = fetch_api(&format!("/repos/{GITHUB_OWNER}/{GITHUB_REPO}/releases/latest")).await?;
    if status == 200 {
        return serde_json::from_str(&body).map_err(|_| "Failed to parse GitHub latest release response.".into());
    }

    // No published release yet → 404; rate-limited → 403. Fall back to tags / redirect.
    let mut fallback: Option<String> = None;
    if status == 404 {
        if let Ok((200, tags)) = fetch_api(&format!("/repos/{GITHUB_OWNER}/{GITHUB_REPO}/tags?per_page=1")).await {
            let parsed: Vec<GithubTag> =
                serde_json::from_str(&tags).map_err(|_| "Failed to parse GitHub tags response.".to_string())?;
            fallback = parsed.into_iter().next().map(|t| t.name).filter(|n| !n.is_empty());
        }
    }
    if fallback.is_none() {
        fallback = fetch_latest_tag_from_redirect().await.ok();
    }
    match fallback {
        Some(tag_name) => Ok(GithubRelease { tag_name, assets: vec![] }),
        None => Err(format!(
            "GitHub API failed ({status}): {}",
            body.chars().take(200).collect::<String>()
        )),
    }
}

fn manifest_url() -> String {
    std::env::var("NEXTCONVERT_UPDATE_URL").ok().filter(|u| !u.is_empty()).unwrap_or_else(|| BUCKET_MANIFEST_URL.into())
}

async fn fetch_bucket_release() -> Result<GithubRelease, String> {
    let res = client(true)
        .map_err(|e| e.to_string())?
        .get(manifest_url())
        .header("Cache-Control", "no-cache")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Update manifest returned {}.", res.status().as_u16()));
    }
    let m: BucketManifest = res.json().await.map_err(|_| "Failed to parse update manifest.".to_string())?;
    if m.assets.is_empty() {
        return Err("Update manifest has no installers.".into());
    }
    Ok(GithubRelease { tag_name: m.version, assets: m.assets })
}

/// Bucket first (no rate limits, the primary release channel); GitHub when it is unreachable or empty.
async fn fetch_latest() -> Result<GithubRelease, String> {
    match fetch_bucket_release().await {
        Ok(r) if choose_asset(&r.assets).is_some() => Ok(r),
        _ => fetch_latest_release().await,
    }
}

/// Picks the installer for this OS/arch. Accepts Tauri (`_aarch64.dmg`, `_x64.dmg`,
/// `-setup.exe`) and legacy electron-builder (`-arm64.dmg`) names.
fn choose_asset(assets: &[ReleaseAsset]) -> Option<&ReleaseAsset> {
    if cfg!(windows) {
        return assets.iter().find(|a| a.name.ends_with(".exe") && !a.name.ends_with(".blockmap"));
    }
    if cfg!(target_os = "macos") {
        let dmgs = || assets.iter().filter(|a| a.name.ends_with(".dmg"));
        let is_arm = |n: &str| n.contains("arm64") || n.contains("aarch64");
        if cfg!(target_arch = "aarch64") {
            return dmgs().find(|a| is_arm(&a.name));
        }
        return dmgs().find(|a| !is_arm(&a.name)).or_else(|| dmgs().next());
    }
    None
}

pub async fn check(current_version: String) -> UpdateCheckResult {
    match fetch_latest().await {
        Ok(latest) => {
            // Prefer version from the downloadable installer name to avoid loops when tag and app drift.
            let latest_version = choose_asset(&latest.assets)
                .and_then(|a| version_from_asset_name(&a.name))
                .unwrap_or_else(|| strip_v(&latest.tag_name));
            UpdateCheckResult {
                ok: true,
                has_update: is_version_newer(&latest_version, &current_version),
                current_version,
                latest_version: Some(latest_version),
                error: None,
            }
        }
        Err(e) => UpdateCheckResult { ok: false, has_update: false, current_version, latest_version: None, error: Some(e) },
    }
}

async fn download_file(url: &str, dest: &Path) -> Result<(), String> {
    let mut res = client(true).map_err(|e| e.to_string())?.get(url).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Download failed with status {}.", res.status().as_u16()));
    }
    let result: Result<(), String> = async {
        use tokio::io::AsyncWriteExt;
        let mut file = tokio::fs::File::create(dest).await.map_err(|e| e.to_string())?;
        while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
            file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        }
        file.flush().await.map_err(|e| e.to_string())
    }
    .await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(dest).await;
    }
    result
}

/// Downloads the installer into `~/Downloads/NextConvert-updates`; returns its path.
pub async fn download_latest(current_version: &str, home: &Path) -> UpdateDownloadResult {
    let fail = |e: String| UpdateDownloadResult { ok: false, error: Some(e), ..Default::default() };
    let latest = match fetch_latest().await {
        Ok(l) => l,
        Err(e) => return fail(e),
    };
    if latest.assets.is_empty() {
        return fail("Latest tag has no published release assets yet. Publish a GitHub Release first.".into());
    }
    let Some(asset) = choose_asset(&latest.assets) else {
        return fail(format!(
            "No compatible installer found for {}/{}.",
            std::env::consts::OS,
            std::env::consts::ARCH
        ));
    };
    let latest_version = version_from_asset_name(&asset.name).unwrap_or_else(|| strip_v(&latest.tag_name));
    if !is_version_newer(&latest_version, current_version) {
        return fail(format!("Current version ({current_version}) is already up to date."));
    }
    let dir = home.join("Downloads").join("NextConvert-updates");
    if let Err(e) = std::fs::create_dir_all(&dir) {
        return fail(e.to_string());
    }
    let dest = dir.join(&asset.name);
    if let Err(e) = download_file(&asset.browser_download_url, &dest).await {
        return fail(e);
    }
    UpdateDownloadResult {
        ok: true,
        file_path: Some(dest.to_string_lossy().into_owned()),
        latest_version: Some(latest_version),
        error: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions() {
        assert!(is_version_newer("0.1.24", "0.1.23"));
        assert!(!is_version_newer("v0.1.23", "0.1.23"));
        assert!(is_version_newer("1.0", "0.9.9"));
        assert_eq!(version_from_asset_name("nextconvert_0.1.24_aarch64.dmg").as_deref(), Some("0.1.24"));
    }

    #[test]
    fn bucket_manifest() {
        let m: BucketManifest = serde_json::from_str(
            r#"{"version":"1.0.0","notes":"x","pub_date":"2026-12-19T00:00:00Z","assets":[
                {"name":"nextconvert_1.0.0_aarch64.dmg","url":"https://e/next-convert/nextconvert/1.0.0/nextconvert_1.0.0_aarch64.dmg"},
                {"name":"nextconvert_1.0.0_x64.dmg","url":"https://e/x64.dmg"},
                {"name":"nextconvert_1.0.0_x64-setup.exe","url":"https://e/setup.exe"}]}"#,
        )
        .unwrap();
        assert_eq!(m.version, "1.0.0");
        let a = choose_asset(&m.assets).expect("an installer for this platform");
        assert_eq!(version_from_asset_name(&a.name).as_deref(), Some("1.0.0"));
        assert!(is_version_newer("1.0.0", "0.1.23"));
    }
}
