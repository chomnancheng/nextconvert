import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Shared AI settings state (Settings → AI page and the AI Generate panel stay in sync).
 * Source of truth is the backend (`src-tauri/src/ai.rs`); API keys never come back here.
 */
let current: AiSettings | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: AiSettings) {
  current = next;
  listeners.forEach((l) => l());
}

/** One-time move of keys the old AI panel kept in localStorage into the backend store. */
async function migrateLegacyLocalStorage(settings: AiSettings): Promise<AiSettings> {
  if (localStorage.getItem("ai-migrated-v1")) return settings;
  let next = settings;
  const legacy: Array<[AiProvider["id"], string]> = [
    ["groq", "groq-key"],
    ["openai", "oai-key"],
  ];
  for (const [id, storageKey] of legacy) {
    const key = localStorage.getItem(storageKey)?.trim();
    const has = next.providers.find((p) => p.id === id)?.hasKey;
    if (key && !has) next = await window.nativeAPI.aiSetKey(id, key);
    localStorage.removeItem(storageKey);
  }
  const legacyProvider = localStorage.getItem("ai-provider");
  if (legacyProvider === "groq" || legacyProvider === "openai") {
    next = await window.nativeAPI.aiSaveSettings({ activeProvider: legacyProvider });
  }
  localStorage.removeItem("ai-provider");
  localStorage.setItem("ai-migrated-v1", "1");
  return next;
}

function ensureLoaded() {
  if (current || loading) return;
  loading = window.nativeAPI
    .aiGetSettings()
    .then(migrateLegacyLocalStorage)
    .then(publish)
    .catch((e) => console.error("[ai] failed to load settings", e))
    .finally(() => {
      loading = null;
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAiSettings() {
  const settings = useSyncExternalStore(subscribe, () => current);

  useEffect(ensureLoaded, []);

  const save = useCallback(async (patch: AiSettingsPatch) => {
    publish(await window.nativeAPI.aiSaveSettings(patch));
  }, []);

  const setKey = useCallback(async (providerId: AiProvider["id"], key: string | null) => {
    publish(await window.nativeAPI.aiSetKey(providerId, key));
  }, []);

  const active = settings?.providers.find((p) => p.id === settings.activeProvider) ?? null;
  /** Ready to generate: has a model + base URL, and a key when the provider needs one. */
  const activeReady = !!active && !!active.model && !!active.baseUrl && (!active.requiresKey || active.hasKey);

  return { settings, active, activeReady, save, setKey };
}
