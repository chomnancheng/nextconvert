import { useLayoutEffect, useRef, useState } from "react";
import { fillTemplate, finalizeTemplateRoot, type TemplateValues } from "../utils/renderHtmlTemplate";

interface LayoutPreviewProps {
  html: string;
  vars?: Record<string, string>;
  values: TemplateValues;
  dims: { width: number; height: number };
  /** Simulates the export with video background on (layout background is dropped). */
  overVideo: boolean;
}

/** Stand-in for B-roll behind a transparent layout. */
const VIDEO_STANDIN =
  "linear-gradient(160deg, rgba(255,255,255,0.15), rgba(0,0,0,0.25)), " +
  "radial-gradient(80% 60% at 30% 30%, #7FA7B8 0%, transparent 70%), " +
  "radial-gradient(70% 60% at 80% 80%, #A98E6F 0%, transparent 70%), #4A5A63";

/**
 * Renders the layout at its real export size (same steps as the PNG export) and scales it to fit.
 */
export default function LayoutPreview({ html, vars, values, dims, overVideo }: LayoutPreviewProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);

  // Fit the frame inside the available box.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const fit = () => {
      const { width, height } = box.getBoundingClientRect();
      if (width && height) setScale(Math.min(width / dims.width, height / dims.height));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [dims.width, dims.height]);

  // Re-render on every change.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.innerHTML = fillTemplate(html, values);
    const root = stage.firstElementChild as HTMLElement | null;
    if (!root) return;
    finalizeTemplateRoot(root, { dims, transparent: overVideo, values, vars });
    // Autofit again once the profile picture has its final size.
    root.querySelectorAll("img").forEach((img) => {
      if (!img.complete) img.addEventListener("load", () => finalizeTemplateRoot(root, { dims, transparent: overVideo, values, vars }), { once: true });
    });
  }, [html, vars, values, dims, overVideo]);

  return (
    <div ref={boxRef} className="flex h-full w-full items-center justify-center">
      <div
        className="relative overflow-hidden rounded-[14px] shadow-lg ring-1 ring-black/10"
        style={{
          width: dims.width * scale,
          height: dims.height * scale,
          background: overVideo ? VIDEO_STANDIN : "#000",
        }}
      >
        <div
          ref={stageRef}
          aria-label="Layout preview"
          style={{
            width: dims.width,
            height: dims.height,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}
