import { Loader2, Clapperboard, CheckCircle2, AlertCircle, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { fileManagerName } from "@/renderer/lib/platform";
import type { ConvertStatus } from "@/renderer/hooks/useConvert";

interface ConvertBarProps {
  fileCount: number;
  status: ConvertStatus;
  progress: number;
  currentLabel: string;
  outputPaths: string[];
  errorMessage: string | null;
  onConvert: () => void;
  onStop: () => void;
  onReset: () => void;
}

export default function ConvertBar({
  fileCount,
  status,
  progress,
  currentLabel,
  outputPaths,
  errorMessage,
  onConvert,
  onStop,
  onReset,
}: ConvertBarProps) {
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const isIdle = status === "idle";

  const showInFinder = (p: string) => window.nativeAPI.showItem(p);
  const savedCount = outputPaths.length;
  const showSavedBanner = savedCount > 0 && (isRunning || isDone);
  const latestOutputPath = savedCount > 0 ? outputPaths[savedCount - 1]! : "";

  return (
    <div className="flex flex-col gap-3">

      {/* ── Action row: status left, actions right ── */}
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          {isRunning || isDone ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate font-medium text-foreground">
                  {isDone ? "Conversion complete" : currentLabel || "Converting…"}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200 ease-out",
                    isDone ? "bg-success" : "bg-primary",
                  )}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="truncate text-[13px] text-muted-foreground">
              {fileCount === 0
                ? "Add images to get started."
                : fileCount === 1
                  ? "1 image ready → 1 video"
                  : `${fileCount} images ready → ${fileCount} videos`}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(isDone || isError || (isRunning && savedCount > 0)) && (
            <button type="button" onClick={onReset} className="btn-ghost">
              Start over
            </button>
          )}
          {isRunning && (
            <button
              type="button"
              onClick={onStop}
              className="btn border border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={isIdle || isError ? onConvert : undefined}
            disabled={isRunning || fileCount === 0}
            className="btn-primary h-9 px-4"
          >
            {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
            {isRunning ? "Converting…" : fileCount > 1 ? `Convert ${fileCount}` : "Convert"}
          </button>
        </div>
      </div>

      {/* ── Saved videos (partial while running, full when done) ── */}
      {showSavedBanner && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border px-3 py-2",
            isDone
              ? "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/40"
              : "border-border bg-muted/60",
          )}
        >
          <CheckCircle2
            className={cn(
              "h-4 w-4 shrink-0",
              isDone ? "text-green-600 dark:text-green-400" : "text-muted-foreground",
            )}
          />
          <p
            className={cn(
              "text-xs font-medium",
              isDone ? "text-green-800 dark:text-green-300" : "text-foreground",
            )}
          >
            {isDone
              ? savedCount === 1
                ? "Done — 1 video saved."
                : `Done — ${savedCount} videos saved.`
              : savedCount === 1
                ? "1 video saved so far…"
                : `${savedCount}/${fileCount} videos saved…`}
          </p>
          <button
            type="button"
            onClick={() => showInFinder(latestOutputPath)}
            className={cn(
              "ml-auto shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
              isDone
                ? "text-green-700 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-900/60"
                : "text-foreground hover:bg-muted",
            )}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Show in {fileManagerName}
          </button>
        </div>
      )}
      {isDone && savedCount > 0 && errorMessage && (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">
          {errorMessage}
        </p>
      )}

      {/* ── Error notice ── */}
      {isError && errorMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="text-xs text-destructive leading-relaxed whitespace-pre-line">
            {errorMessage}
          </p>
        </div>
      )}

    </div>
  );
}
