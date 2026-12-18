//! Tauri backend — replaces the Electron main process (`app/electron/main.ts`).
//!
//! Every former `ipcMain.handle("x:y")` channel is a `#[tauri::command] fn x_y`; the renderer
//! reaches them through `app/renderer/lib/nativeApi.ts` (`window.nativeAPI`).

mod ai;
mod ffmpeg;
mod media;
mod store;
mod updates;

use base64::Engine;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use store::Store;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

type Res<T> = Result<T, String>;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

fn paragraph_temp_dir() -> PathBuf {
    std::env::temp_dir().join("nextconvert-paragraph")
}

// ── Device ─────────────────────────────────────────────────────────────────

#[tauri::command]
async fn device_get_id(store: State<'_, Store>) -> Res<String> {
    let id = store.get_str("deviceId");
    if !id.is_empty() {
        return Ok(id);
    }
    let id = uuid::Uuid::new_v4().to_string();
    store.set("deviceId", json!(id));
    Ok(id)
}

#[tauri::command]
async fn device_get_name() -> Res<String> {
    Ok(gethostname::gethostname().to_string_lossy().into_owned())
}

// ── Dialogs ────────────────────────────────────────────────────────────────

fn file_paths(v: Option<Vec<tauri_plugin_dialog::FilePath>>) -> Vec<String> {
    v.unwrap_or_default()
        .into_iter()
        .filter_map(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command]
async fn dialog_open_files(app: AppHandle) -> Res<Vec<String>> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Images", &["jpg", "jpeg", "png", "webp"])
        .blocking_pick_files();
    Ok(file_paths(picked))
}

#[tauri::command]
async fn dialog_open_videos(app: AppHandle) -> Res<Vec<String>> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Videos", &["mp4", "mov", "avi", "mkv", "webm", "m4v", "m2ts", "mts", "ts", "wmv", "flv", "3gp", "f4v"])
        .blocking_pick_files();
    Ok(file_paths(picked))
}

#[tauri::command]
async fn dialog_open_video_folder(app: AppHandle) -> Res<Vec<String>> {
    let Some(dir) = app.dialog().file().blocking_pick_folder().and_then(|p| p.into_path().ok()) else {
        return Ok(vec![]);
    };
    let mut out = vec![];
    media::collect_videos(&dir, &mut out);
    Ok(out)
}

#[tauri::command]
async fn files_expand_video_paths(paths: Vec<String>) -> Res<Vec<String>> {
    let mut out = vec![];
    for p in paths {
        let path = Path::new(&p);
        if path.is_dir() {
            media::collect_videos(path, &mut out);
        } else if media::is_video(path) {
            out.push(p);
        }
    }
    Ok(out)
}

#[tauri::command]
async fn dialog_open_folder(app: AppHandle) -> Res<Vec<String>> {
    let Some(dir) = app.dialog().file().blocking_pick_folder().and_then(|p| p.into_path().ok()) else {
        return Ok(vec![]);
    };
    let mut out = vec![];
    media::collect_images(&dir, &mut out);
    Ok(out)
}

#[tauri::command]
async fn dialog_pick_folder(app: AppHandle, default_path: Option<String>) -> Res<String> {
    let mut builder = app.dialog().file().set_can_create_directories(true);
    if let Some(d) = default_path.filter(|d| !d.trim().is_empty()) {
        builder = builder.set_directory(d);
    }
    Ok(builder
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default())
}

/// Drag-and-drop: images pass through, folders are expanded recursively to their images.
#[tauri::command]
async fn files_expand_image_paths(paths: Vec<String>) -> Res<Vec<String>> {
    let mut out = vec![];
    for p in paths {
        let path = Path::new(&p);
        if path.is_dir() {
            media::collect_images(path, &mut out);
        } else if media::is_image(path) {
            out.push(p);
        }
    }
    Ok(out)
}

// ── Music / video background ───────────────────────────────────────────────

#[tauri::command]
async fn music_scan_folder(store: State<'_, Store>, dir: String) -> Res<Value> {
    let files = media::list_audio_files(&dir);
    store.set("musicFolderPath", json!(dir));
    Ok(json!({ "files": files, "count": files.len() }))
}

#[tauri::command]
async fn music_get_saved_folder(store: State<'_, Store>) -> Res<Value> {
    let folder_path = store.get_str("musicFolderPath");
    let enabled = store.get_bool("musicEnabled");
    if folder_path.is_empty() {
        return Ok(json!({ "folderPath": "", "files": [], "count": 0, "enabled": enabled }));
    }
    let files = media::list_audio_files(&folder_path);
    Ok(json!({ "folderPath": folder_path, "count": files.len(), "files": files, "enabled": enabled }))
}

