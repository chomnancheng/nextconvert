import { useState, useEffect, useMemo, useRef, useCallback, type FormEvent } from "react";
import { X, Trash2, RotateCcw, Palette, Code2, Hash, Video, Info } from "lucide-react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { html as htmlLang } from "@codemirror/lang-html";
import { cn } from "@/lib/utils";
import { Slider } from "@/renderer/components/ui/slider";
import type { LayoutTemplate, CountRanges, Template } from "../types";
import { DEFAULT_COUNT_RANGES } from "../types";
import { FACEBOOK_POSTS_HTML } from "../hooks/useLayoutTemplates";
import { BUILTIN_LAYOUTS } from "../layouts/builtinLayouts";
import { loadProfileImage, makeTemplateValues } from "../utils/renderHtmlTemplate";
import {
  parseTemplateVars,
  rangeFor,
  splitLength,
  FONT_CHOICES,
  type TemplateVar,
} from "../utils/templateVars";
import LayoutPreview from "./LayoutPreview";

const FIELDS: { token: string; hint: string }[] = [
  { token: "{{text}}",         hint: "Post body — rendered as HTML" },
  { token: "{{profileName}}",  hint: "Profile name" },
  { token: "{{handle}}",       hint: "Profile name as a handle, e.g. dailystories (add your own @ or r/)" },
  { token: "{{profileImage}}", hint: "Profile image (data URL injected automatically)" },
  { token: "{{readMoreText}}", hint: "Call-to-action label from the profile" },
  { token: "{{postDate}}",     hint: "Random each render: Today at… or Nh ago (N = 1–24)" },
  { token: "{{likeCount}}",    hint: "Random like count (e.g. 5.4K) — unique per post" },
  { token: "{{commentCount}}", hint: "Random comment count" },
  { token: "{{shareCount}}",   hint: "Random share count" },
];

const STARTERS: { id: string; label: string; html: string }[] = [
  { id: "facebook", label: "Facebook Post", html: FACEBOOK_POSTS_HTML },
  ...BUILTIN_LAYOUTS.map((b) => ({ id: b.id, label: b.name, html: b.html })),
  {
    id: "blank",
    label: "Blank",
    html: `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;padding:8cqw;background:var(--background, #111111);color:var(--text-color, #FFFFFF);font-family:var(--font, -apple-system,'Segoe UI',Roboto,sans-serif);">
  <div data-autofit style="min-height:0;overflow:hidden;font-size:var(--text-size, 6cqw);line-height:1.5;">{{text}}</div>
</div>`,
  },
];

const SAMPLES = {
  short:
    '<span style="font-weight:bold;">Small habits, big change.</span> Wake up ten minutes earlier tomorrow and spend them doing nothing but breathing. You will be surprised how different the whole day feels.',
  long:
    '<span style="color:#e60023;font-weight:bold;">MYSTERY:</span> Every morning at 6:14 my grandfather walked to the end of the driveway and stood there for exactly three minutes. Nobody ever asked why. After he passed, I found a notebook in his desk with one line written every single day for forty years: <span style="font-weight:bold;">"Still waiting. She said she would come back."</span> The last entry was dated the morning he died. Underneath it, in handwriting that was not his, someone had written: "I did." We never found out who.',
};

type EditorTab = "design" | "html" | "counts";

interface LayoutTemplateFormModalProps {
  open: boolean;
  template?: LayoutTemplate | null;
  defaultHtml: string;
  /** Profile shown in the live preview (picture, name, call-to-action). */
  previewProfile?: Template | null;
  /** Export size, from Settings → size preset. */
  dims?: { width: number; height: number };
  /** Start the preview over a video background (matches Settings → video background). */
  defaultOverVideo?: boolean;
  onSave: (data: Omit<LayoutTemplate, "id" | "createdAt">) => void;
  onDelete?: () => void;
  /** Modal: close. Inline: discard unsaved changes. */
  onClose: () => void;
  /** Render as a full-size panel inside a page (Layouts page) instead of a modal. */
  inline?: boolean;
  /** Extra buttons in the footer, before Cancel / Save (e.g. Duplicate). */
  footerExtra?: React.ReactNode;
}

const inputCls =
  "flex h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs " +
  "text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function toHex6(value: string): string | null {
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : null;
}

