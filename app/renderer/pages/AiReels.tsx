import SettingsPanel from "@/renderer/pages/Settings";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import ParagraphTab from "@/renderer/features/paragraph-tab/ParagraphTab";
import type { SettingsApi } from "@/renderer/hooks/useSettings";
import { useState } from "react";
import type { Template } from "@/renderer/features/paragraph-tab/types";
import { useAccountSettings } from "@/renderer/hooks/useAccountSettings";
import { useAppNav } from "@/renderer/lib/appNav";

/**
 * AI Reels: the AI provider from Settings → AI (DeepSeek by default) writes scripts on a topic,
 * each script is rendered with a layout + profile, then encoded as one MP4 of the chosen length.
 */
export default function AiReels({ settingsApi }: { settingsApi: SettingsApi }) {
  const s = settingsApi;
  const { page } = useAppNav();
  const [account, setAccount] = useState<Template | null>(null);
  const accountSettings = useAccountSettings(account, settingsApi, page === "ai-reels");

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="shrink-0 px-6 pb-4 pt-5">
          <h1 className="text-[17px] font-semibold tracking-tight">AI Reels</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Give AI a topic, review the scripts, and export each one as a reel (59s or a custom length).
          </p>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pb-6">
          <ParagraphTab settings={s.settings} variant="ai-reels" onAccountChange={setAccount} />
        </div>
      </div>

      <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-sidebar">
        <ScrollArea className="h-full">
          <SettingsPanel
            settings={s.settings}
            onPreset={s.setPreset}
            onDuration={s.setDuration}
            onQuality={s.setQuality}
            onWatermark={s.setWatermark}
            onMusic={s.setMusic}
            onVideoBg={s.setVideoBg}
            onMetadata={s.setMetadata}
            onOutputDir={s.setOutputDir}
            onEncoder={s.setEncoder}
            onPhotoFit={s.setPhotoFit}
            onConcurrentJobs={s.setConcurrentJobs}
            onCustomSize={s.setCustomSize}
            onResetDefaults={s.reset}
            encoderOptions={s.encoders}
            hideDuration
            account={accountSettings}
          />
        </ScrollArea>
      </aside>
    </div>
  );
}