#[tauri::command]
async fn music_save_enabled(store: State<'_, Store>, enabled: bool) -> Res<()> {
    store.set("musicEnabled", json!(enabled));
    Ok(())
}

#[tauri::command]
async fn music_pick_track(folder_path: String, min_duration: f64) -> Res<Option<String>> {
    let files = media::list_audio_files(&folder_path);
    if files.is_empty() {
        return Ok(None);
    }
    let handles: Vec<_> = files
        .iter()
        .cloned()
        .map(|f| tokio::spawn(async move { ffmpeg::probe_duration(&f).await }))
        .collect();
    let mut qualifying = vec![];
    for (f, h) in files.iter().zip(handles) {
        if matches!(h.await, Ok(Some(d)) if d >= min_duration) {
            qualifying.push(f.clone());
        }
    }
    let pool = if qualifying.is_empty() { &files } else { &qualifying };
    Ok(Some(pool[fastrand::usize(..pool.len())].clone()))
}

#[tauri::command]
async fn videobg_scan_folder(store: State<'_, Store>, dir: String) -> Res<Value> {
    let scan = media::list_video_bg_files(&dir);
    store.set("videoBgFolderPath", json!(scan.folder_path));
    Ok(json!({
        "folderPath": scan.folder_path,
        "count": scan.files.len(),
        "files": scan.files,
        "totalFiles": scan.total_files,
    }))
}

#[tauri::command]
async fn videobg_get_saved_folder(store: State<'_, Store>) -> Res<Value> {
    let folder_path = store.get_str("videoBgFolderPath");
    let enabled = store.get_bool("videoBgEnabled");
    let empty = json!({ "folderPath": "", "files": [], "count": 0, "totalFiles": 0, "enabled": enabled });
    if folder_path.is_empty() {
        return Ok(empty);
    }
    let scan = media::list_video_bg_files(&folder_path);
    if scan.folder_path != folder_path {
        store.set("videoBgFolderPath", json!(scan.folder_path));
    }
    if scan.total_files == -2 {
        store.set("videoBgFolderPath", json!(""));
        return Ok(empty);
    }
    Ok(json!({
        "folderPath": scan.folder_path,
        "count": scan.files.len(),
        "files": scan.files,
        "totalFiles": scan.total_files,
        "enabled": enabled,
    }))
}

#[tauri::command]
async fn videobg_save_enabled(store: State<'_, Store>, enabled: bool) -> Res<()> {
    store.set("videoBgEnabled", json!(enabled));
    Ok(())
}

// ── Settings persistence ───────────────────────────────────────────────────

#[tauri::command]
async fn settings_save_output_dir(store: State<'_, Store>, dir: String) -> Res<()> {
    store.set("outputDir", json!(dir));
    Ok(())
}

#[tauri::command]
async fn settings_get_saved(store: State<'_, Store>) -> Res<Value> {
    if let Some(v2) = store.get("settingsV2").filter(|v| !v.is_null()) {
        return Ok(v2);
    }
    // Backward-compatible fallback for older saved keys.
    let encoder = store.get_str("gpuEncoder");
    Ok(json!({
        "preset": "reel",
        "customWidth": 1080,
        "customHeight": 1920,
        "duration": 59,
        "quality": 80,
        "watermark": {
            "enabled": false, "type": "text", "text": "", "imagePath": "",
            "position": "bottom-right", "opacity": 80
        },
        "music": {
            "enabled": store.get_bool("musicEnabled"),
            "folderPath": store.get_str("musicFolderPath"),
            "volume": 80
        },
        "metadata": { "title": "", "author": "", "description": "" },
        "outputDir": store.get_str("outputDir"),
        "encoder": if encoder.is_empty() { "auto".to_owned() } else { encoder },
        "photoFit": "cover",
        "concurrentJobs": 4,
        "videoBgOverlay": { "overlayColor": "#000000", "overlayOpacity": 0, "overlayImageMaxPercent": 100 }
    }))
}

#[tauri::command]
async fn settings_save_all(store: State<'_, Store>, settings: Value) -> Res<()> {
    // Keep legacy fields in sync for compatibility with old code paths.
    store.set("musicFolderPath", settings["music"]["folderPath"].clone());
    store.set("musicEnabled", settings["music"]["enabled"].clone());
    store.set("outputDir", settings["outputDir"].clone());
    store.set("gpuEncoder", settings["encoder"].clone());
    store.set("settingsV2", settings);
    Ok(())
}

