//! Folder scanning helpers (images, music, B-roll video).

use std::path::{Path, PathBuf};

const AUDIO_EXTS: &[&str] = &["mp3", "mp4", "m4a", "aac"];
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp"];
const VIDEO_EXTS: &[&str] = &[
    "mp4", "mov", "avi", "mkv", "webm", "m4v", "m2ts", "mts", "ts", "wmv", "flv", "3gp", "f4v",
];

fn has_ext(path: &Path, exts: &[&str]) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| exts.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn is_image(path: &Path) -> bool {
    has_ext(path, IMAGE_EXTS)
}

pub fn is_video(path: &Path) -> bool {
    has_ext(path, VIDEO_EXTS)
}

/// macOS AppleDouble sidecars (`._realname.ext`) are not real media; FFmpeg fails on them.
fn is_apple_double(name: &std::ffi::OsStr) -> bool {
    name.to_string_lossy().starts_with("._")
}

fn s(p: PathBuf) -> String {
    p.to_string_lossy().into_owned()
}

pub fn collect_images(dir: &Path, out: &mut Vec<String>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for entry in rd.flatten() {
        if is_apple_double(&entry.file_name()) {
            continue;
        }
        let Ok(ft) = entry.file_type() else { continue };
        let full = entry.path();
        if ft.is_dir() {
            collect_images(&full, out);
        } else if is_image(&full) {
            out.push(s(full));
        }
    }
}

/// Recursively collects videos; skips `converted` output folders so re-dropping a folder doesn't re-queue results.
pub fn collect_videos(dir: &Path, out: &mut Vec<String>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for entry in rd.flatten() {
        if is_apple_double(&entry.file_name()) {
            continue;
        }
        let Ok(ft) = entry.file_type() else { continue };
        let full = entry.path();
        if ft.is_dir() {
            if entry.file_name() != "converted" {
                collect_videos(&full, out);
            }
        } else if is_video(&full) {
            out.push(s(full));
        }
    }
}

pub fn list_audio_files(dir: &str) -> Vec<String> {
    let Ok(rd) = std::fs::read_dir(dir) else { return vec![] };
    rd.flatten()
        .filter(|e| {
            e.file_type().map(|t| t.is_file()).unwrap_or(false)
                && !is_apple_double(&e.file_name())
                && has_ext(&e.path(), AUDIO_EXTS)
        })
        .map(|e| s(e.path()))
        .collect()
}

/// If `dir` doesn't exist, try a sibling whose name matches after trimming whitespace.
fn resolve_existing_folder_path(dir: &str) -> String {
    let p = Path::new(dir);
    if p.is_dir() {
        return dir.to_owned();
    }
    let (Some(parent), Some(name)) = (p.parent(), p.file_name()) else { return dir.to_owned() };
    let target = name.to_string_lossy().trim().to_owned();
    if target.is_empty() {
        return dir.to_owned();
    }
    std::fs::read_dir(parent)
        .ok()
        .and_then(|rd| {
            rd.flatten().find(|e| {
                e.file_type().map(|t| t.is_dir()).unwrap_or(false)
                    && e.file_name().to_string_lossy().trim() == target
            })
        })
        .map(|e| s(e.path()))
        .unwrap_or_else(|| dir.to_owned())
}

pub struct VideoBgScan {
    pub files: Vec<String>,
    /// -2 = folder missing, -1 = unreadable, otherwise count of all files found.
    pub total_files: i64,
    pub folder_path: String,
}

pub fn list_video_bg_files(dir: &str) -> VideoBgScan {
    let folder_path = resolve_existing_folder_path(dir);
    if let Err(e) = std::fs::read_dir(&folder_path) {
        println!("[videobg] raw read failed: {e}");
        let total_files = if e.kind() == std::io::ErrorKind::NotFound { -2 } else { -1 };
        return VideoBgScan { files: vec![], total_files, folder_path };
    }

    fn collect(d: &Path, files: &mut Vec<String>, total: &mut i64) {
        let Ok(rd) = std::fs::read_dir(d) else { return };
        for entry in rd.flatten() {
            if is_apple_double(&entry.file_name()) {
                continue;
            }
            let full = entry.path();
            // Follows symlinks, like fs.statSync.
            let Ok(meta) = std::fs::metadata(&full) else { continue };
            if meta.is_dir() {
                collect(&full, files, total);
            } else if meta.is_file() {
                *total += 1;
                if has_ext(&full, VIDEO_EXTS) {
                    files.push(s(full));
                }
            }
        }
    }

    let mut files = vec![];
    let mut total_files = 0;
    collect(Path::new(&folder_path), &mut files, &mut total_files);
    println!("[videobg] scan \"{folder_path}\": {}/{total_files} video files found", files.len());
    VideoBgScan { files, total_files, folder_path }
}