export default function LayoutTemplateFormModal({
  open,
  template,
  defaultHtml,
  previewProfile,
  dims = { width: 1080, height: 1920 },
  defaultOverVideo = false,
  onSave,
  onDelete,
  onClose,
  inline = false,
  footerExtra,
}: LayoutTemplateFormModalProps) {
  const [name, setName] = useState("");
  const [html, setHtml] = useState("");
  const [vars, setVars] = useState<Record<string, string>>({});
  const [ranges, setRanges] = useState<CountRanges>({ ...DEFAULT_COUNT_RANGES });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState<EditorTab>("design");
  const [sample, setSample] = useState<keyof typeof SAMPLES>("short");
  const [overVideo, setOverVideo] = useState(defaultOverVideo);
  const [profileImage, setProfileImage] = useState("");
  const editorRef = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setName(template?.name ?? "");
    setHtml(template?.html ?? defaultHtml);
    setVars({ ...(template?.vars ?? {}) });
    setRanges(template?.countRanges ? { ...template.countRanges } : { ...DEFAULT_COUNT_RANGES });
    setOverVideo(defaultOverVideo);
    setTab(parseTemplateVars(template?.html ?? defaultHtml).length > 0 ? "design" : "html");
  }, [open, template, defaultHtml, defaultOverVideo]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadProfileImage(previewProfile).then((src) => !cancelled && setProfileImage(src));
    return () => {
      cancelled = true;
    };
  }, [open, previewProfile]);

  const templateVars = useMemo(() => parseTemplateVars(html), [html]);
  const usesCounts = /\{\{(likeCount|commentCount|shareCount)\}\}/.test(html);
  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  const previewValues = useMemo(
    () =>
      makeTemplateValues(
        { countRanges: ranges },
        previewProfile ?? { profileName: "Your Profile", readMoreText: "Read more" },
        profileImage,
        SAMPLES[sample],
      ),
    [ranges, previewProfile, profileImage, sample],
  );

  const setVar = useCallback((name: string, value: string | null) => {
    setVars((cur) => {
      const next = { ...cur };
      if (value === null) delete next[name];
      else next[name] = value;
      return next;
    });
  }, []);

  const setRange = (key: keyof CountRanges, raw: string) => {
    const v = Math.max(0, parseInt(raw, 10) || 0);
    setRanges((r) => ({ ...r, [key]: v }));
  };

  const insertToken = (token: string) => {
    const view = editorRef.current;
    if (!view) {
      setHtml((h) => h + token);
      return;
    }
    view.dispatch(view.state.replaceSelection(token));
    view.focus();
  };

  const save = () => {
    if (!name.trim()) return;
    // Keep only overrides for variables the HTML still uses.
    const used = new Set(templateVars.map((v) => v.name));
    const keptVars = Object.fromEntries(Object.entries(vars).filter(([k]) => used.has(k)));
    onSave({ name: name.trim(), html, countRanges: ranges, vars: keptVars });
  };

  const dirty = useMemo(() => {
    const saved = {
      name: template?.name ?? "",
      html: template?.html ?? defaultHtml,
      vars: template?.vars ?? {},
      ranges: template?.countRanges ?? DEFAULT_COUNT_RANGES,
    };
    return JSON.stringify(saved) !== JSON.stringify({ name, html, vars, ranges });
  }, [template, defaultHtml, name, html, vars, ranges]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  if (!open) return null;

  const tabButton = (id: EditorTab, label: string, Icon: typeof Palette) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors",
        tab === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );

  const overriddenCount = templateVars.filter((v) => vars[v.name] !== undefined).length;

  const panel = (
      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            save();
          }
        }}
        className={cn(
          "flex flex-col overflow-hidden bg-background",
          inline
            ? "h-full w-full"
            : "relative z-10 h-[92vh] w-[min(1200px,96vw)] rounded-xl border border-border shadow-2xl",
        )}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3">
          <h2 className="shrink-0 text-sm font-semibold text-foreground">
            {template ? "Edit Layout" : "New Layout"}
          </h2>
          <input
            id="lt-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Layout name"
            aria-label="Layout name"
            required
            className={cn(inputCls, "max-w-xs")}
          />
          {!template && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Start from
              <select
                className={cn(inputCls, "w-40")}
                defaultValue=""
                onChange={(e) => {
                  const starter = STARTERS.find((s) => s.id === e.target.value);
                  if (!starter) return;
                  setHtml(starter.html);
                  setVars({});
                  setTab(parseTemplateVars(starter.html).length > 0 ? "design" : "html");
                }}
              >
                <option value="" disabled>
                  Choose…
                </option>
                {STARTERS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {dirty && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              Unsaved changes
            </span>
          )}
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              className="ml-auto flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Body: editor | preview */}
        <div className="flex min-h-0 flex-1">
          {/* Editor */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-3">
              <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5" role="tablist">
                {tabButton("design", "Design", Palette)}
                {tabButton("html", "HTML", Code2)}
                {usesCounts && tabButton("counts", "Counts", Hash)}
              </div>
              {tab === "design" && overriddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVars({})}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset all ({overriddenCount})
                </button>
              )}
            </div>

            {tab === "design" && (
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                {templateVars.length === 0 ? (
                  <div className="mt-2 flex gap-3 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-2">
                      <p>This layout has no design settings yet.</p>
                      <p>
                        In the HTML tab, write a value as{" "}
                        <code className="rounded bg-muted px-1 font-mono text-[11px]">var(--accent, #5B4BC4)</code> and it
                        shows up here as a control — colors get a color picker, sizes a slider.
                      </p>
                    </div>
                  </div>
                ) : (
                  <DesignControls templateVars={templateVars} vars={vars} onChange={setVar} />
                )}
              </div>
            )}

            {tab === "html" && (
              <div className="flex min-h-0 flex-1 flex-col gap-2 px-5 pb-5">
                <div className="flex flex-wrap gap-1.5">
                  {FIELDS.map(({ token, hint }) => (
                    <button
                      key={token}
                      type="button"
                      title={hint}
                      onClick={() => insertToken(token)}
                      className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground/80 transition-colors hover:border-primary/40 hover:bg-primary/10"
                    >
                      {token}
                    </button>
                  ))}
                </div>
                <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border">
                  <CodeMirror
                    value={html}
                    onChange={setHtml}
                    extensions={[htmlLang(), EditorView.lineWrapping]}
                    theme={isDark ? "dark" : "light"}
                    height="100%"
                    style={{ height: "100%", fontSize: 12 }}
                    onCreateEditor={(view) => {
                      editorRef.current = view;
                    }}
                    basicSetup={{ foldGutter: true, highlightActiveLine: true, autocompletion: true }}
                  />
                </div>
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  Click a token to insert it at the cursor · Sizes in <code className="font-mono">cqw</code> scale with
                  the frame · <code className="font-mono">var(--name, default)</code> → Design control ·{" "}
                  <code className="font-mono">data-if=&quot;readMoreText&quot;</code> hides an element when that value is
                  empty · <code className="font-mono">data-autofit</code> shrinks text to fit (then ends it with “…”) ·{" "}
                  <code className="font-mono">data-plain-text</code> makes colored emphasis use the layout color · ⌘S saves
                </p>
              </div>
            )}

            {tab === "counts" && (
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                <p className="mb-2 text-xs text-muted-foreground">Each post gets a random number in these ranges.</p>
                <div className="overflow-hidden rounded-md border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">Token</th>
                        <th className="w-32 px-3 py-1.5 text-left font-medium text-muted-foreground">From</th>
                        <th className="w-32 px-3 py-1.5 text-left font-medium text-muted-foreground">To</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {([
                        { label: "👍 Likes", minKey: "likeMin", maxKey: "likeMax" },
                        { label: "💬 Comments", minKey: "commentMin", maxKey: "commentMax" },
                        { label: "↗ Shares", minKey: "shareMin", maxKey: "shareMax" },
                      ] as const).map(({ label, minKey, maxKey }) => (
                        <tr key={minKey}>
                          <td className="px-3 py-1.5 text-muted-foreground">{label}</td>
                          <td className="px-3 py-1.5">
                            <input type="number" min={0} value={ranges[minKey]} onChange={(e) => setRange(minKey, e.target.value)} className={inputCls} />
                          </td>
                          <td className="px-3 py-1.5">
                            <input type="number" min={0} value={ranges[maxKey]} onChange={(e) => setRange(maxKey, e.target.value)} className={inputCls} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Preview */}
          <div className="flex w-[360px] shrink-0 flex-col gap-3 border-l border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5" role="group" aria-label="Sample text">
                {(["short", "long"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSample(k)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors",
                      sample === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {k} text
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={overVideo}
                onClick={() => setOverVideo((v) => !v)}
                title="Preview with video background (layout background is removed)"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  overVideo ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                <Video className="h-3.5 w-3.5" />
                Over video
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <LayoutPreview html={html} vars={vars} values={previewValues} dims={dims} overVideo={overVideo} />
            </div>
            <p className="text-center text-[10px] text-muted-foreground">
              {dims.width}×{dims.height} · {previewProfile ? `profile: ${previewProfile.profileName}` : "sample profile"}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border px-5 py-3">
          {onDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-destructive">Sure?</span>
                <button
                  type="button"
                  onClick={onDelete}
                  className="rounded-md bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            {footerExtra}
            <button
              type="button"
              onClick={onClose}
              disabled={inline && !dirty}
              className="rounded-md border border-border px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              {inline ? "Discard changes" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className={cn(
                "rounded-md px-4 py-2 text-xs font-semibold transition-colors",
                name.trim()
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "cursor-not-allowed bg-muted text-muted-foreground",
              )}
            >
              {template ? "Save Changes" : "Create"}
            </button>
          </div>
        </div>
      </form>
  );

  if (inline) return panel;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
      {panel}
    </div>
  );
}

// ── Design controls ─────────────────────────────────────────────────────────

function DesignControls({
  templateVars,
  vars,
  onChange,
}: {
  templateVars: TemplateVar[];
  vars: Record<string, string>;
  onChange: (name: string, value: string | null) => void;
}) {
  const groups: { title: string; items: TemplateVar[] }[] = [
    { title: "Colors", items: templateVars.filter((v) => v.kind === "color") },
    { title: "Sizes & spacing", items: templateVars.filter((v) => v.kind === "length" || v.kind === "number") },
    { title: "Typography", items: templateVars.filter((v) => v.kind === "font") },
    { title: "Other", items: templateVars.filter((v) => v.kind === "text") },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-5 pt-1">
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</h3>
          <div className={cn("grid gap-x-5 gap-y-3", g.title === "Colors" ? "grid-cols-2" : "grid-cols-1")}>
            {g.items.map((v) => (
              <VarControl
                key={v.name}
                v={v}
                value={vars[v.name] ?? v.defaultValue}
                overridden={vars[v.name] !== undefined}
                onChange={(val) => onChange(v.name, val)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function VarControl({
  v,
  value,
  overridden,
  onChange,
}: {
  v: TemplateVar;
  value: string;
  overridden: boolean;
  onChange: (value: string | null) => void;
}) {
  const reset = overridden ? (
    <button
      type="button"
      title={`Reset to ${v.defaultValue}`}
      onClick={() => onChange(null)}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <RotateCcw className="h-3 w-3" />
    </button>
  ) : (
    <span className="w-6 shrink-0" />
  );

  const label = (
    <span className={cn("text-xs", overridden ? "font-medium text-foreground" : "text-foreground/70")}>{v.label}</span>
  );

  if (v.kind === "color") {
    const hex = toHex6(value);
    return (
      <div className="flex flex-col gap-1">
        {label}
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={hex ?? "#000000"}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={v.label}
            className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-border bg-background p-0.5"
          />
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            className={cn(inputCls, "font-mono")}
          />
          {reset}
        </div>
      </div>
    );
  }

  if (v.kind === "length" || v.kind === "number") {
    const parsed = splitLength(value) ?? splitLength(v.defaultValue);
    const unit = splitLength(v.defaultValue)?.unit ?? "";
    const { min, max, step } = rangeFor(v.defaultValue);
    const num = parsed?.num ?? 0;
    const decimals = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
    return (
      <div className="flex items-center gap-3">
        <div className="w-40 shrink-0">{label}</div>
        <Slider
          min={min}
          max={max}
          step={step}
          value={[Math.min(max, Math.max(min, num))]}
          onValueChange={([n]) => onChange(`${Number(n.toFixed(decimals))}${unit}`)}
          className="flex-1"
        />
        <div className="flex w-28 shrink-0 items-center gap-1">
          <input
            type="number"
            step={step}
            value={num}
            onChange={(e) => e.target.value !== "" && onChange(`${e.target.value}${unit}`)}
            aria-label={v.label}
            className={cn(inputCls, "tabular-nums")}
          />
          <span className="w-8 text-[11px] text-muted-foreground">{unit}</span>
        </div>
        {reset}
      </div>
    );
  }

  if (v.kind === "font") {
    const known = FONT_CHOICES.some((f) => f.value === value);
    return (
      <div className="flex items-center gap-3">
        <div className="w-40 shrink-0">{label}</div>
        <select
          value={known ? value : "__custom"}
          onChange={(e) => e.target.value !== "__custom" && onChange(e.target.value)}
          className={cn(inputCls, "flex-1")}
          style={{ fontFamily: value }}
        >
          {FONT_CHOICES.map((f) => (
            <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
              {f.label}
            </option>
          ))}
          {!known && <option value="__custom">Custom: {value}</option>}
        </select>
        {reset}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div className="w-40 shrink-0">{label}</div>
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} className={cn(inputCls, "flex-1 font-mono")} />
      {reset}
    </div>
  );
}