#[tauri::command]
async fn settings_reset_defaults(store: State<'_, Store>) -> Res<()> {
    store.set("settingsV2", Value::Null);
    store.set("musicFolderPath", json!(""));
    store.set("musicEnabled", json!(false));
    store.set("outputDir", json!(""));
    store.set("gpuEncoder", json!("auto"));
    Ok(())
}

#[tauri::command]
async fn settings_save_gpu_encoder(store: State<'_, Store>, encoder: String) -> Res<()> {
    store.set("gpuEncoder", json!(encoder));
    Ok(())
}

// ── Templates ──────────────────────────────────────────────────────────────

#[tauri::command]
async fn templates_get_all(store: State<'_, Store>) -> Res<Value> {
    Ok(store.get("templates").filter(Value::is_array).unwrap_or_else(|| json!([])))
}

#[tauri::command]
async fn templates_save_all(store: State<'_, Store>, templates: Value) -> Res<()> {
    store.set("templates", templates);
    Ok(())
}

// ── Paragraph temp images ──────────────────────────────────────────────────

#[tauri::command]
async fn paragraph_save_temp_image(base64_data: String, filename: String) -> Res<String> {
    let dir = paragraph_temp_dir();
    tokio::fs::create_dir_all(&dir).await.map_err(err)?;
    // Only the file name — never let the renderer write outside the temp dir.
    let name = Path::new(&filename).file_name().ok_or("Invalid filename")?;
    let path = dir.join(name);
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64_data.trim()).map_err(err)?;
    tokio::fs::write(&path, bytes).await.map_err(err)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
async fn paragraph_cleanup_temp() -> Res<()> {
    let _ = tokio::fs::remove_dir_all(paragraph_temp_dir()).await;
    Ok(())
}

// ── Files ──────────────────────────────────────────────────────────────────

#[tauri::command]
async fn image_to_data_url(file_path: String) -> Res<String> {
    let data = tokio::fs::read(&file_path).await.map_err(err)?;
    let ext = Path::new(&file_path)
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        _ => "image/jpeg",
    };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(data)))
}

#[tauri::command]
async fn file_get_sizes(paths: Vec<String>) -> Res<HashMap<String, u64>> {
    Ok(paths
        .into_iter()
        .filter(|p| !p.trim().is_empty())
        .filter_map(|p| {
            let m = std::fs::metadata(&p).ok()?;
            m.is_file().then(|| (p, m.len()))
        })
        .collect())
}

// ── FFmpeg ─────────────────────────────────────────────────────────────────

#[tauri::command]
async fn convert_run(app: AppHandle, job_id: String, mut options: ffmpeg::ConvertOptions) -> Res<ffmpeg::ConvertResult> {
    if !matches!(options.preset.as_deref(), Some("custom" | "reel" | "story" | "square")) {
        options.preset = Some("reel".into());
    }
    let emit_id = job_id.clone();
    let on_progress = move |percent: u32| {
        let _ = app.emit("convert:progress", json!({ "jobId": emit_id, "percent": percent }));
    };
    Ok(ffmpeg::convert(options, &job_id, &on_progress).await)
}

/// Videos tab: one video → one MP4. Progress arrives on the same `convert:progress` event.
#[tauri::command]
async fn video_convert_run(app: AppHandle, job_id: String, options: ffmpeg::VideoConvertOptions) -> Res<ffmpeg::ConvertResult> {
    let emit_id = job_id.clone();
    let on_progress = move |percent: u32| {
        let _ = app.emit("convert:progress", json!({ "jobId": emit_id, "percent": percent }));
    };
    Ok(ffmpeg::convert_video(options, &job_id, &on_progress).await)
}

#[tauri::command]
async fn convert_cancel(job_id: String) -> Res<Value> {
    Ok(json!({ "ok": ffmpeg::cancel_convert(&job_id) }))
}

#[tauri::command]
async fn encoder_list() -> Res<Value> {
    let mut options = vec![
        json!({ "value": "auto", "label": "Auto (recommended)" }),
        json!({ "value": "cpu", "label": "CPU (libx264)" }),
    ];
    if cfg!(windows) {
        options.push(json!({ "value": "nvidia", "label": "NVIDIA NVENC" }));
        options.push(json!({ "value": "intel", "label": "Intel Quick Sync (QSV)" }));
        options.push(json!({ "value": "amd", "label": "AMD AMF" }));
    } else if cfg!(target_os = "macos") {
        options.push(json!({ "value": "apple", "label": "Apple VideoToolbox" }));
    }
    Ok(Value::Array(options))
}

