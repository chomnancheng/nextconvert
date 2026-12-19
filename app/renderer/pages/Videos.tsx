import { useEffect, useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { AlertCircle, CheckCircle2, FolderOpen, Loader2, Play, Square, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fileManagerName } from "@/renderer/lib/platform";
import DropZone from "@/renderer/components/DropZone";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/renderer/components/ui/select";
import VideoSettingsFields from "@/renderer/components/VideoSettingsFields";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import { useVideoConvert, type VideoItem } from "@/renderer/hooks/useVideoConvert";
import { renderCaptionPng } from "@/renderer/lib/captionPng";
import { DEFAULT_VIDEO_SETTINGS, qrLinkMissing } from "@/renderer/lib/videoSettings";

const STORAGE_KEY = "video-convert-options";

interface Stored {
  profileId: string;
  outputDir: string;
  settings: VideoProfileSettings;
}

function loadStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Stored>;
      return {
        profileId: p.profileId ?? "none",
        outputDir: p.outputDir ?? "",
        settings: { ...DEFAULT_VIDEO_SETTINGS, ...p.settings },
      };
    }
  } catch { /* ignore */ }
  return { profileId: "none", outputDir: "", settings: DEFAULT_VIDEO_SETTINGS };
}

function formatBytes(n?: number): string {
  if (n == null) return "—";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Videos tab: re-encode videos to MP4 (H.264/AAC) with a quality slider and optional resolution cap. */
export default function Videos() {
  const { items, running, addPaths, remove, clear, start, stop } = useVideoConvert();
  const { templates } = useTemplates();
  const [stored, setStored] = useState<Stored>(loadStored);
  const { profileId, outputDir, settings } = stored;
  const [preparing, setPreparing] = useState(false);
  const [encoder, setEncoder] = useState("auto");
  const [concurrency, setConcurrency] = useState(2);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); }, [stored]);
  useEffect(() => {
    void window.nativeAPI.getSavedSettings().then((s) => {
      if (s?.encoder) setEncoder(s.encoder);
      if (s?.concurrentJobs) setConcurrency(s.concurrentJobs);
    }).catch(() => {});
  }, []);

  const activeProfile = templates.find((t) => t.id === profileId);
  const busy = running || preparing;

  /** Selecting an account auto-fills output folder + all video settings (still editable afterwards). */
  const selectProfile = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) {
      setStored((s) => ({ ...s, profileId: "none" }));
      return;
    }
    setStored({ profileId: id, outputDir: t.outputDir ?? "", settings: { ...DEFAULT_VIDEO_SETTINGS, ...t.video } });
  };
  const setSettings = (next: VideoProfileSettings) => setStored((s) => ({ ...s, settings: next }));
  const setOutputDir = (dir: string) => setStored((s) => ({ ...s, outputDir: dir }));
  const pickFolder = async () => {
    const dir = await window.nativeAPI.pickFolder(outputDir || undefined);
    if (dir) setOutputDir(dir);
  };

  const convert = async () => {
    setPreparing(true);
    try {
      let captionImage: string | undefined;
      const caption = settings.caption.trim();
      if (settings.qrEnabled && caption) {
        const png = await renderCaptionPng(caption);
        captionImage = await window.nativeAPI.saveParagraphTempImage(png, `video-caption-${Date.now()}.png`);
      }
      await start(
        {
          quality: settings.quality,
          maxHeight: settings.maxHeight,
          mute: settings.mute,
          outputDir,
          qrLink: settings.qrEnabled ? settings.qrLink.trim() : undefined,
          qrSeconds: settings.qrSeconds,
          captionImage,
        },
        encoder,
        concurrency,
      );
    } finally {
      setPreparing(false);
    }
  };

  const columns = useMemo<ColumnDef<VideoItem>[]>(
    () => [
      {
        id: "name",
        header: "Video",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium" title={row.original.path}>{row.original.name}</p>
            {row.original.status === "error" && (
              <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-[11px] text-destructive">{row.original.error}</p>
            )}
          </div>
        ),
      },
      { id: "size", header: "Size", cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{formatBytes(row.original.inputSize)}</span> },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const it = row.original;
          if (it.status === "running") {
            return (
              <div className="flex min-w-[120px] items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.08]">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${it.percent}%` }} />
                </div>
                <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">{Math.round(it.percent)}%</span>
              </div>
            );
          }
          if (it.status === "done") return <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Done</span>;
          if (it.status === "error") return <span className="inline-flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3.5 w-3.5" aria-hidden /> Failed</span>;
          if (it.status === "canceled") return <span className="text-xs text-muted-foreground">Canceled</span>;
          return <span className="text-xs text-muted-foreground">Queued</span>;
        },
      },
      {
        id: "output",
        header: "Output",
        cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{row.original.status === "done" ? formatBytes(row.original.outputSize) : "—"}</span>,
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const it = row.original;
          return (
            <div className="flex items-center justify-end gap-0.5">
              {it.status === "done" && it.outputPath && (
                <button
                  type="button"
                  title={`Show in ${fileManagerName}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => void window.nativeAPI.showItem(it.outputPath!)}
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Show {it.name} in {fileManagerName}</span>
                </button>
              )}
              <button
                type="button"
                title="Remove"
                disabled={it.status === "running"}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                onClick={() => remove(it.id)}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">Remove {it.name}</span>
              </button>
            </div>
          );
        },
      },
    ],
    [remove],
  );

  const table = useReactTable({ data: items, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.id });

  const pending = items.filter((i) => i.status === "queued" || i.status === "error" || i.status === "canceled").length;
  const done = items.filter((i) => i.status === "done").length;
  const overall = items.length ? Math.round(items.reduce((a, i) => a + (i.status === "done" ? 100 : i.status === "running" ? i.percent : 0), 0) / items.length) : 0;
  const lastOutput = [...items].reverse().find((i) => i.status === "done")?.outputPath;

  return (
    <ScrollArea className="h-full flex-1">
      <div className="flex w-full flex-col gap-5 px-8 pb-16 pt-8">
        <header>
          <h1 className="text-[20px] font-semibold tracking-tight">Video Converter</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Convert videos to MP4 (H.264 + AAC). Each video becomes one new file; originals are never changed.
          </p>
        </header>

        <DropZone kind="videos" onPaths={addPaths} hasFiles={items.length > 0} disabled={busy} />

        <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="v-profile">Account</Label>
              <Select value={activeProfile ? profileId : "none"} onValueChange={selectProfile} disabled={busy}>
                <SelectTrigger id="v-profile" className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">No account (manual settings)</SelectItem>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">{t.profileName || t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {activeProfile ? "Output folder and video settings were filled from this account. You can still adjust them." : "Pick an account to auto-fill the output folder, quality, QR end card and caption."}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="v-out">Output folder</Label>
              <div className="flex gap-1.5">
                <Input id="v-out" value={outputDir} onChange={(e) => setOutputDir(e.target.value)} placeholder="“converted” next to each video" className="font-mono text-[11px]" disabled={busy} />
                <button type="button" disabled={busy} onClick={() => void pickFolder()} aria-label="Choose output folder" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background hover:bg-muted disabled:opacity-50">
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          <VideoSettingsFields value={settings} onChange={setSettings} disabled={busy} />
        </section>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th key={h.id} className="px-4 py-2.5 font-medium">{flexRender(h.column.columnDef.header, h.getContext())}</th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length === 0 ? (
                <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">No videos yet. Drop some above to get started.</td></tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="border-b border-border last:border-0">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5 align-middle">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            {running ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">{done}/{items.length} done</span>
                  <span className="tabular-nums text-muted-foreground">{overall}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${overall}%` }} />
                </div>
              </div>
            ) : (
              <p className="truncate text-[13px] text-muted-foreground">
                {items.length === 0
                  ? "Add videos to get started."
                  : pending === 0
                    ? `Done — ${done} video${done === 1 ? "" : "s"} converted.`
                    : `${pending} video${pending === 1 ? "" : "s"} ready to convert.`}
              </p>
            )}
          </div>
          {!running && lastOutput && (
            <button type="button" className="btn-ghost" onClick={() => void window.nativeAPI.showItem(lastOutput)}>
              <FolderOpen className="h-3.5 w-3.5" /> Show in {fileManagerName}
            </button>
          )}
          {!running && items.length > 0 && (
            <button type="button" className="btn-ghost" onClick={clear}>
              <Trash2 className="h-3.5 w-3.5" /> Clear all
            </button>
          )}
          {running ? (
            <button type="button" onClick={stop} className={cn("btn border border-destructive/40 text-destructive hover:bg-destructive/10")}>
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
          ) : null}
          <button
            type="button"
            className="btn-primary h-9 px-4"
            disabled={busy || pending === 0 || qrLinkMissing(settings)}
            onClick={() => void convert()}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {busy ? "Converting…" : pending > 1 ? `Convert ${pending}` : "Convert"}
          </button>
        </div>
      </div>
    </ScrollArea>
  );
}
