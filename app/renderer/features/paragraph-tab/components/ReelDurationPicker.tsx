import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { cn } from "@/lib/utils";

export const DEFAULT_REEL_SECONDS = 59;
export const MIN_REEL_SECONDS = 5;
export const MAX_REEL_SECONDS = 600;

const STORAGE_KEY = "ai-reels-duration";

export function clampReelSeconds(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_REEL_SECONDS;
  return Math.min(MAX_REEL_SECONDS, Math.max(MIN_REEL_SECONDS, Math.round(n)));
}

/** Reel length for the AI Reels tab, remembered between sessions (default 59s). */
export function useReelDuration() {
  const [seconds, setSeconds] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return saved ? clampReelSeconds(saved) : DEFAULT_REEL_SECONDS;
  });
  const update = (n: number) => {
    const v = clampReelSeconds(n);
    setSeconds(v);
    localStorage.setItem(STORAGE_KEY, String(v));
  };
  return [seconds, update] as const;
}

interface ReelDurationPickerProps {
  seconds: number;
  onChange: (seconds: number) => void;
  disabled?: boolean;
}

export default function ReelDurationPicker({ seconds, onChange, disabled }: ReelDurationPickerProps) {
  const [custom, setCustom] = useState(seconds !== DEFAULT_REEL_SECONDS);
  const [draft, setDraft] = useState(String(seconds));
  useEffect(() => setDraft(String(seconds)), [seconds]);

  const commit = () => {
    const n = Number(draft);
    if (!draft.trim() || !Number.isFinite(n)) {
      setDraft(String(seconds));
      return;
    }
    onChange(n);
    setDraft(String(clampReelSeconds(n)));
  };

  const segment = (active: boolean) =>
    cn(
      "rounded-md px-3 py-1 text-xs font-medium transition-colors",
      active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Timer className="h-3.5 w-3.5" />
        Length
      </span>
      <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5" role="group" aria-label="Reel length">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={!custom}
          className={segment(!custom)}
          onClick={() => {
            setCustom(false);
            onChange(DEFAULT_REEL_SECONDS);
          }}
        >
          {DEFAULT_REEL_SECONDS}s
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={custom}
          className={segment(custom)}
          onClick={() => setCustom(true)}
        >
          Custom
        </button>
      </div>
      {custom && (
        <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="number"
            min={MIN_REEL_SECONDS}
            max={MAX_REEL_SECONDS}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            disabled={disabled}
            aria-label="Custom reel length in seconds"
            className="h-7 w-16 rounded-md border border-border bg-background px-2 text-xs tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          seconds ({MIN_REEL_SECONDS}–{MAX_REEL_SECONDS})
        </label>
      )}
    </div>
  );
}
