/**
 * Renderer ↔ Tauri backend bridge (replaces the Electron preload / contextBridge).
 *
 * Each method maps to a `#[tauri::command]` in `src-tauri/src/lib.rs`. Argument keys are
 * camelCase here; Tauri maps them to the snake_case Rust parameter names.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type NativeAPI = Window["nativeAPI"];

const nativeAPI: NativeAPI = {
  getDeviceId: () => invoke("device_get_id"),
  getDeviceName: () => invoke("device_get_name"),
  authOauthListen: () => invoke("auth_oauth_listen"),
  onOauthVerifier: (cb) => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen<string>("auth:oauth-verifier", (e) => cb(e.payload)).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  },
  openVideos: () => invoke("dialog_open_videos"),
  openVideoFolder: () => invoke("dialog_open_video_folder"),
  expandVideoPaths: (paths) => invoke("files_expand_video_paths", { paths }),
  convertVideo: (jobId, options) => invoke("video_convert_run", { jobId, options }),
  openFiles: () => invoke("dialog_open_files"),
  openFolder: () => invoke("dialog_open_folder"),
  pickFolder: (defaultPath) => invoke("dialog_pick_folder", { defaultPath: defaultPath ?? null }),
  expandImagePaths: (paths) => invoke("files_expand_image_paths", { paths }),

  convert: (jobId, options) => invoke("convert_run", { jobId, options }),
  onConvertProgress: (cb) => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen<{ jobId: string; percent: number }>("convert:progress", (e) => {
      cb(e.payload.jobId, e.payload.percent);
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  },
  cancelConvert: (jobId) => invoke("convert_cancel", { jobId }),
  listEncoders: () => invoke("encoder_list"),

  showItem: (filePath) => invoke("shell_show_item", { filePath }),
  openPrivacySettings: () => invoke("shell_open_privacy_settings"),
  openUrl: (url) => invoke("shell_open_url", { url }),
  imageToDataUrl: (filePath) => invoke("image_to_data_url", { filePath }),
  getFileSizes: (paths) => invoke("file_get_sizes", { paths }),

  scanMusicFolder: (dir) => invoke("music_scan_folder", { dir }),
  getSavedMusicFolder: () => invoke("music_get_saved_folder"),
  saveMusicEnabled: (enabled) => invoke("music_save_enabled", { enabled }),
  pickMusicTrack: (folderPath, minDuration) => invoke("music_pick_track", { folderPath, minDuration }),
  scanVideoBgFolder: (dir) => invoke("videobg_scan_folder", { dir }),
  getSavedVideoBgFolder: () => invoke("videobg_get_saved_folder"),
  saveVideoBgEnabled: (enabled) => invoke("videobg_save_enabled", { enabled }),

  saveOutputDir: (dir) => invoke("settings_save_output_dir", { dir }),
  saveGpuEncoder: (encoder) => invoke("settings_save_gpu_encoder", { encoder }),
  saveAllSettings: (settings) => invoke("settings_save_all", { settings }),
  resetSettingsDefaults: () => invoke("settings_reset_defaults"),
  getSavedSettings: () => invoke("settings_get_saved"),

  checkForUpdates: () => invoke("update_check"),
  downloadLatestUpdate: () => invoke("update_download_latest"),

  minimizeWindow: () => invoke("window_minimize"),
  toggleMaximizeWindow: () => invoke("window_maximize_toggle"),
  isWindowMaximized: () => invoke("window_is_maximized"),
  closeWindow: () => invoke("window_close"),

  getTemplates: () => invoke("templates_get_all"),
  saveTemplates: (templates) => invoke("templates_save_all", { templates }),
  saveParagraphTempImage: (base64Data, filename) =>
    invoke("paragraph_save_temp_image", { base64Data, filename }),
  cleanupParagraphTemp: () => invoke("paragraph_cleanup_temp"),

  aiGetSettings: () => invoke("ai_get_settings"),
  aiSaveSettings: (patch) => invoke("ai_save_settings", { patch }),
  aiSetKey: (providerId, key) => invoke("ai_set_key", { providerId, key: key?.trim() || null }),
  aiTest: (providerId) => invoke("ai_test", { providerId }),
  aiListModels: (providerId) => invoke("ai_list_models", { providerId }),
  aiChat: (messages, opts) =>
    invoke("ai_chat", {
      messages,
      temperature: opts?.temperature ?? null,
      providerId: opts?.providerId ?? null,
    }),
};

/** Installs `window.nativeAPI` when running inside Tauri. Returns false in a plain browser. */
export function installNativeAPI(): boolean {
  if (!isTauri()) return false;
  window.nativeAPI = nativeAPI;
  return true;
}
