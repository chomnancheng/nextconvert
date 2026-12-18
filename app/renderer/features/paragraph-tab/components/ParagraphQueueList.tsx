import { useState } from "react";
import { X, Trash2, CheckCircle2, AlertCircle, Loader2, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ParagraphQueueItem } from "../types";
import type { FileProgress } from "@/renderer/hooks/useConvert";

interface ParagraphQueueListProps {
  items: ParagraphQueueItem[];
  fileProgress: Record<string, FileProgress>;
  outputSizes?: Record<string, number>;
  onRemove: (id: string) => void;
  onClear: () => void;
  /** When set, clicking a row's text opens an inline editor. */
  onEdit?: (id: string, text: string) => void;
  disabled?: boolean;
}

function stripHtml(html: string): string {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el.textContent ?? html;
}

function countWords(text: string): number {
  return stripHtml(text).trim().split(/\s+/).filter(Boolean).length;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ParagraphQueueList({
  items,
  fileProgress,
  outputSizes = {},
  onRemove,
  onClear,
  onEdit,
  disabled = false,
}: ParagraphQueueListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  if (items.length === 0) return null;

  const startEdit = (item: ParagraphQueueItem) => {
    setEditingId(item.id);
    setDraft(item.text);
  };
  const commitEdit = () => {
    if (editingId && onEdit && draft.trim()) onEdit(editingId, draft.trim());
    setEditingId(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-foreground">
          {items.length} post{items.length !== 1 ? "s" : ""} queued
        </p>
        <button
          type="button"
          onClick={onClear}
          disabled={disabled}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            disabled
              ? "text-muted-foreground/40 cursor-not-allowed"
              : "text-muted-foreground hover:text-destructive hover:bg-destructive/10",
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear all
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="w-8 px-3 py-2 text-left text-xs font-medium text-muted-foreground">#</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">Text preview</th>
              <th className="w-14 px-3 py-2 text-right text-xs font-medium text-muted-foreground">Words</th>
              <th className="w-20 px-3 py-2 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="w-28 px-3 py-2 text-left text-xs font-medium text-muted-foreground">Progress</th>
              <th className="w-20 px-3 py-2 text-right text-xs font-medium text-muted-foreground">Size</th>
              <th className="w-16 px-2 py-2 text-center text-xs font-medium text-muted-foreground">Open</th>
              <th className="w-8 px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => {
              const fp = fileProgress[item.id];
              const status = fp?.status ?? "pending";
              const pct = fp?.progress ?? 0;
              const outSize = outputSizes[item.id];
              const outPath = fp?.outputPath;
              const words = countWords(item.text);

              return (
                <tr
                  key={item.id}
                  className={cn(
                    "transition-colors",
                    status === "running" && "bg-primary/5",
                    status === "done" && "bg-green-50/50 dark:bg-green-950/20",
                    status === "error" && "bg-destructive/5",
                  )}
                >
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.lineNumber}</td>
                  <td className="px-3 py-2.5 min-w-0">
                    {editingId === item.id ? (
                      <textarea
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={commitEdit}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commitEdit();
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        rows={4}
                        className="w-full min-w-[260px] resize-y rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    ) : onEdit && !disabled && status === "pending" ? (
                      <button
                        type="button"
                        title="Click to edit"
                        onClick={() => startEdit(item)}
                        className="block max-w-[260px] truncate text-left text-xs text-foreground hover:underline hover:decoration-dotted"
                      >
                        {stripHtml(item.text)}
                      </button>
                    ) : (
                      <p className="truncate max-w-[260px] text-xs text-foreground">
                        {stripHtml(item.text)}
                      </p>
                    )}
                    {fp?.error && status === "error" && (
                      <p className="mt-0.5 truncate max-w-[260px] text-[10px] text-destructive">
                        {fp.error}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <span className="text-[10px] tabular-nums text-muted-foreground">{words}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <QueueStatusBadge status={status} />
                  </td>
                  <td className="px-3 py-2.5">
                    <QueueProgressBar status={status} progress={pct} />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {status === "done" && outSize != null ? (
                      <span className="text-[10px] tabular-nums text-green-600 dark:text-green-400">
                        {formatBytes(outSize)}
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground/40">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-center">
                    {status === "done" && outPath ? (
                      <button
                        type="button"
                        title="Show in Finder / Explorer"
                        onClick={() => void window.nativeAPI.showItem(outPath)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="text-[10px] text-muted-foreground/40">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5">
                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        aria-label={`Remove post #${item.lineNumber}`}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QueueStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "running":
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
          <Loader2 className="h-2.5 w-2.5 animate-spin" />
          Converting
        </span>
      );
    case "done":
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-600 dark:text-green-400">
          <CheckCircle2 className="h-2.5 w-2.5" />
          Done
        </span>
      );
    case "error":
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-destructive">
          <AlertCircle className="h-2.5 w-2.5" />
          Error
        </span>
      );
    default:
      return <span className="text-[10px] text-muted-foreground">Pending</span>;
  }
}

function QueueProgressBar({ status, progress }: { status: string; progress: number }) {
  const color =
    status === "done" ? "bg-green-500" : status === "error" ? "bg-destructive" : "bg-primary";
  const width = status === "done" ? 100 : status === "error" ? 0 : progress;

  return (
    <div className="flex flex-col gap-0.5">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all duration-200", color)}
          style={{ width: `${width}%` }}
        />
      </div>
      {status === "running" && (
        <span className="text-[10px] tabular-nums text-muted-foreground">{progress}%</span>
      )}
    </div>
  );
}