// ── Shell ──────────────────────────────────────────────────────────────────

#[tauri::command]
async fn shell_show_item(app: AppHandle, file_path: String) -> Res<()> {
    app.opener().reveal_item_in_dir(&file_path).map_err(err)
}

#[tauri::command]
async fn shell_open_privacy_settings(app: AppHandle) -> Res<()> {
    let _ = app
        .opener()
        .open_url("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles", None::<&str>);
    Ok(())
}

/// Opens an https link in the default browser (e.g. a provider's API-key page).
#[tauri::command]
async fn shell_open_url(app: AppHandle, url: String) -> Res<()> {
    if !url.starts_with("https://") {
        return Err("Only https links can be opened.".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(err)
}

// ── OAuth loopback (Google sign-in in the system browser) ──────────────────

/// Binds a one-shot HTTP listener on 127.0.0.1:<random port> and returns the port. When the
/// system browser is redirected to `/auth/callback?neon_auth_session_verifier=…`, the verifier
/// is emitted to the renderer as `auth:oauth-verifier` and the listener shuts down. Gives up after 5 min.
#[tauri::command]
async fn auth_oauth_listen(app: AppHandle) -> Res<u16> {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::time::{Duration, Instant};

    let listener = TcpListener::bind("127.0.0.1:0").map_err(err)?;
    listener.set_nonblocking(true).map_err(err)?;
    let port = listener.local_addr().map_err(err)?.port();

    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(300);
        while Instant::now() < deadline {
            let Ok((mut stream, _)) = listener.accept() else {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            };
            let _ = stream.set_nonblocking(false);
            let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
            let mut buf = [0u8; 4096];
            let n = stream.read(&mut buf).unwrap_or(0);
            let head = String::from_utf8_lossy(&buf[..n]);
            let target = head.lines().next().unwrap_or("").split_whitespace().nth(1).unwrap_or("");
            let verifier = target
                .split_once('?')
                .filter(|_| target.starts_with("/auth/callback"))
                .and_then(|(_, q)| {
                    q.split('&').find_map(|kv| kv.strip_prefix("neon_auth_session_verifier="))
                })
                .map(str::to_owned);

            let body = if verifier.is_some() {
                "<!doctype html><meta charset=utf-8><title>NextConvert</title><body style=\"font-family:system-ui;text-align:center;padding:48px\"><h2>Signed in</h2><p>You can close this tab and return to NextConvert.</p>"
            } else {
                "<!doctype html><meta charset=utf-8><title>NextConvert</title><body>Not found"
            };
            let status = if verifier.is_some() { "200 OK" } else { "404 Not Found" };
            let _ = write!(
                stream,
                "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            if let Some(v) = verifier {
                let _ = app.emit("auth:oauth-verifier", v);
                return;
            }
        }
    });
    Ok(port)
}

// ── Window controls (frameless window) ─────────────────────────────────────

#[tauri::command]
async fn window_minimize(window: WebviewWindow) -> Res<()> {
    window.minimize().map_err(err)
}

#[tauri::command]
async fn window_maximize_toggle(window: WebviewWindow) -> Res<bool> {
    if window.is_maximized().map_err(err)? {
        window.unmaximize().map_err(err)?;
    } else {
        window.maximize().map_err(err)?;
    }
    window.is_maximized().map_err(err)
}

#[tauri::command]
async fn window_is_maximized(window: WebviewWindow) -> Res<bool> {
    window.is_maximized().map_err(err)
}

#[tauri::command]
async fn window_close(window: WebviewWindow) -> Res<()> {
    window.close().map_err(err)
}

// ── Updates ────────────────────────────────────────────────────────────────

#[tauri::command]
async fn update_check(app: AppHandle) -> Res<updates::UpdateCheckResult> {
    Ok(updates::check(app.package_info().version.to_string()).await)
}

#[tauri::command]
async fn update_download_latest(app: AppHandle) -> Res<updates::UpdateDownloadResult> {
    let current = app.package_info().version.to_string();
    let home = app.path().home_dir().map_err(err)?;
    let result = updates::download_latest(&current, &home).await;
    if let Some(path) = result.file_path.as_deref() {
        // Open installer/dmg for the user to continue the update flow.
        let _ = app.opener().open_path(path, None::<&str>);
    }
    Ok(result)
}

// ── AI ─────────────────────────────────────────────────────────────────────

