//! FFmpeg service — port of the former `app/lib/ffmpeg.ts`.
//!
//! `convert` takes one image (or B-roll video + overlay image) and writes one MP4.
//! Batching/concurrency is orchestrated by the renderer (`hooks/useConvert.ts`).

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{LazyLock, Mutex};
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::sync::oneshot;
use unicode_normalization::UnicodeNormalization;

// ---------------------------------------------------------------------------
// Binary location
// ---------------------------------------------------------------------------

/// The ffmpeg sidecar (`bundle.externalBin`) is placed next to the app executable,
/// both in `target/<profile>/` during dev and inside the bundle in production.
/// `NEXTCONVERT_FFMPEG` overrides the location (used by tests).
pub fn ffmpeg_bin() -> PathBuf {
    if let Some(p) = std::env::var_os("NEXTCONVERT_FFMPEG") {
        return PathBuf::from(p);
    }
    let name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|d| d.join(name)))
        .unwrap_or_else(|| PathBuf::from(name))
}

pub fn ffmpeg_command() -> Command {
    #[cfg_attr(not(windows), allow(unused_mut))]
    let mut cmd = Command::new(ffmpeg_bin());
    #[cfg(windows)]
    {
        // CREATE_NO_WINDOW — don't flash a console per encode.
        cmd.creation_flags(0x0800_0000);
    }
    cmd
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/// Legacy IPC shape used by the renderer (`ConvertOptions` in `env.d.ts`).
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertOptions {
    pub inputs: Option<Vec<String>>,
    pub input: Option<String>,
    pub input_is_video: Option<bool>,
    pub overlay_image_path: Option<String>,
    pub overlay_color: Option<String>,
    pub overlay_opacity: Option<f64>,
    pub overlay_image_max_percent: Option<f64>,
    pub photo_fit: Option<String>,
    pub output_name_base: Option<String>,
    pub output_path: Option<String>,
    pub batch_dir: Option<String>,
    pub preset: Option<String>,
    pub custom_width: Option<f64>,
    pub custom_height: Option<f64>,
    pub quality: Option<f64>,
    pub image_duration: Option<f64>,
    pub single_duration: Option<f64>,
    pub duration: Option<f64>,
    pub audio_path: Option<String>,
    pub audio_volume: Option<f64>,
    pub encoder: Option<String>,
    pub output_slug: Option<String>,
}

/// Options for the Videos tab (video → MP4 re-encode).
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoConvertOptions {
    pub input: String,
    /// Output folder; defaults to `<input folder>/converted`.
    pub output_dir: Option<String>,
    /// UI 0–100 (same scale as Reel Stories).
    pub quality: Option<f64>,
    /// Cap output height in px (e.g. 1080). 0/None keeps the source size; never upscales.
    pub max_height: Option<u32>,
    pub mute: Option<bool>,
    pub encoder: Option<String>,
    /// If set, a QR code for this link is appended as an end card.
    pub qr_link: Option<String>,
    /// End-card length in seconds (clamped 1–60, default 8).
    pub qr_seconds: Option<f64>,
    /// Transparent PNG (e.g. "Scan this QR now") overlaid at the bottom of the video, except on the QR end card.
    pub caption_image: Option<String>,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_size_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

impl ConvertResult {
    pub fn err(msg: impl Into<String>) -> Self {
        Self { ok: false, error: Some(msg.into()), ..Default::default() }
    }
}

// ---------------------------------------------------------------------------
// Job registry (cancel support)
// ---------------------------------------------------------------------------

static ACTIVE_JOBS: LazyLock<Mutex<HashMap<String, oneshot::Sender<()>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

pub fn cancel_convert(job_id: &str) -> bool {
    match ACTIVE_JOBS.lock().unwrap().remove(job_id) {
        Some(tx) => tx.send(()).is_ok(),
        None => false,
    }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn non_empty(s: &Option<String>) -> Option<&str> {
    s.as_deref().map(str::trim).filter(|s| !s.is_empty())
}

/// Format like JS `String(number)`: integers without a trailing `.0`.
fn num_str(n: f64) -> String {
    if n.fract() == 0.0 && n.abs() < 1e15 {
        format!("{}", n as i64)
    } else {
        format!("{n}")
    }
}

fn resolve_preset_size(preset: &str, custom_w: f64, custom_h: f64) -> (u32, u32) {
    match preset {
        "custom" => (custom_w.floor().max(64.0) as u32, custom_h.floor().max(64.0) as u32),
        "square" => (1080, 1080),
        _ => (1080, 1920), // reel, story, fallback
    }
}

/// UI 0–100 → CRF ≈ 35 (small) … 18 (sharp).
fn quality_to_crf(quality: f64) -> i64 {
    let q = quality.clamp(0.0, 100.0);
    (35.0 - (q / 100.0) * 17.0).round() as i64
}

fn scale_filter(w: u32, h: u32) -> String {
    format!(
        "scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1"
    )
}

fn still_image_vf(w: u32, h: u32, fit: &str) -> String {
    match fit {
        "stretch" => format!("scale={w}:{h},setsar=1"),
        "contain" => scale_filter(w, h),
        _ => format!("scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1"),
    }
}

fn sanitize_stem(raw: &str) -> String {
    static NON_ALNUM: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^a-zA-Z0-9]+").unwrap());
    let stripped: String = raw
        .nfkd()
        .filter(|c| !('\u{0300}'..='\u{036f}').contains(c))
        .collect();
    let dashed = NON_ALNUM.replace_all(&stripped, "-");
    let s: String = dashed.trim_matches('-').to_lowercase().chars().take(44).collect();
    if s.is_empty() { "reel".into() } else { s }
}

fn stem_from_reel_basename(file: &str) -> String {
    static MP4: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)\.mp4$").unwrap());
    static REEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)_reel$").unwrap());
    let no_ext = MP4.replace(file, "").into_owned();
    let cut = REEL.replace(&no_ext, "").into_owned();
    if !cut.is_empty() {
        cut
    } else if !no_ext.is_empty() {
        no_ext
    } else {
        "reel".into()
    }
}

