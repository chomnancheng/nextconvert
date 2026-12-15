//! AI text generation via OpenAI-compatible chat-completions APIs (DeepSeek, OpenAI, Groq, custom).
//!
//! Requests are made from the backend so API keys never return to the webview and provider
//! CORS rules don't matter. Non-secret settings live under the `aiSettings` store key; keys live
//! under `aiKeys` (same local settings file; the renderer only ever sees `hasKey` + last 4 chars).

use crate::store::Store;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::time::{Duration, Instant};

pub struct BuiltinProvider {
    pub id: &'static str,
    pub label: &'static str,
    pub base_url: &'static str,
    pub model: &'static str,
    pub key_url: &'static str,
    pub key_placeholder: &'static str,
    pub requires_key: bool,
}

pub const PROVIDERS: &[BuiltinProvider] = &[
    BuiltinProvider {
        id: "deepseek",
        label: "DeepSeek",
        base_url: "https://api.deepseek.com",
        model: "deepseek-chat",
        key_url: "https://platform.deepseek.com/api_keys",
        key_placeholder: "sk-…",
        requires_key: true,
    },
    BuiltinProvider {
        id: "openai",
        label: "OpenAI",
        base_url: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
        key_url: "https://platform.openai.com/api-keys",
        key_placeholder: "sk-…",
        requires_key: true,
    },
    BuiltinProvider {
        id: "groq",
        label: "Groq",
        base_url: "https://api.groq.com/openai/v1",
        model: "llama-3.1-8b-instant",
        key_url: "https://console.groq.com/keys",
        key_placeholder: "gsk_…",
        requires_key: true,
    },
    BuiltinProvider {
        id: "custom",
        label: "Custom endpoint",
        base_url: "",
        model: "",
        key_url: "",
        key_placeholder: "Optional for local servers",
        requires_key: false,
    },
];

const DEFAULT_PROVIDER: &str = "deepseek";
const DEFAULT_TEMPERATURE: f64 = 0.85;

fn builtin(id: &str) -> Option<&'static BuiltinProvider> {
    PROVIDERS.iter().find(|p| p.id == id)
}

