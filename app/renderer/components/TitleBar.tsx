import { useEffect, useState, type ReactNode } from "react";
import { DownloadCloud, Film, Loader2, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { isMac } from "@/renderer/lib/platform";

/**
 * Window title bar.
 *
 * - macOS: the native title bar is kept (Overlay style), so the traffic lights sit on top of
 *   this bar's left inset and double-click-to-zoom / drag are native.
 * - Windows/Linux: the window is frameless; this bar draws Windows 11–style caption buttons.
 *
 * Drag: only elements carrying `data-tauri-drag-region` start a drag, so decorative children
 * are `pointer-events-none` and interactive ones sit outside the drag layer.
 */
export interface TitleBarProps {
  /** Centre content (navigation). */
  center?: ReactNode;
  /** Right-side extras (account button etc.). */
  right?: ReactNode;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  version?: string;
  update?: { available: boolean; busy: boolean; message: string; onClick: () => void };
}

export default function TitleBar({ center, right, theme, onToggleTheme, version, update }: TitleBarProps) {
  return (
    <header
      data-tauri-drag-region
      className={cn(
        "relative flex h-12 shrink-0 items-center gap-3 border-b border-border bg-chrome",
        isMac ? "pl-[84px] pr-3" : "pl-3",
      )}
    >
      {/* Brand */}
      <div className="pointer-events-none flex min-w-0 items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#7472f5] to-[#4644d4] text-white shadow-sm">
          <Film className="h-3.5 w-3.5" strokeWidth={2.25} />
        </div>
        <span className="text-[13px] font-semibold tracking-tight">NextConvert</span>
      </div>

      {center && <div className="flex min-w-0 items-center">{center}</div>}

      {/* Flexible drag area */}
      <div data-tauri-drag-region className="h-full flex-1" />

      <div className="flex shrink-0 items-center gap-1">
        {update?.available ? (
          <button
            type="button"
            onClick={update.onClick}
            disabled={update.busy}
            title={update.message || "Download update"}
            className="btn h-7 rounded-full bg-primary/10 px-3 text-xs text-primary hover:bg-primary/15"
          >
            {update.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <DownloadCloud className="h-3.5 w-3.5" />}
            {update.busy ? "Downloading…" : update.message || "Update available"}
          </button>
        ) : (
          (update?.message || version) && (
            <span
              className="pointer-events-none hidden px-2 text-[11px] tabular-nums text-muted-foreground md:inline"
              title={update?.message || undefined}
            >
              {update?.message || `v${version}`}
            </span>
          )
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to light appearance" : "Switch to dark appearance"}
          className="btn-ghost btn-icon h-7 w-7"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span className="sr-only">Toggle appearance</span>
        </button>

        {right}
      </div>

      {!isMac && <CaptionButtons />}
    </header>
  );
}

/** Windows 11–style minimize / maximize / close, flush with the top-right edge. */
function CaptionButtons() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const sync = () => {
      window.nativeAPI.isWindowMaximized().then(setMaximized).catch(() => setMaximized(false));
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const base =
    "inline-flex h-12 w-[46px] items-center justify-center text-foreground/80 transition-colors duration-100";

  return (
    <div className="ml-2 flex h-full self-start">
      <button
        type="button"
        title="Minimize"
        className={cn(base, "hover:bg-foreground/[0.06]")}
        onClick={() => void window.nativeAPI.minimizeWindow()}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M0 5h10" stroke="currentColor" strokeWidth="1" />
        </svg>
      </button>
      <button
        type="button"
        title={maximized ? "Restore down" : "Maximize"}
        className={cn(base, "hover:bg-foreground/[0.06]")}
        onClick={() => void window.nativeAPI.toggleMaximizeWindow().then(setMaximized)}
      >
        {maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden fill="none" stroke="currentColor">
            <rect x="0.5" y="2.5" width="7" height="7" rx="1" />
            <path d="M2.5 2.5V1.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden fill="none" stroke="currentColor">
            <rect x="0.5" y="0.5" width="9" height="9" rx="1" />
          </svg>
        )}
      </button>
      <button
        type="button"
        title="Close"
        className={cn(base, "hover:bg-[#c42b1c] hover:text-white")}
        onClick={() => void window.nativeAPI.closeWindow()}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" stroke="currentColor" strokeWidth="1" />
        </svg>
      </button>
    </div>
  );
}