#[tauri::command]
async fn ai_get_settings(store: State<'_, Store>) -> Res<ai::AiSettingsView> {
    Ok(ai::get_settings(&store))
}

#[tauri::command]
async fn ai_save_settings(store: State<'_, Store>, patch: ai::AiSettingsPatch) -> Res<ai::AiSettingsView> {
    ai::save_settings(&store, patch)
}

#[tauri::command]
async fn ai_set_key(store: State<'_, Store>, provider_id: String, key: Option<String>) -> Res<ai::AiSettingsView> {
    ai::set_key(&store, &provider_id, key)
}

#[tauri::command]
async fn ai_test(store: State<'_, Store>, provider_id: String) -> Res<ai::TestResult> {
    Ok(ai::test(&store, &provider_id).await)
}

#[tauri::command]
async fn ai_list_models(store: State<'_, Store>, provider_id: String) -> Res<Vec<String>> {
    ai::list_models(&store, &provider_id).await
}

#[tauri::command]
async fn ai_chat(
    store: State<'_, Store>,
    messages: Vec<ai::ChatMessage>,
    temperature: Option<f64>,
    provider_id: Option<String>,
) -> Res<String> {
    ai::chat(&store, provider_id.as_deref(), messages, temperature).await
}

// ── App ────────────────────────────────────────────────────────────────────

/// Production renderer is served over http://localhost so Clerk gets a real http origin
/// (it rejects `tauri://`). A fixed port keeps localStorage stable between launches.
#[cfg(not(debug_assertions))]
fn pick_renderer_port() -> u16 {
    const PREFERRED: u16 = 41923;
    if portpicker::is_free_tcp(PREFERRED) {
        PREFERRED
    } else {
        portpicker::pick_unused_port().expect("no free localhost port")
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(not(debug_assertions))]
    let port = pick_renderer_port();
    #[cfg(not(debug_assertions))]
    let builder = builder.plugin(tauri_plugin_localhost::Builder::new(port).build());

    builder
        .setup(move |app| {
            // Same file Electron used (`userData/nextconvert-settings.json`) → settings and deviceId carry over.
            let store_path = app
                .path()
                .data_dir()
                .ok()
                .map(|d| d.join("nextconvert").join("nextconvert-settings.json"));
            app.manage(Store::load(store_path));

            #[cfg(debug_assertions)]
            let url = WebviewUrl::App("index.html".into());
            #[cfg(not(debug_assertions))]
            let url = WebviewUrl::External(format!("http://localhost:{port}").parse().expect("valid url"));

            let builder = WebviewWindowBuilder::new(app, "main", url)
                .title("NextConvert")
                .inner_size(1280.0, 800.0)
                .min_inner_size(960.0, 640.0)
                .background_color(tauri::window::Color(0xf7, 0xf7, 0xf8, 0xff));

            // macOS: keep the native title bar (traffic lights, rounded corners, shadow,
            // double-click-to-zoom) but let the web header draw under it.
            #[cfg(target_os = "macos")]
            let builder = builder
                .title_bar_style(tauri::TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(tauri::LogicalPosition::new(18.0, 26.0));

            // Windows/Linux: frameless; the header renders native-style caption buttons.
            #[cfg(not(target_os = "macos"))]
            let builder = builder.decorations(false);

            builder.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            device_get_id,
            device_get_name,
            dialog_open_files,
            dialog_open_videos,
            dialog_open_video_folder,
            files_expand_video_paths,
            dialog_open_folder,
            dialog_pick_folder,
            files_expand_image_paths,
            music_scan_folder,
            music_get_saved_folder,
            music_save_enabled,
            music_pick_track,
            videobg_scan_folder,
            videobg_get_saved_folder,
            videobg_save_enabled,
            settings_save_output_dir,
            settings_get_saved,
            settings_save_all,
            settings_reset_defaults,
            settings_save_gpu_encoder,
            templates_get_all,
            templates_save_all,
            paragraph_save_temp_image,
            paragraph_cleanup_temp,
            image_to_data_url,
            file_get_sizes,
            convert_run,
            video_convert_run,
            convert_cancel,
            encoder_list,
            shell_show_item,
            shell_open_privacy_settings,
            shell_open_url,
            auth_oauth_listen,
            window_minimize,
            window_maximize_toggle,
            window_is_maximized,
            window_close,
            update_check,
            update_download_latest,
            ai_get_settings,
            ai_save_settings,
            ai_set_key,
            ai_test,
            ai_list_models,
            ai_chat,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NextConvert");
}
