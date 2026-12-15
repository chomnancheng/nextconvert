//! Simple persistent key-value store backed by a JSON file.
//!
//! Deliberately uses the same file the Electron build wrote
//! (`<data_dir>/nextconvert/nextconvert-settings.json`, i.e. Electron's `userData`),
//! so settings, templates and — importantly — `deviceId` survive the migration.

use serde_json::{Map, Value};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Store {
    path: Option<PathBuf>,
    cache: Mutex<Map<String, Value>>,
}

impl Store {
    pub fn load(path: Option<PathBuf>) -> Self {
        let cache = path
            .as_ref()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .and_then(|v| match v {
                Value::Object(m) => Some(m),
                _ => None,
            })
            .unwrap_or_default();
        Self { path, cache: Mutex::new(cache) }
    }

    pub fn get(&self, key: &str) -> Option<Value> {
        self.cache.lock().unwrap().get(key).cloned()
    }

    pub fn get_str(&self, key: &str) -> String {
        self.get(key).and_then(|v| v.as_str().map(str::to_owned)).unwrap_or_default()
    }

    pub fn get_bool(&self, key: &str) -> bool {
        self.get(key).and_then(|v| v.as_bool()).unwrap_or(false)
    }

    pub fn set(&self, key: &str, value: Value) {
        let mut cache = self.cache.lock().unwrap();
        cache.insert(key.to_owned(), value);
        if let Some(path) = &self.path {
            if let Some(dir) = path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            // Non-fatal — silently ignore write errors (matches the Electron store).
            if let Ok(json) = serde_json::to_string_pretty(&*cache) {
                let _ = std::fs::write(path, json);
            }
        }
    }
}