/// Never overwrites: picks `<stem>_reel.mp4` or `<stem>-<tag>_reel.mp4`.
fn allocate_unique_reel_path(out_dir: &Path, stem_hint: &str) -> std::io::Result<PathBuf> {
    std::fs::create_dir_all(out_dir)?;
    let base = sanitize_stem(stem_hint);
    let make = |core: &str| out_dir.join(format!("{core}_reel.mp4"));
    let candidate = make(&base);
    if !candidate.exists() {
        return Ok(candidate);
    }
    for _ in 0..500 {
        let tag = format!("{:06x}", fastrand::u32(..0x0100_0000));
        let candidate = make(&format!("{base}-{tag}"));
        if !candidate.exists() {
            return Ok(candidate);
        }
    }
    let millis = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    Ok(make(&format!("{base}-{millis}")))
}

/// Explicit `outputPath` wins; otherwise `<dir of input>/<batchDir>/<name>_reel.mp4`.
fn resolve_output_path(
    input: &str,
    output_path: Option<&str>,
    batch_dir: &str,
    output_name_base: Option<&str>,
) -> Result<PathBuf, String> {
    if let Some(out) = output_path {
        let out = PathBuf::from(out);
        let dir = out.parent().map(Path::to_path_buf).unwrap_or_default();
        std::fs::create_dir_all(&dir).map_err(|e| {
            format!(
                "Output folder \"{}\" is not accessible — check the profile setting or reconnect the drive. ({e})",
                dir.display()
            )
        })?;
        return Ok(out);
    }
    let input = Path::new(input);
    let dir = input.parent().unwrap_or(Path::new(".")).join(batch_dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let base = output_name_base
        .map(str::to_owned)
        .unwrap_or_else(|| input.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default());
    Ok(dir.join(format!("{base}_reel.mp4")))
}

/// VideoToolbox (macOS) encoder args — no -crf, no -preset.
///
/// Constant quality (`-q:v`) is only supported on Apple Silicon; Intel Macs fail with
/// "qscale not available for encoder" and write a 0-byte file, so they get a bitrate instead.
fn videotoolbox_args(crf: i64) -> Vec<String> {
    videotoolbox_args_for(crf, cfg!(target_arch = "aarch64"))
}

fn videotoolbox_args_for(crf: i64, constant_quality: bool) -> Vec<String> {
    let mut args = vec!["-c:v".to_string(), "h264_videotoolbox".to_string()];
    if constant_quality {
        let qv = (100.0 - (crf as f64 / 51.0) * 50.0).round() as i64;
        args.extend(["-q:v".to_string(), qv.clamp(30, 100).to_string()]);
    } else {
        args.extend(["-b:v".to_string(), format!("{}k", videotoolbox_bitrate_kbps(crf))]);
    }
    args
}

/// CRF 35 (small) … 18 (sharp) → 1.5 … 6 Mbit/s for a 1080×1920 reel.
fn videotoolbox_bitrate_kbps(crf: i64) -> i64 {
    let t = ((35 - crf.clamp(18, 35)) as f64) / 17.0;
    (1500.0 + t * 4500.0).round() as i64
}

/// Codec + quality args per encoder. `-crf`/`-preset fast` are libx264-only.
fn video_encoder_args(mode: &str, crf: i64) -> Vec<String> {
    let v = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
    let crf_s = crf.to_string();
    match mode {
        "nvidia" => v(&["-c:v", "h264_nvenc", "-cq", &crf_s, "-preset", "p4"]),
        "intel" => v(&["-c:v", "h264_qsv", "-global_quality", &crf_s, "-preset", "fast"]),
        "amd" if cfg!(windows) => v(&["-c:v", "h264_amf", "-qp", &crf_s, "-quality", "speed"]),
        "amd" | "apple" => videotoolbox_args(crf),
        // Matches the Electron build: on macOS both "auto" and "cpu" use VideoToolbox.
        _ if cfg!(target_os = "macos") => videotoolbox_args(crf),
        _ => v(&["-c:v", "libx264", "-crf", &crf_s, "-preset", "fast"]),
    }
}

fn tail_chars(s: &str, n: usize) -> &str {
    let count = s.chars().count();
    if count <= n {
        return s;
    }
    let skip = count - n;
    let idx = s.char_indices().nth(skip).map(|(i, _)| i).unwrap_or(0);
    &s[idx..]
}

struct FfmpegRun {
    code: i32,
    stderr: String,
    cancelled: bool,
}

async fn run_ffmpeg(
    job_id: &str,
    args: &[String],
    total_seconds: f64,
    on_progress: &(dyn Fn(u32) + Send + Sync),
) -> FfmpegRun {
    static TIME_RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})").unwrap());

    let mut child = match ffmpeg_command()
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
    {
        Ok(c) => c,
        Err(e) => {
            on_progress(100);
            return FfmpegRun {
                code: 1,
                stderr: format!("Failed to start ffmpeg ({}): {e}", ffmpeg_bin().display()),
                cancelled: false,
            };
        }
    };

    let (tx, mut rx) = oneshot::channel::<()>();
    ACTIVE_JOBS.lock().unwrap().insert(job_id.to_owned(), tx);

    let mut stderr = child.stderr.take().expect("stderr piped");
    let mut buf = vec![0u8; 16 * 1024];
    let mut collected: Vec<u8> = Vec::new();
    let mut cancelled = false;

    loop {
        tokio::select! {
            n = stderr.read(&mut buf) => match n {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    let chunk = &buf[..n];
                    collected.extend_from_slice(chunk);
                    if total_seconds > 0.0 {
                        let text = String::from_utf8_lossy(chunk);
                        if let Some(m) = TIME_RE.captures_iter(&text).last() {
                            let p = |i: usize| m[i].parse::<f64>().unwrap_or(0.0);
                            let elapsed = p(1) * 3600.0 + p(2) * 60.0 + p(3) + p(4) / 100.0;
                            on_progress(((elapsed / total_seconds) * 100.0).round().min(99.0) as u32);
                        }
                    }
                }
            },
            _ = &mut rx, if !cancelled => {
                cancelled = true;
                let _ = child.start_kill();
            }
        }
    }

    let status = child.wait().await;
    ACTIVE_JOBS.lock().unwrap().remove(job_id);
    on_progress(100);

    FfmpegRun {
        code: status.ok().and_then(|s| s.code()).unwrap_or(1),
        stderr: String::from_utf8_lossy(&collected).into_owned(),
        cancelled,
    }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/// Convert one image (or B-roll + overlay) into one MP4.
