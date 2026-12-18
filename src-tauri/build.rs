// The app ACL manifest is required because the production window is served from
// http://localhost (tauri-plugin-localhost, for Clerk). Tauri refuses custom commands from a
// remote origin unless they are granted by a capability — see capabilities/localhost.json.
// Keep this list in sync with `generate_handler!` in src/lib.rs.
const COMMANDS: &[&str] = &[
    "device_get_id",
    "device_get_name",
    "auth_oauth_listen",
    "video_convert_run",
    "dialog_open_videos",
    "dialog_open_video_folder",
    "files_expand_video_paths",
    "dialog_open_files",
    "dialog_open_folder",
    "dialog_pick_folder",
    "files_expand_image_paths",
    "music_scan_folder",
    "music_get_saved_folder",
    "music_save_enabled",
    "music_pick_track",
    "videobg_scan_folder",
    "videobg_get_saved_folder",
    "videobg_save_enabled",
    "settings_save_output_dir",
    "settings_get_saved",
    "settings_save_all",
    "settings_reset_defaults",
    "settings_save_gpu_encoder",
    "templates_get_all",
    "templates_save_all",
    "paragraph_save_temp_image",
    "paragraph_cleanup_temp",
    "image_to_data_url",
    "file_get_sizes",
    "convert_run",
    "convert_cancel",
    "encoder_list",
    "shell_show_item",
    "shell_open_privacy_settings",
    "shell_open_url",
    "window_minimize",
    "window_maximize_toggle",
    "window_is_maximized",
    "window_close",
    "update_check",
    "update_download_latest",
    "ai_get_settings",
    "ai_save_settings",
    "ai_set_key",
    "ai_test",
    "ai_list_models",
    "ai_chat",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("failed to run tauri-build");
}