// ── Settings shape (renderer-facing) ────────────────────────────────────────

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderView {
    pub id: String,
    pub label: String,
    pub base_url: String,
    pub default_base_url: String,
    pub model: String,
    pub default_model: String,
    pub key_url: String,
    pub key_placeholder: String,
    pub requires_key: bool,
    pub has_key: bool,
    /// Last 4 characters of the saved key, for display only.
    pub key_hint: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSettingsView {
    pub active_provider: String,
    pub temperature: f64,
    pub providers: Vec<ProviderView>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderPatch {
    pub base_url: Option<String>,
    pub model: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSettingsPatch {
    pub active_provider: Option<String>,
    pub temperature: Option<f64>,
    pub providers: Option<std::collections::HashMap<String, ProviderPatch>>,
}

fn stored_settings(store: &Store) -> Map<String, Value> {
    match store.get("aiSettings") {
        Some(Value::Object(m)) => m,
        _ => Map::new(),
    }
}

fn stored_keys(store: &Store) -> Map<String, Value> {
    match store.get("aiKeys") {
        Some(Value::Object(m)) => m,
        _ => Map::new(),
    }
}

fn provider_override<'a>(settings: &'a Map<String, Value>, id: &str, field: &str) -> Option<&'a str> {
    settings
        .get("providers")?
        .get(id)?
        .get(field)?
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

pub fn get_settings(store: &Store) -> AiSettingsView {
    let settings = stored_settings(store);
    let keys = stored_keys(store);
    let active = settings
        .get("activeProvider")
        .and_then(Value::as_str)
        .filter(|id| builtin(id).is_some())
        .unwrap_or(DEFAULT_PROVIDER)
        .to_owned();
    let temperature = settings
        .get("temperature")
        .and_then(Value::as_f64)
        .unwrap_or(DEFAULT_TEMPERATURE)
        .clamp(0.0, 2.0);

    let providers = PROVIDERS
        .iter()
        .map(|p| {
            let key = keys.get(p.id).and_then(Value::as_str).unwrap_or("");
            let hint: String = {
                let chars: Vec<char> = key.chars().collect();
                chars[chars.len().saturating_sub(4)..].iter().collect()
            };
            ProviderView {
                id: p.id.into(),
                label: p.label.into(),
                base_url: provider_override(&settings, p.id, "baseUrl").unwrap_or(p.base_url).into(),
                default_base_url: p.base_url.into(),
                model: provider_override(&settings, p.id, "model").unwrap_or(p.model).into(),
                default_model: p.model.into(),
                key_url: p.key_url.into(),
                key_placeholder: p.key_placeholder.into(),
                requires_key: p.requires_key,
                has_key: !key.is_empty(),
                key_hint: if key.is_empty() { String::new() } else { hint },
            }
        })
        .collect();

    AiSettingsView { active_provider: active, temperature, providers }
}

pub fn save_settings(store: &Store, patch: AiSettingsPatch) -> Result<AiSettingsView, String> {
    let mut settings = stored_settings(store);
    if let Some(id) = patch.active_provider {
        if builtin(&id).is_none() {
            return Err(format!("Unknown provider \"{id}\"."));
        }
        settings.insert("activeProvider".into(), json!(id));
    }
    if let Some(t) = patch.temperature {
        settings.insert("temperature".into(), json!(t.clamp(0.0, 2.0)));
    }
    if let Some(patches) = patch.providers {
        let providers = settings.entry("providers").or_insert_with(|| json!({}));
        if !providers.is_object() {
            *providers = json!({});
        }
        for (id, p) in patches {
            if builtin(&id).is_none() {
                continue;
            }
            let entry = providers
                .as_object_mut()
                .unwrap()
                .entry(id)
                .or_insert_with(|| json!({}));
            if let Some(v) = p.base_url {
                entry["baseUrl"] = json!(v.trim());
            }
            if let Some(v) = p.model {
                entry["model"] = json!(v.trim());
            }
        }
    }
    store.set("aiSettings", Value::Object(settings));
    Ok(get_settings(store))
}

/// Saves (or with `None`/empty, removes) a provider's API key.
pub fn set_key(store: &Store, provider_id: &str, key: Option<String>) -> Result<AiSettingsView, String> {
    if builtin(provider_id).is_none() {
        return Err(format!("Unknown provider \"{provider_id}\"."));
    }
    let mut keys = stored_keys(store);
    match key.map(|k| k.trim().to_owned()).filter(|k| !k.is_empty()) {
        Some(k) => {
            keys.insert(provider_id.into(), json!(k));
        }
        None => {
            keys.remove(provider_id);
        }
    }
    store.set("aiKeys", Value::Object(keys));
    Ok(get_settings(store))
}

// ── HTTP ───────────────────────────────────────────────────────────────────

struct Resolved {
    label: String,
    base_url: String,
    model: String,
    key: String,
}

fn resolve(store: &Store, provider_id: Option<&str>) -> Result<Resolved, String> {
    let view = get_settings(store);
    let id = provider_id.unwrap_or(&view.active_provider);
    let p = view
        .providers
        .into_iter()
        .find(|p| p.id == id)
        .ok_or_else(|| format!("Unknown provider \"{id}\"."))?;
    let key = stored_keys(store).get(id).and_then(Value::as_str).unwrap_or("").to_owned();
    if p.base_url.trim().is_empty() {
        return Err(format!("Set a base URL for {} in Settings → AI.", p.label));
    }
    if p.model.trim().is_empty() {
        return Err(format!("Choose a model for {} in Settings → AI.", p.label));
    }
    if p.requires_key && key.is_empty() {
        return Err(format!("Add your {} API key in Settings → AI.", p.label));
    }
    Ok(Resolved {
        label: p.label,
        base_url: p.base_url.trim_end_matches('/').to_owned(),
        model: p.model,
        key,
    })
}

fn client(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(concat!("NextConvert/", env!("CARGO_PKG_VERSION")))
        .timeout(timeout)
        .build()
        .map_err(|e| e.to_string())
}

fn with_auth(req: reqwest::RequestBuilder, key: &str) -> reqwest::RequestBuilder {
    if key.is_empty() { req } else { req.bearer_auth(key) }
}

fn friendly_error(status: u16, body: &str, label: &str) -> String {
    let api_msg = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| {
            v.pointer("/error/message")
                .or_else(|| v.get("message"))
                .and_then(Value::as_str)
                .map(str::to_owned)
        })
        .unwrap_or_default();
    match status {
        401 | 403 => format!("{label} rejected the API key. Check it in Settings → AI."),
        402 => format!("{label} reports insufficient balance. Top up your account and try again."),
        404 => format!("{label} couldn't find that model or endpoint. Check the model name and base URL. {api_msg}"),
        429 => format!("{label} rate limit or quota reached. Wait a moment or check your usage limits."),
        500..=599 => format!("{label} is temporarily unavailable ({status}). Try again shortly."),
        _ if !api_msg.is_empty() => format!("{label}: {api_msg}"),
        _ => format!("{label} returned HTTP {status}."),
    }
}

fn network_error(e: reqwest::Error, label: &str) -> String {
    if e.is_timeout() {
        format!("{label} took too long to respond. Try again or use a faster model.")
    } else if e.is_connect() {
        format!("Couldn't reach {label}. Check your internet connection and the base URL.")
    } else {
        format!("{label} request failed: {e}")
    }
}

#[derive(Debug, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

pub async fn chat(
    store: &Store,
    provider_id: Option<&str>,
    messages: Vec<ChatMessage>,
    temperature: Option<f64>,
) -> Result<String, String> {
    let r = resolve(store, provider_id)?;
    let temperature = temperature.unwrap_or_else(|| get_settings(store).temperature);
    let body = json!({
        "model": r.model,
        "messages": messages.iter().map(|m| json!({ "role": m.role, "content": m.content })).collect::<Vec<_>>(),
        "temperature": temperature,
        "stream": false,
    });
    let res = with_auth(client(Duration::from_secs(180))?.post(format!("{}/chat/completions", r.base_url)), &r.key)
        .json(&body)
        .send()
        .await
        .map_err(|e| network_error(e, &r.label))?;
    let status = res.status().as_u16();
    let text = res.text().await.map_err(|e| network_error(e, &r.label))?;
    if !(200..300).contains(&status) {
        return Err(friendly_error(status, &text, &r.label));
    }
    let v: Value = serde_json::from_str(&text).map_err(|_| format!("{} returned an unexpected response.", r.label))?;
    v.pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .map(str::to_owned)
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| format!("{} returned an empty response.", r.label))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestResult {
    pub ok: bool,
    pub message: String,
    pub latency_ms: u64,
}

/// Sends a tiny completion to verify key + base URL + model.
pub async fn test(store: &Store, provider_id: &str) -> TestResult {
    let started = Instant::now();
    let result = chat(
        store,
        Some(provider_id),
        vec![ChatMessage { role: "user".into(), content: "Reply with the single word: OK".into() }],
        Some(0.0),
    )
    .await;
    let latency_ms = started.elapsed().as_millis() as u64;
    match result {
        Ok(_) => {
            let model = resolve(store, Some(provider_id)).map(|r| r.model).unwrap_or_default();
            TestResult { ok: true, message: format!("Connected · {model} responded in {latency_ms} ms"), latency_ms }
        }
        Err(message) => TestResult { ok: false, message, latency_ms },
    }
}

/// `GET {base}/models` — supported by DeepSeek, OpenAI, Groq, OpenRouter, Ollama, LM Studio…
pub async fn list_models(store: &Store, provider_id: &str) -> Result<Vec<String>, String> {
    let view = get_settings(store);
    let p = view
        .providers
        .iter()
        .find(|p| p.id == provider_id)
        .ok_or_else(|| format!("Unknown provider \"{provider_id}\"."))?;
    if p.base_url.trim().is_empty() {
        return Err("Set a base URL first.".into());
    }
    let key = stored_keys(store).get(provider_id).and_then(Value::as_str).unwrap_or("").to_owned();
    if p.requires_key && key.is_empty() {
        return Err(format!("Save your {} API key first.", p.label));
    }
    let res = with_auth(
        client(Duration::from_secs(20))?.get(format!("{}/models", p.base_url.trim_end_matches('/'))),
        &key,
    )
    .send()
    .await
    .map_err(|e| network_error(e, &p.label))?;
    let status = res.status().as_u16();
    let text = res.text().await.unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(friendly_error(status, &text, &p.label));
    }
    let v: Value = serde_json::from_str(&text).map_err(|_| "Unexpected model list response.".to_string())?;
    let mut ids: Vec<String> = v
        .get("data")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(|m| m.get("id").and_then(Value::as_str).map(str::to_owned)).collect())
        .unwrap_or_default();
    ids.sort();
    ids.dedup();
    Ok(ids)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mem_store() -> Store {
        Store::load(None)
    }

    #[test]
    fn defaults_and_overrides() {
        let s = mem_store();
        let v = get_settings(&s);
        assert_eq!(v.active_provider, "deepseek");
        assert!(v.providers.iter().all(|p| !p.has_key));

        let v = save_settings(
            &s,
            AiSettingsPatch {
                active_provider: Some("groq".into()),
                temperature: Some(5.0),
                providers: Some([("groq".to_string(), ProviderPatch { base_url: None, model: Some(" llama-x ".into()) })].into()),
            },
        )
        .unwrap();
        assert_eq!(v.active_provider, "groq");
        assert_eq!(v.temperature, 2.0);
        let groq = v.providers.iter().find(|p| p.id == "groq").unwrap();
        assert_eq!(groq.model, "llama-x");
        assert_eq!(groq.default_model, "llama-3.1-8b-instant");

        // Clearing an override falls back to the default.
        let v = save_settings(
            &s,
            AiSettingsPatch {
                active_provider: None,
                temperature: None,
                providers: Some([("groq".to_string(), ProviderPatch { base_url: None, model: Some("".into()) })].into()),
            },
        )
        .unwrap();
        assert_eq!(v.providers.iter().find(|p| p.id == "groq").unwrap().model, "llama-3.1-8b-instant");
    }

    #[test]
    fn keys_are_masked() {
        let s = mem_store();
        let v = set_key(&s, "deepseek", Some("  sk-abcdef123456  ".into())).unwrap();
        let ds = v.providers.iter().find(|p| p.id == "deepseek").unwrap();
        assert!(ds.has_key);
        assert_eq!(ds.key_hint, "3456");
        assert!(serde_json::to_string(&v).unwrap().find("abcdef").is_none());
        let v = set_key(&s, "deepseek", None).unwrap();
        assert!(!v.providers.iter().find(|p| p.id == "deepseek").unwrap().has_key);
        assert!(set_key(&s, "nope", Some("x".into())).is_err());
    }

    #[test]
    fn resolve_requires_key() {
        let s = mem_store();
        let err = resolve(&s, Some("deepseek")).err().unwrap();
        assert!(err.contains("API key"));
        set_key(&s, "deepseek", Some("sk-1".into())).unwrap();
        let r = resolve(&s, None).unwrap();
        assert_eq!(r.base_url, "https://api.deepseek.com");
        assert_eq!(r.model, "deepseek-chat");
    }

    /// Minimal OpenAI-compatible server: answers one request per connection with `reply`,
    /// and records the raw request text.
    fn mock_server(replies: Vec<(u16, &'static str)>) -> (String, std::sync::mpsc::Receiver<String>) {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            for (status, body) in replies {
                let (mut sock, _) = listener.accept().unwrap();
                let mut buf = vec![0u8; 65536];
                let mut req = String::new();
                loop {
                    let n = sock.read(&mut buf).unwrap();
                    req.push_str(&String::from_utf8_lossy(&buf[..n]));
                    if let Some(h) = req.find("\r\n\r\n") {
                        let len = req[..h]
                            .lines()
                            .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap()))
                            .unwrap_or(0);
                        if req.len() >= h + 4 + len { break; }
                    }
                    if n == 0 { break; }
                }
                tx.send(req).unwrap();
                let resp = format!(
                    "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                sock.write_all(resp.as_bytes()).unwrap();
            }
        });
        (url, rx)
    }

    #[tokio::test(flavor = "current_thread")]
    async fn chat_against_mock_server() {
        let (url, rx) = mock_server(vec![
            (200, r#"{"choices":[{"message":{"role":"assistant","content":"Post one\n\nPost two"}}]}"#),
            (401, r#"{"error":{"message":"Authentication Fails"}}"#),
            (200, r#"{"data":[{"id":"m-b"},{"id":"m-a"},{"id":"m-a"}]}"#),
        ]);
        let s = mem_store();
        save_settings(
            &s,
            AiSettingsPatch {
                active_provider: Some("custom".into()),
                temperature: Some(0.5),
                providers: Some([("custom".to_string(), ProviderPatch { base_url: Some(format!("{url}/v1/")), model: Some("my-model".into()) })].into()),
            },
        )
        .unwrap();
        set_key(&s, "custom", Some("secret-123".into())).unwrap();

        let out = chat(&s, None, vec![ChatMessage { role: "user".into(), content: "hi".into() }], None).await.unwrap();
        assert_eq!(out, "Post one\n\nPost two");
        let req = rx.recv().unwrap();
        assert!(req.starts_with("POST /v1/chat/completions "), "{req}");
        assert!(req.to_ascii_lowercase().contains("authorization: bearer secret-123"));
        let body: Value = serde_json::from_str(&req[req.find("\r\n\r\n").unwrap() + 4..]).unwrap();
        assert_eq!(body["model"], "my-model");
        assert_eq!(body["temperature"], 0.5);
        assert_eq!(body["messages"][0]["content"], "hi");

        let err = chat(&s, None, vec![ChatMessage { role: "user".into(), content: "hi".into() }], None).await.unwrap_err();
        assert!(err.contains("rejected the API key"), "{err}");
        rx.recv().unwrap();

        assert_eq!(list_models(&s, "custom").await.unwrap(), vec!["m-a", "m-b"]);
        assert!(rx.recv().unwrap().starts_with("GET /v1/models "));
    }
}
