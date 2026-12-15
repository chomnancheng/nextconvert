import { useRef, useState, useCallback, useEffect } from "react";
import { UploadCloud, FolderOpen, Images } from "lucide-react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { cn } from "@/lib/utils";

interface DropZoneProps {
  onPaths: (paths: string[]) => void;
  hasFiles: boolean;
  disabled?: boolean;
}

export default function DropZone({ onPaths, hasFiles, disabled = false }: DropZoneProps) {
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const zoneRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ onPaths, disabled });
  latest.current = { onPaths, disabled };

  // Tauri intercepts OS file drops (DOM drop events carry no file paths), so listen to the
  // webview's drag-drop events and hit-test the cursor against this zone. Dropped folders are
  // expanded to the images inside them by the backend.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    const isOverZone = (pos: { x: number; y: number }) => {
      const el = zoneRef.current;
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const x = pos.x / window.devicePixelRatio;
      const y = pos.y / window.devicePixelRatio;
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    void getCurrentWebview()
      .onDragDropEvent((event) => {
        const p = event.payload;
        if (latest.current.disabled || p.type === "leave") {
          setIsDraggingOver(false);
          return;
        }
        const over = isOverZone(p.position);
        if (p.type === "drop") {
          setIsDraggingOver(false);
          if (!over || p.paths.length === 0) return;
          void window.nativeAPI.expandImagePaths(p.paths).then((paths) => {
            if (paths.length > 0) latest.current.onPaths(paths);
          });
          return;
        }
        setIsDraggingOver(over);
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const handleBrowseFiles = useCallback(async () => {
    if (disabled) return;
    const paths = await window.nativeAPI.openFiles();
    if (paths.length > 0) onPaths(paths);
  }, [disabled, onPaths]);

  const handleBrowseFolder = useCallback(async () => {
    if (disabled) return;
    const paths = await window.nativeAPI.openFolder();
    if (paths.length > 0) onPaths(paths);
  }, [disabled, onPaths]);

  return (
    <div
      ref={zoneRef}
      className={cn(
        "relative flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed",
        "transition-all duration-150 select-none px-8",
        hasFiles ? "min-h-[120px] py-5" : "min-h-[220px] py-8",
        disabled
          ? "border-border bg-card/50 opacity-50 pointer-events-none"
          : isDraggingOver
            ? "border-primary bg-primary/[0.06] ring-4 ring-primary/10"
            : "border-foreground/20 bg-card/60 hover:border-primary/40 hover:bg-card",
      )}
    >
      {isDraggingOver ? (
        <div className="pointer-events-none flex flex-col items-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-[13px] font-medium text-primary">Drop to add images</p>
        </div>
      ) : (
        <>
          {!hasFiles && (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UploadCloud className="h-6 w-6" />
            </div>
          )}
          <div className="text-center">
            <p className="text-[13px] font-medium text-foreground">
              {hasFiles ? "Drop more images or a folder" : "Drag & drop images or a folder"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">JPG, PNG or WEBP · each image becomes one video</p>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <button type="button" onClick={handleBrowseFiles} className="btn-secondary">
              <Images className="h-3.5 w-3.5" />
              Browse files
            </button>
            <button type="button" onClick={handleBrowseFolder} className="btn-secondary">
              <FolderOpen className="h-3.5 w-3.5" />
              Browse folder
            </button>
          </div>
        </>
      )}
    </div>
  );
}
