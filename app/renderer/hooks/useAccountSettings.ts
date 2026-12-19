import { useCallback, useEffect, useRef } from "react";
import type { Template } from "@/renderer/features/paragraph-tab/types";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import { pickProfileSettings, profileSettingsMatch, type SettingsApi } from "@/renderer/hooks/useSettings";

export interface AccountSettingsState {
  name: string;
  /** The account has saved sidebar settings. */
  hasSettings: boolean;
  /** The sidebar currently equals the account's saved settings. */
  matches: boolean;
  save: () => void;
  clear: () => void;
}

/**
 * Account ↔ settings sidebar. When the selected account (or its saved settings) changes, its sidebar settings are
 * loaded — only while `active`, because Image to Reels and AI Reels share one settings state. Manual changes
 * afterwards stay until the account changes again.
 */
export function useAccountSettings(
  account: Template | null,
  settingsApi: SettingsApi,
  active: boolean,
): AccountSettingsState | null {
  const { updateTemplate } = useTemplates();
  const { settings, loaded, applyProfileSettings } = settingsApi;
  const applied = useRef<string | null>(null);
  const saved = account?.reelSettings;
  const key = account ? `${account.id}:${saved ? JSON.stringify(saved) : ""}` : null;

  useEffect(() => {
    if (!active || !loaded || key === applied.current) return;
    applied.current = key;
    if (saved) applyProfileSettings(saved);
  }, [active, loaded, key, saved, applyProfileSettings]);

  const save = useCallback(() => {
    if (!account) return;
    const snapshot = pickProfileSettings(settings);
    // Mark as applied first so saving doesn't re-load what is already on screen.
    applied.current = `${account.id}:${JSON.stringify(snapshot)}`;
    updateTemplate(account.id, { reelSettings: snapshot });
  }, [account, settings, updateTemplate]);

  const clear = useCallback(() => {
    if (!account) return;
    applied.current = `${account.id}:`;
    updateTemplate(account.id, { reelSettings: undefined });
  }, [account, updateTemplate]);

  if (!account) return null;
  return {
    name: account.profileName || account.name,
    hasSettings: !!saved,
    matches: !!saved && profileSettingsMatch(settings, saved),
    save,
    clear,
  };
}
