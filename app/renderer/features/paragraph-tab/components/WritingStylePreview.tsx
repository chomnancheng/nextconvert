import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, RefreshCw, Settings2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import { useAiSettings } from "@/renderer/hooks/useAiSettings";
import { useAppNav } from "@/renderer/lib/appNav";
import type { WritingStyle } from "../types";
import { useTemplates } from "../hooks/useTemplates";
import { useLayoutTemplates, STORY_CARD_ID } from "../hooks/useLayoutTemplates";
import { callAI } from "./AIGeneratePanel";
import AccountLayoutPreview from "./AccountLayoutPreview";
import { countWordsInPost } from "../utils/postValidation";

const SAMPLES_KEY = "writing-style-samples";
const ACCOUNT_KEY = "writing-styles-preview-account";
const LAYOUT_KEY = "writing-styles-preview-layout";
const ACCOUNT_LAYOUT = "__account";
const PLACEHOLDER =
  '<i>Press “Generate sample” to see a post written in this style.</i>';
const SAMPLE_ACCOUNT = { profileName: "Sample Account", profileImage: "", readMoreText: "Link read more at comment" };

interface Sample {
  text: string;
  /** Prompt + word length the sample was written with, to flag it once the style is edited. */
  prompt: string;
  wordCount: number;
}

function loadSamples(): Record<string, Sample> {
  try {
    return JSON.parse(localStorage.getItem(SAMPLES_KEY) ?? "{}") as Record<string, Sample>;
  } catch {
    return {};
  }
}

function saveSample(styleId: string, sample: Sample | null) {
  const all = loadSamples();
  if (sample) all[styleId] = sample;
  else delete all[styleId];
  localStorage.setItem(SAMPLES_KEY, JSON.stringify(all));
}

/** Writing Styles page: one AI-written sample post in the current (unsaved) style, drawn in a real layout. */
export default function WritingStylePreview({
  styleId,
  draft,
  dims,
}: {
  /** Saved style id (its last sample is kept), or null while creating a new style. */
  styleId: string | null;
  draft: Pick<WritingStyle, "prompt" | "wordCount">;
  dims: { width: number; height: number };
}) {
  const { templates: accounts } = useTemplates();
  const { templates: layouts } = useLayoutTemplates();
  const { activeReady } = useAiSettings();
  const { openSettings } = useAppNav();

  const [accountId, setAccountId] = useState<string | null>(() => localStorage.getItem(ACCOUNT_KEY));
  const [layoutChoice, setLayoutChoice] = useState<string>(() => localStorage.getItem(LAYOUT_KEY) ?? ACCOUNT_LAYOUT);
  const [sample, setSample] = useState<Sample | null>(() => (styleId ? loadSamples()[styleId] ?? null : null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSample(styleId ? loadSamples()[styleId] ?? null : null);
    setError(null);
  }, [styleId]);

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? null;
  const layout = useMemo(() => {
    const wanted = layoutChoice === ACCOUNT_LAYOUT ? account?.layoutId ?? STORY_CARD_ID : layoutChoice;
    return layouts.find((l) => l.id === wanted) ?? layouts.find((l) => l.id === STORY_CARD_ID) ?? layouts[0] ?? null;
  }, [layoutChoice, account, layouts]);

  const stale = !!sample && (sample.prompt !== draft.prompt.trim() || sample.wordCount !== draft.wordCount);
  const canGenerate = activeReady && draft.prompt.trim().length > 0 && !loading;

  const generate = async () => {
    setError(null);
    setLoading(true);
    try {
      const [text] = await callAI({ prompt: draft.prompt.trim(), wordCount: draft.wordCount }, 1);
      if (!text) throw new Error("No post returned — try again.");
      const next = { text, prompt: draft.prompt.trim(), wordCount: draft.wordCount };
      setSample(next);
      if (styleId) saveSample(styleId, next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const words = sample ? countWordsInPost(sample.text) : 0;

  return (
    <aside className="flex w-[300px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-sidebar px-4 py-4">
      <div>
        <h2 className="text-[13px] font-semibold">Preview</h2>
        <p className="text-[11px] text-muted-foreground">A sample post written with the prompt as it is now.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-medium text-muted-foreground">Account</label>
          <Select
            value={account?.id ?? ""}
            onValueChange={(v) => {
              setAccountId(v);
              localStorage.setItem(ACCOUNT_KEY, v);
            }}
          >
            <SelectTrigger className="h-7 text-[11px]">
              <SelectValue placeholder="Sample" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id} className="text-[12px]">
                  {a.profileName || a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-medium text-muted-foreground">Layout</label>
          <Select
            value={layoutChoice}
            onValueChange={(v) => {
              setLayoutChoice(v);
              localStorage.setItem(LAYOUT_KEY, v);
            }}
          >
            <SelectTrigger className="h-7 text-[11px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ACCOUNT_LAYOUT} className="text-[12px]">Account's layout</SelectItem>
              <SelectSeparator />
              {layouts.map((l) => (
                <SelectItem key={l.id} value={l.id} className="text-[12px]">
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {layout && (
        <div
          className={cn("mx-auto w-full overflow-hidden rounded-lg border border-border transition-opacity", loading && "opacity-60")}
          style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
        >
          <AccountLayoutPreview layout={layout} account={account ?? SAMPLE_ACCOUNT} text={sample?.text ?? PLACEHOLDER} dims={dims} />
        </div>
      )}

      {sample && (
        <p className={cn("text-[10px]", words > draft.wordCount ? "text-amber-600" : "text-muted-foreground")}>
          {words} words · limit {draft.wordCount}
          {stale && <span className="text-amber-600"> · prompt changed since this sample</span>}
        </p>
      )}

      {activeReady ? (
        <button
          type="button"
          onClick={() => void generate()}
          disabled={!canGenerate}
          className={cn(
            "inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
            canGenerate
              ? "border-violet-500/60 bg-violet-500/10 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
              : "cursor-not-allowed border-border bg-muted text-muted-foreground opacity-70",
          )}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : sample ? (
            <RefreshCw className="h-3.5 w-3.5" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {loading ? "Writing…" : sample ? "Generate another" : "Generate sample"}
        </button>
      ) : (
        <button type="button" onClick={() => openSettings("ai")} className="btn-secondary justify-center text-xs">
          <Settings2 className="h-3.5 w-3.5" />
          Set up AI to preview
        </button>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
          <p className="text-[11px] leading-relaxed text-destructive">{error}</p>
        </div>
      )}
    </aside>
  );
}
