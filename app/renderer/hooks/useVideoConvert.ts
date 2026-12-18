import { useCallback, useEffect, useRef, useState } from "react";

export type VideoStatus = "queued" | "running" | "done" | "error" | "canceled";

export interface VideoItem {
  id: string;
  path: string;
  name: string;
  inputSize?: number;
  status: VideoStatus;
  percent: number;
  outputPath?: string;
  outputSize?: number;
  error?: string;
}

export interface VideoOptions {
  quality: number;
  /** 0 = keep source size. */
  maxHeight: number;
  mute: boolean;
  /** Empty = `<input folder>/converted`. */
  outputDir: string;
  /** QR end card (appended after the video). */
  qrLink?: string;
  qrSeconds?: number;
  /** Path to a caption PNG overlaid at the bottom of the video (not on the end card). */
  captionImage?: string;
}

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const makeId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Queue + worker pool for the Videos tab (one MP4 per input video). */
export function useVideoConvert() {
  const [items, setItems] = useState<VideoItem[]>([]);
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  const itemsRef = useRef<VideoItem[]>([]);
  itemsRef.current = items;

  const patch = useCallback((id: string, p: Partial<VideoItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...p } : it)));
  }, []);

  useEffect(
    () =>
      window.nativeAPI.onConvertProgress((jobId, percent) => {
        setItems((prev) =>
          prev.map((it) => (it.id === jobId && it.status === "running" ? { ...it, percent } : it)),
        );
      }),
    [],
  );

  const addPaths = useCallback((paths: string[]) => {
    const known = new Set(itemsRef.current.map((i) => i.path));
    const fresh = [...new Set(paths)].filter((p) => !known.has(p));
    if (fresh.length === 0) return;
    const added: VideoItem[] = fresh.map((path) => ({
      id: makeId(),
      path,
      name: baseName(path),
      status: "queued",
      percent: 0,
    }));
    setItems((prev) => [...prev, ...added]);
    void window.nativeAPI
      .getFileSizes(fresh)
      .then((sizes) =>
        setItems((prev) => prev.map((it) => (sizes[it.path] != null && it.inputSize == null ? { ...it, inputSize: sizes[it.path] } : it))),
      )
      .catch(() => {});
  }, []);

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id || i.status === "running"));
  }, []);

  const clear = useCallback(() => {
    if (running) return;
    setItems([]);
  }, [running]);

  const start = useCallback(
    async (opts: VideoOptions, encoder: string, concurrency: number) => {
      const todo = itemsRef.current.filter((i) => i.status === "queued" || i.status === "error" || i.status === "canceled");
      if (todo.length === 0 || running) return;
      stopRef.current = false;
      setRunning(true);
      setItems((prev) =>
        prev.map((it) => (todo.some((t) => t.id === it.id) ? { ...it, status: "queued", percent: 0, error: undefined } : it)),
      );

      const queue = [...todo];
      const worker = async () => {
        for (;;) {
          const next = queue.shift();
          if (!next || stopRef.current) return;
          patch(next.id, { status: "running", percent: 0 });
          try {
            const res = await window.nativeAPI.convertVideo(next.id, {
              input: next.path,
              outputDir: opts.outputDir || undefined,
              quality: opts.quality,
              maxHeight: opts.maxHeight,
              mute: opts.mute,
              qrLink: opts.qrLink || undefined,
              qrSeconds: opts.qrSeconds,
              captionImage: opts.captionImage || undefined,
              encoder,
            });
            if (res.ok) {
              patch(next.id, { status: "done", percent: 100, outputPath: res.outputPath, outputSize: res.outputSizeBytes });
            } else {
              const canceled = /cancel/i.test(res.error ?? "");
              patch(next.id, { status: canceled ? "canceled" : "error", error: res.error });
            }
          } catch (e) {
            patch(next.id, { status: "error", error: e instanceof Error ? e.message : String(e) });
          }
        }
      };
      const n = Math.max(1, Math.min(concurrency, todo.length));
      await Promise.all(Array.from({ length: n }, worker));
      setRunning(false);
    },
    [patch, running],
  );

  const stop = useCallback(() => {
    stopRef.current = true;
    for (const it of itemsRef.current) {
      if (it.status === "running") void window.nativeAPI.cancelConvert(it.id);
    }
  }, []);

  return { items, running, addPaths, remove, clear, start, stop };
}