pub async fn convert(
    raw: ConvertOptions,
    job_id: &str,
    on_progress: &(dyn Fn(u32) + Send + Sync),
) -> ConvertResult {
    let input = raw
        .input
        .clone()
        .or_else(|| raw.inputs.as_ref().and_then(|v| v.first().cloned()))
        .unwrap_or_default();
    if input.trim().is_empty() {
        return ConvertResult::err("No input file path provided.");
    }

    let duration = raw.duration.or(raw.single_duration).or(raw.image_duration).unwrap_or(59.0);
    let input_is_video = raw.input_is_video.unwrap_or(false);
    let overlay_opacity = raw.overlay_opacity.unwrap_or(0.0);
    let preset = raw.preset.as_deref().unwrap_or("reel");
    let quality = raw.quality.unwrap_or(80.0);
    let audio_volume = raw.audio_volume.unwrap_or(80.0);
    let batch_dir = raw.batch_dir.as_deref().unwrap_or("converted");
    let encoder = raw.encoder.as_deref().unwrap_or("auto");
    let photo_fit = raw.photo_fit.as_deref().unwrap_or("cover");

    let (w, h) = resolve_preset_size(preset, raw.custom_width.unwrap_or(1080.0), raw.custom_height.unwrap_or(1920.0));
    let crf = quality_to_crf(quality);

    let tentative = match resolve_output_path(
        &input,
        raw.output_path.as_deref(),
        batch_dir,
        raw.output_name_base.as_deref(),
    ) {
        Ok(p) => p,
        Err(e) => return ConvertResult::err(e),
    };
    let out_dir = tentative.parent().map(Path::to_path_buf).unwrap_or_default();
    let slug_hint = [&raw.output_slug, &raw.output_name_base]
        .into_iter()
        .find_map(non_empty)
        .map(str::to_owned);
    let stem_source = slug_hint.unwrap_or_else(|| {
        stem_from_reel_basename(&tentative.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default())
    });
    let output_path = match allocate_unique_reel_path(&out_dir, &stem_source) {
        Ok(p) => p,
        Err(e) => return ConvertResult::err(e.to_string()),
    };
    let vol = audio_volume.clamp(0.0, 100.0) / 100.0;
    let enc_args = video_encoder_args(encoder, crf);

    // PNG is scaled relative to frame (50–100%). At 100% + cover fit, photo fills the slot.
    let overlay_max_frac = if input_is_video {
        (raw.overlay_image_max_percent.unwrap_or(100.0) / 100.0).clamp(0.5, 1.0)
    } else {
        1.0
    };

    let overlay_color = non_empty(&raw.overlay_color);
    let has_color_overlay = input_is_video && overlay_color.is_some() && overlay_opacity > 0.0;
    // FFmpeg color format: 0xRRGGBB@alpha (alpha 0.0–1.0)
    let fmt_color = if has_color_overlay {
        format!(
            "0x{}@{:.2}",
            overlay_color.unwrap().replacen('#', "", 1),
            overlay_opacity.min(100.0) / 100.0
        )
    } else {
        String::new()
    };

    let mut args: Vec<String> = Vec::new();
    let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
    let audio_path = non_empty(&raw.audio_path);

    if input_is_video {
        // ── Video background mode ──────────────────────────────────────────
        // Input 0: looped B-roll — we never map 0:a; background stays muted.
        push(&["-stream_loop", "-1", "-i", &input]);

        let overlay_path = non_empty(&raw.overlay_image_path);
        if let Some(p) = overlay_path {
            push(&["-loop", "1", "-i", p]);
        }
        if let Some(a) = audio_path {
            push(&["-stream_loop", "-1", "-i", a]);
        }
        let music_input_index = if overlay_path.is_some() { 2 } else { 1 };

        let mut fc = format!("[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1");
        if has_color_overlay {
            fc += &format!("[__bg0];[__bg0]drawbox=x=0:y=0:w=iw:h=ih:color={fmt_color}:t=fill[bg]");
        } else {
            fc += "[bg]";
        }

        if overlay_path.is_some() {
            let max_w = ((w as f64 * overlay_max_frac).floor() as u32).max(2);
            let max_h = ((h as f64 * overlay_max_frac).floor() as u32).max(2);
            let overlay_scale = match photo_fit {
                "stretch" => format!("[1:v]scale={max_w}:{max_h},setsar=1,format=yuva420p[img]"),
                "contain" => format!(
                    "[1:v]scale={max_w}:{max_h}:force_original_aspect_ratio=decrease,setsar=1,format=yuva420p[img]"
                ),
                _ => format!(
                    "[1:v]scale={max_w}:{max_h}:force_original_aspect_ratio=increase,crop={max_w}:{max_h},setsar=1,format=yuva420p[img]"
                ),
            };
            fc += &format!(";{overlay_scale};[bg][img]overlay=(W-w)/2:(H-h)/2:format=auto[v]");
        } else {
            fc += ";[bg]format=yuv420p[v]";
        }

        push(&["-filter_complex", &fc, "-map", "[v]"]);
        args.extend(enc_args.iter().cloned());
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-pix_fmt", "yuv420p"]);

        // Audio: map only the music input — never input 0 (B-roll stays muted).
        if audio_path.is_some() {
            push(&[
                "-map",
                &format!("{music_input_index}:a"),
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-af",
                &format!("volume={vol:.3}"),
            ]);
        }
        push(&["-t", &num_str(duration)]);
    } else {
        // ── Static image mode ─────────────────────────────────────────────
        push(&["-loop", "1", "-i", &input]);
        if let Some(a) = audio_path {
            push(&["-stream_loop", "-1", "-i", a]);
        }
        push(&["-vf", &still_image_vf(w, h, photo_fit)]);
        args.extend(enc_args.iter().cloned());
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-pix_fmt", "yuv420p"]);

        if audio_path.is_some() {
            // Explicit stream maps so FFmpeg never silently drops the audio track
            push(&["-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "128k", "-af", &format!("volume={vol:.3}")]);
        }
        push(&["-t", &num_str(duration)]);
        if audio_path.is_some() {
            push(&["-shortest"]);
        }
    }

    args.extend(["-movflags".into(), "+faststart".into(), "-y".into(), output_path.to_string_lossy().into_owned()]);

    println!("[ffmpeg] job {job_id} args: {}", args.join(" "));

    let run = run_ffmpeg(job_id, &args, duration, on_progress).await;

    if run.code != 0 {
        // Don't leave a broken / 0-byte MP4 behind.
        let _ = std::fs::remove_file(&output_path);
        if run.cancelled {
            return ConvertResult::err("Conversion canceled by user.");
        }
        return ConvertResult::err(format!("FFmpeg exited with code {}.\n{}", run.code, tail_chars(&run.stderr, 1500)));
    }

    ConvertResult {
        ok: true,
        output_size_bytes: std::fs::metadata(&output_path).ok().map(|m| m.len()),
        output_path: Some(output_path.to_string_lossy().into_owned()),
        error: None,
    }
}

/// Never overwrites: `<stem>_converted.mp4`, then `<stem>_converted-<tag>.mp4`.
fn allocate_unique_video_path(out_dir: &Path, stem: &str) -> std::io::Result<PathBuf> {
    std::fs::create_dir_all(out_dir)?;
    let safe: String = stem
        .chars()
        .map(|c| if matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') { '-' } else { c })
        .collect();
    let safe = if safe.trim().is_empty() { "video".to_string() } else { safe };
    let make = |tag: &str| out_dir.join(format!("{safe}_converted{tag}.mp4"));
    let first = make("");
    if !first.exists() {
        return Ok(first);
    }
    for _ in 0..500 {
        let c = make(&format!("-{:06x}", fastrand::u32(..0x0100_0000)));
        if !c.exists() {
            return Ok(c);
        }
    }
    Ok(make(&format!("-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0))))
}

/// What `ffmpeg -i` tells us about a video (display size after rotation, fps, audio presence).
#[derive(Debug, Clone, Copy)]
struct VideoInfo {
    duration: f64,
    width: u32,
    height: u32,
    fps: f64,
    has_audio: bool,
}

async fn probe_video(path: &str) -> Option<VideoInfo> {
    static DUR_RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"Duration:\s*(\d{2}):(\d{2}):(\d{2})\.(\d{2})").unwrap());
    static SIZE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Video:[^\n]*?, (\d{2,5})x(\d{2,5})[ ,\[]").unwrap());
    static FPS_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+(?:\.\d+)?) fps").unwrap());
    static ROT_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"rotation of (-?\d+(?:\.\d+)?) degrees").unwrap());

    let fut = ffmpeg_command()
        .args(["-hide_banner", "-i", path])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .output();
    let out = tokio::time::timeout(std::time::Duration::from_secs(10), fut).await.ok()?.ok()?;
    let text = String::from_utf8_lossy(&out.stderr);

    let d = DUR_RE.captures(&text)?;
    let p = |i: usize| d[i].parse::<f64>().unwrap_or(0.0);
    let duration = p(1) * 3600.0 + p(2) * 60.0 + p(3) + p(4) / 100.0;
    let sz = SIZE_RE.captures(&text)?;
    let (mut width, mut height) = (sz[1].parse::<u32>().ok()?, sz[2].parse::<u32>().ok()?);
    if let Some(r) = ROT_RE.captures(&text).and_then(|c| c[1].parse::<f64>().ok()) {
        let a = r.abs().round() as i64 % 180;
        if a == 90 {
            std::mem::swap(&mut width, &mut height);
        }
    }
    let fps = FPS_RE.captures(&text).and_then(|c| c[1].parse::<f64>().ok()).filter(|f| *f > 0.0 && *f < 241.0).unwrap_or(30.0);
    Some(VideoInfo { duration, width, height, fps, has_audio: text.contains("Audio:") })
}

fn even(n: u32) -> u32 {
    (n & !1).max(2)
}

/// Writes a W×H white PGM with the QR code (4-module quiet zone) centred at ~60% of the short side.
fn write_qr_card(path: &Path, w: u32, h: u32, link: &str) -> Result<(), String> {
    use qrcode::{Color, EcLevel, QrCode};
    let code = QrCode::with_error_correction_level(link.as_bytes(), EcLevel::M)
        .map_err(|e| format!("Could not build a QR code from that link: {e}"))?;
    let n = code.width() as u32;
    let total = n + 8; // quiet zone
    let target = (w.min(h) as f64 * 0.6) as u32;
    let k = (target / total).max(1);
    let side = total * k;
    if side > w || side > h {
        return Err("Video is too small for a QR code of that link.".into());
    }
    let (ox, oy) = ((w - side) / 2, (h - side) / 2);
    let colors = code.to_colors();
    let mut buf = vec![255u8; (w * h) as usize];
    for qy in 0..n {
        for qx in 0..n {
            if colors[(qy * n + qx) as usize] == Color::Dark {
                let (px, py) = (ox + (qx + 4) * k, oy + (qy + 4) * k);
                for dy in 0..k {
                    let row = ((py + dy) * w + px) as usize;
                    buf[row..row + k as usize].fill(0);
                }
            }
        }
    }
    let mut file = format!("P5\n{w} {h}\n255\n").into_bytes();
    file.extend_from_slice(&buf);
    std::fs::write(path, file).map_err(|e| e.to_string())
}

/// Re-encode one video to H.264/AAC MP4.
pub async fn convert_video(
    opts: VideoConvertOptions,
    job_id: &str,
    on_progress: &(dyn Fn(u32) + Send + Sync),
) -> ConvertResult {
    let input = Path::new(&opts.input);
    if !input.is_file() {
        return ConvertResult::err(format!("Input file not found: {}", opts.input));
    }
    let out_dir = match opts.output_dir.as_deref().map(str::trim).filter(|d| !d.is_empty()) {
        Some(d) => PathBuf::from(d),
        None => input.parent().unwrap_or(Path::new(".")).join("converted"),
    };
    let stem = input.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let output_path = match allocate_unique_video_path(&out_dir, &stem) {
        Ok(p) => p,
        Err(e) => {
            return ConvertResult::err(format!(
                "Output folder \"{}\" is not accessible — choose another folder. ({e})",
                out_dir.display()
            ))
        }
    };

    let crf = quality_to_crf(opts.quality.unwrap_or(75.0));
    let enc = video_encoder_args(opts.encoder.as_deref().unwrap_or("auto"), crf);
    let mute = opts.mute.unwrap_or(false);
    let max_h = opts.max_height.filter(|h| *h > 0);
    let qr_link = opts.qr_link.as_deref().map(str::trim).filter(|l| !l.is_empty());
    let mut qr_card: Option<PathBuf> = None;
    let mut extra_seconds = 0.0;
    let mut args: Vec<String> = vec!["-hide_banner".into(), "-i".into(), opts.input.clone()];

    let caption = opts
        .caption_image
        .as_deref()
        .map(str::trim)
        .filter(|c| !c.is_empty() && Path::new(c).is_file())
        .map(str::to_owned);

    if qr_link.is_some() || caption.is_some() {
        // Filter-graph path: scale → optional bottom caption → optional QR end card (`concat`).
        let Some(info) = probe_video(&opts.input).await else {
            return ConvertResult::err("Could not read the video to add the QR end card / caption.");
        };
        let (w, h) = match max_h {
            Some(mh) if info.height > mh => (even((info.width as f64 * mh as f64 / info.height as f64).round() as u32), even(mh)),
            _ => (even(info.width), even(info.height)),
        };
        let fps = format!("{:.3}", info.fps);
        let secs = if qr_link.is_some() { opts.qr_seconds.unwrap_or(8.0).clamp(1.0, 60.0) } else { 0.0 };

        let mut next_input = 1;
        let mut caption_idx = None;
        let mut card_idx = None;
        if let Some(c) = &caption {
            args.extend(["-i".into(), c.clone()]);
            caption_idx = Some(next_input);
            next_input += 1;
        }
        if let Some(link) = qr_link {
            let card = std::env::temp_dir().join(format!("nextconvert-qr-{job_id}.pgm"));
            if let Err(e) = write_qr_card(&card, w, h, link) {
                return ConvertResult::err(e);
            }
            args.extend([
                "-loop".into(), "1".into(), "-framerate".into(), fps.clone(),
                "-t".into(), num_str(secs), "-i".into(), card.to_string_lossy().into_owned(),
            ]);
            card_idx = Some(next_input);
            qr_card = Some(card);
        }

        let mut fc = format!("[0:v:0]scale={w}:{h},setsar=1,fps={fps},format=yuv420p");
        if let Some(ci) = caption_idx {
            // Caption image is laid out for ~90% of the width, sitting 6% above the bottom edge.
            let cw = even((w as f64 * 0.9) as u32);
            fc += &format!(
                "[base];[{ci}:v]format=rgba,scale={cw}:-2[cap];[base][cap]overlay=(W-w)/2:H-h-H*0.06:format=auto,format=yuv420p"
            );
        }
        match card_idx {
            Some(qi) => {
                fc += &format!(
                    "[v0];[{qi}:v]setsar=1,fps={fps},format=yuv420p[v1];[v0][v1]concat=n=2:v=1:a=0[v]"
                );
            }
            None => fc += "[v]",
        }
        let with_audio = info.has_audio && !mute;
        if with_audio {
            if secs > 0.0 {
                fc += &format!(";[0:a:0]apad=pad_dur={}[a]", num_str(secs));
            } else {
                fc += ";[0:a:0]anull[a]";
            }
        }
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-filter_complex", &fc, "-map", "[v]"]);
        args.extend(enc.iter().cloned());
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-pix_fmt", "yuv420p"]);
        if with_audio {
            push(&["-map", "[a]", "-c:a", "aac", "-b:a", "128k"]);
        } else {
            push(&["-an"]);
        }
        push(&["-t", &num_str(info.duration + secs)]);
        extra_seconds = secs;
    } else {
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-map", "0:v:0"]);
        match max_h {
            Some(h) => push(&["-vf", &format!("scale=-2:'min(ih,{h})',setsar=1")]),
            // libx264/yuv420p need even dimensions.
            None => push(&["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1"]),
        }
        args.extend(enc.iter().cloned());
        let mut push = |a: &[&str]| args.extend(a.iter().map(|s| s.to_string()));
        push(&["-pix_fmt", "yuv420p"]);
        if mute {
            push(&["-an"]);
        } else {
            push(&["-map", "0:a:0?", "-c:a", "aac", "-b:a", "128k"]);
        }
    }
    args.extend(["-movflags".into(), "+faststart".into(), "-y".into(), output_path.to_string_lossy().into_owned()]);

    println!("[ffmpeg] video job {job_id} args: {}", args.join(" "));
    let total = probe_duration(&opts.input).await.unwrap_or(0.0) + extra_seconds;
    let run = run_ffmpeg(job_id, &args, total, on_progress).await;
    if let Some(card) = &qr_card {
        let _ = std::fs::remove_file(card);
    }

    if run.code != 0 {
        let _ = std::fs::remove_file(&output_path);
        if run.cancelled {
            return ConvertResult::err("Conversion canceled by user.");
        }
        return ConvertResult::err(format!("FFmpeg exited with code {}.\n{}", run.code, tail_chars(&run.stderr, 1500)));
    }
    ConvertResult {
        ok: true,
        output_size_bytes: std::fs::metadata(&output_path).ok().map(|m| m.len()),
        output_path: Some(output_path.to_string_lossy().into_owned()),
        error: None,
    }
}

/// Probe a media file's duration via `ffmpeg -i` (stderr `Duration:` line).
pub async fn probe_duration(path: &str) -> Option<f64> {
    static DUR_RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"Duration:\s*(\d{2}):(\d{2}):(\d{2})\.(\d{2})").unwrap());
    let fut = ffmpeg_command()
        .args(["-i", path])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .output();
    let out = tokio::time::timeout(std::time::Duration::from_secs(8), fut).await.ok()?.ok()?;
    let text = String::from_utf8_lossy(&out.stderr);
    let m = DUR_RE.captures(&text)?;
    let p = |i: usize| m[i].parse::<f64>().unwrap_or(0.0);
    Some(p(1) * 3600.0 + p(2) * 60.0 + p(3) + p(4) / 100.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crf_mapping() {
        assert_eq!(quality_to_crf(0.0), 35);
        assert_eq!(quality_to_crf(100.0), 18);
        assert_eq!(quality_to_crf(80.0), 21);
    }

    #[test]
    fn videotoolbox_quality_mode() {
        // Apple Silicon: constant quality.
        assert_eq!(videotoolbox_args_for(21, true), ["-c:v", "h264_videotoolbox", "-q:v", "79"]);
        // Intel Macs reject -q:v, so they get a bitrate.
        assert_eq!(videotoolbox_args_for(21, false), ["-c:v", "h264_videotoolbox", "-b:v", "5206k"]);
        assert_eq!(videotoolbox_bitrate_kbps(35), 1500);
        assert_eq!(videotoolbox_bitrate_kbps(18), 6000);
    }

    #[test]
    fn stems() {
        assert_eq!(sanitize_stem("Café   Story!!"), "cafe-story");
        assert_eq!(sanitize_stem("!!!"), "reel");
        assert_eq!(stem_from_reel_basename("photo_reel.mp4"), "photo");
        assert_eq!(num_str(59.0), "59");
        assert_eq!(num_str(7.5), "7.5");
    }

    /// End-to-end encodes with the real ffmpeg sidecar. Run with:
    /// `bun run prepare:ffmpeg && cargo test --manifest-path src-tauri/Cargo.toml -- --ignored`
    #[tokio::test(flavor = "current_thread")]
    #[ignore]
    async fn encode_end_to_end() {
        let bin = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/binaries"))
            .expect("run `bun run prepare:ffmpeg` first")
            .flatten()
            .map(|e| e.path())
            .find(|p| p.file_name().unwrap().to_string_lossy().starts_with("ffmpeg-"))
            .expect("ffmpeg sidecar");
        std::env::set_var("NEXTCONVERT_FFMPEG", &bin);

        let dir = std::env::temp_dir().join(format!("nextconvert-test-{}", fastrand::u32(..)));
        std::fs::create_dir_all(&dir).unwrap();
        let gen = |args: &[&str]| {
            let st = std::process::Command::new(&bin).args(["-y", "-loglevel", "error"]).args(args).status().unwrap();
            assert!(st.success());
        };
        let img = dir.join("Photo One.png");
        let bg = dir.join("bg.mp4");
        let music = dir.join("music.m4a");
        gen(&["-f", "lavfi", "-i", "testsrc=size=800x600", "-frames:v", "1", img.to_str().unwrap()]);
        gen(&["-f", "lavfi", "-i", "testsrc2=size=640x360:duration=1", "-pix_fmt", "yuv420p", bg.to_str().unwrap()]);
        gen(&["-f", "lavfi", "-i", "sine=duration=5", "-c:a", "aac", music.to_str().unwrap()]);

        let progress = |_p: u32| {};

        // Still image + music, cpu encoder.
        let r = convert(
            ConvertOptions {
                input: Some(img.to_string_lossy().into()),
                duration: Some(2.0),
                audio_path: Some(music.to_string_lossy().into()),
                encoder: Some("cpu".into()),
                photo_fit: Some("contain".into()),
                ..Default::default()
            },
            "t1",
            &progress,
        )
        .await;
        assert!(r.ok, "{:?}", r.error);
        let out1 = r.output_path.unwrap();
        assert!(out1.ends_with("converted/photo-one_reel.mp4"), "{out1}");
        assert!(r.output_size_bytes.unwrap() > 0);

        // Same input again must not overwrite.
        let r = convert(
            ConvertOptions { input: Some(img.to_string_lossy().into()), duration: Some(1.0), ..Default::default() },
            "t2",
            &progress,
        )
        .await;
        assert!(r.ok, "{:?}", r.error);
        assert_ne!(r.output_path.unwrap(), out1);

        // Video background + overlay + color wash + music.
        let r = convert(
            ConvertOptions {
                input: Some(bg.to_string_lossy().into()),
                input_is_video: Some(true),
                overlay_image_path: Some(img.to_string_lossy().into()),
                overlay_color: Some("#000000".into()),
                overlay_opacity: Some(40.0),
                overlay_image_max_percent: Some(80.0),
                audio_path: Some(music.to_string_lossy().into()),
                output_path: Some(dir.join("out/custom_reel.mp4").to_string_lossy().into()),
                output_slug: Some("Hello World".into()),
                duration: Some(2.0),
                ..Default::default()
            },
            "t3",
            &progress,
        )
        .await;
        assert!(r.ok, "{:?}", r.error);
        assert!(r.output_path.unwrap().ends_with("out/hello-world_reel.mp4"));

        // Cancel a long encode.
        let job = convert(
            ConvertOptions { input: Some(img.to_string_lossy().into()), duration: Some(600.0), ..Default::default() },
            "t4",
            &progress,
        );
        let canceller = async {
            tokio::time::sleep(std::time::Duration::from_millis(800)).await;
            assert!(cancel_convert("t4"));
        };
        let (r, _) = tokio::join!(job, canceller);
        assert_eq!(r.error.as_deref(), Some("Conversion canceled by user."));

        assert!(probe_duration(music.to_str().unwrap()).await.unwrap() > 0.5);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test(flavor = "current_thread")]
    #[ignore]
    async fn video_reencode() {
        let bin = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/binaries"))
            .expect("run `bun run prepare:ffmpeg` first")
            .flatten()
            .map(|e| e.path())
            .find(|p| p.file_name().unwrap().to_string_lossy().starts_with("ffmpeg-"))
            .expect("ffmpeg sidecar");
        std::env::set_var("NEXTCONVERT_FFMPEG", &bin);
        let dir = std::env::temp_dir().join(format!("nextconvert-vtest-{}", fastrand::u32(..)));
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("My Clip.mov");
        let st = std::process::Command::new(&bin)
            .args(["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=1281x721:duration=1", "-f", "lavfi", "-i", "sine=duration=1", "-shortest", "-pix_fmt", "yuv420p"])
            .arg(&src)
            .status()
            .unwrap();
        assert!(st.success());
        let progress = |_p: u32| {};
        let opts = |h: u32, mute: bool| VideoConvertOptions {
            input: src.to_string_lossy().into(),
            quality: Some(70.0),
            max_height: Some(h),
            mute: Some(mute),
            encoder: Some("cpu".into()),
            ..Default::default()
        };
        let r = convert_video(opts(0, false), "v1", &progress).await;
        assert!(r.ok, "{:?}", r.error);
        assert!(r.output_path.as_deref().unwrap().ends_with("converted/My Clip_converted.mp4"));
        let r2 = convert_video(opts(360, true), "v2", &progress).await;
        assert!(r2.ok, "{:?}", r2.error);
        assert!(r2.output_path.as_deref().unwrap().contains("My Clip_converted-"));
        let probe = std::process::Command::new(&bin).args(["-i", r2.output_path.as_deref().unwrap()]).output().unwrap();
        let text = String::from_utf8_lossy(&probe.stderr);
        assert!(text.contains("x360") && !text.contains("Audio:"), "{text}");

        // ── QR end card + bottom caption ──────────────────────────────────
        let cap = dir.join("caption.png");
        let st = std::process::Command::new(&bin)
            .args(["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black@0.7:s=600x80,format=rgba", "-frames:v", "1"])
            .arg(&cap)
            .status()
            .unwrap();
        assert!(st.success());
        let pixel = |file: &str, t: &str, x: u32, y: u32| -> u8 {
            let out = std::process::Command::new(&bin)
                .args(["-loglevel", "error", "-ss", t, "-i", file, "-frames:v", "1", "-vf"])
                .arg(format!("crop=1:1:{x}:{y},format=gray"))
                .args(["-f", "rawvideo", "-"])
                .output()
                .unwrap();
            out.stdout[0]
        };
        let with_qr = convert_video(
            VideoConvertOptions {
                qr_link: Some("https://example.com/scan-me".into()),
                qr_seconds: Some(3.0),
                caption_image: Some(cap.to_string_lossy().into()),
                ..opts(0, false)
            },
            "v3",
            &progress,
        )
        .await;
        assert!(with_qr.ok, "{:?}", with_qr.error);
        let out = with_qr.output_path.unwrap();
        let info = probe_video(&out).await.unwrap();
        assert!(info.duration > 3.8 && info.duration < 4.4, "duration {}", info.duration);
        assert!(info.has_audio);
        assert_eq!((info.width, info.height), (1280, 720));
        // Last frame is the white QR card (white corner); the main part has the caption box mid-bottom.
        assert_eq!(pixel(&out, "3.5", 0, 0), 255);
        let plain = r.output_path.as_deref().unwrap();
        assert_ne!(pixel(&out, "0.3", 640, 600), pixel(plain, "0.3", 640, 600), "caption not drawn");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
