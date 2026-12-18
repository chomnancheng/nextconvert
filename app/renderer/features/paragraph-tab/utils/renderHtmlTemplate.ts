import { toPng } from "html-to-image";
import type { Template, LayoutTemplate, CountRanges } from "../types";
import { DEFAULT_COUNT_RANGES } from "../types";
import { applyTemplateVars, parseTemplateVars } from "./templateVars";

// 1×1 transparent PNG — used when no profile image is set so <img src=""> never fires
const TRANSPARENT_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIABQAABjE+ibYAAAAASUVORK5CYII=";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function todayDateStr(): string {
  const now = new Date();
  const h = now.getHours() % 12 || 12;
  const m = now.getMinutes().toString().padStart(2, "0");
  return `Today at ${h}:${m} ${now.getHours() >= 12 ? "PM" : "AM"}`;
}

function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10000) return `${(n / 1000).toFixed(1)}K`;
  return `${Math.round(n / 1000)}K`;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (Math.max(min, max) - Math.min(min, max) + 1)) + Math.min(min, max);
}

/** Facebook-style timestamp: clock "today" or relative "Nh ago" (N random 1–24), picked per render. */
function randomPostDateStr(): string {
  if (Math.random() < 0.45) return todayDateStr();
  const hours = randInt(1, 24);
  return `${hours}h ago`;
}

function randomCounts(ranges: CountRanges) {
  return {
    likeCount:    formatCount(randInt(ranges.likeMin,    ranges.likeMax)),
    commentCount: formatCount(randInt(ranges.commentMin, ranges.commentMax)),
    shareCount:   formatCount(randInt(ranges.shareMin,   ranges.shareMax)),
  };
}

/** Values substituted for `{{token}}`s. `profileImage` is "" when the profile has no picture. */
export interface TemplateValues {
  text: string;
  profileName: string;
  /** Profile name as a handle, e.g. "Daily Stories" → "dailystories" (no "@"). */
  handle: string;
  profileImage: string;
  postDate: string;
  readMoreText: string;
  likeCount: string;
  commentCount: string;
  shareCount: string;
}

/** Loads the profile picture as a data URL ("" when unset or unreadable). */
export async function loadProfileImage(profile: Pick<Template, "profileImage"> | null | undefined): Promise<string> {
  if (!profile?.profileImage) return "";
  try {
    return await window.nativeAPI.imageToDataUrl(profile.profileImage);
  } catch {
    return "";
  }
}

function handleFrom(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "");
  return slug || "yourpage";
}

/** Inline styles in post text that would override the layout's typography. */
const LAYOUT_OWNED_STYLES = [
  "font", "font-family", "font-size", "line-height", "letter-spacing", "word-spacing",
  "text-transform", "text-shadow", "background", "background-color", "background-image",
  "padding", "margin", "position", "display", "width", "height",
];

/**
 * Post text keeps its emphasis (bold, italic, underline, color) but not its own font, size,
 * spacing or boxes, so every layout's typography applies. Headings become bold inline text.
 */
export function sanitizePostHtml(html: string): string {
  const t = document.createElement("template");
  t.innerHTML = html;
  t.content.querySelectorAll("script, style, link, meta, iframe, img, video, audio, object").forEach((el) => el.remove());
  t.content.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6").forEach((h) => {
    const b = document.createElement("b");
    b.append(...Array.from(h.childNodes));
    h.replaceWith(b);
  });
  t.content.querySelectorAll<HTMLElement>("*").forEach((el) => {
    for (const prop of LAYOUT_OWNED_STYLES) el.style?.removeProperty(prop);
    if (el.getAttribute("style")?.trim() === "") el.removeAttribute("style");
    for (const attr of ["class", "face", "size", "width", "height", "bgcolor"]) el.removeAttribute(attr);
    for (const attr of Array.from(el.attributes)) if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
  });
  return t.innerHTML;
}

/** Random date / counts for one render. */
export function makeTemplateValues(
  layoutTemplate: Pick<LayoutTemplate, "countRanges">,
  profile: Pick<Template, "profileName" | "readMoreText"> | null | undefined,
  profileImage: string,
  postText: string,
): TemplateValues {
  return {
    text: sanitizePostHtml(postText),
    profileName: profile?.profileName ?? "",
    handle: handleFrom(profile?.profileName ?? ""),
    profileImage,
    postDate: randomPostDateStr(),
    readMoreText: profile?.readMoreText ?? "",
    ...randomCounts(layoutTemplate.countRanges ?? DEFAULT_COUNT_RANGES),
  };
}

/** Substitutes tokens. `{{text}}` is raw HTML — not escaped. */
export function fillTemplate(html: string, v: TemplateValues): string {
  return html
    .replace(/\{\{text\}\}/g, v.text)
    .replace(/\{\{profileName\}\}/g, escapeHtml(v.profileName))
    .replace(/\{\{handle\}\}/g, escapeHtml(v.handle))
    .replace(/\{\{profileImage\}\}/g, v.profileImage || TRANSPARENT_PIXEL)
    .replace(/\{\{postDate\}\}/g, escapeHtml(v.postDate))
    .replace(/\{\{readMoreText\}\}/g, escapeHtml(v.readMoreText))
    .replace(/\{\{likeCount\}\}/g, v.likeCount)
    .replace(/\{\{commentCount\}\}/g, v.commentCount)
    .replace(/\{\{shareCount\}\}/g, v.shareCount);
}

/** `data-if="token"`: drop the element when that token's value is empty. */
function removeEmptyConditionals(root: HTMLElement, values: TemplateValues): void {
  root.querySelectorAll<HTMLElement>("[data-if]").forEach((el) => {
    const key = (el.dataset.if ?? "") as keyof TemplateValues;
    if (!(values[key] ?? "").trim()) el.remove();
  });
}

/** Smallest text size (share of the layout's own size) before long text is cut with "…". */
const AUTOFIT_MIN_SCALE = 0.55;

/** The element's content as first filled in, so re-runs (live preview) start from the full text. */
const autofitOriginal = new WeakMap<HTMLElement, string>();

function overflows(el: HTMLElement): boolean {
  return el.scrollHeight > el.clientHeight + 1;
}

/** Keeps as many whole words as fit and ends the text with "…". */
function truncateWithEllipsis(el: HTMLElement): void {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  const originals = nodes.map((n) => n.data);
  const tokens = originals.map((text) => text.match(/\s+|\S+/g) ?? []);
  const totalWords = tokens.reduce((sum, t) => sum + t.filter((x) => /\S/.test(x)).length, 0);

  const keep = (words: number) => {
    let left = words;
    let last: Text | null = null;
    nodes.forEach((node, i) => {
      let out = "";
      for (const tok of tokens[i]) {
        if (/\S/.test(tok)) {
          if (left <= 0) break;
          left--;
        }
        out += tok;
      }
      node.data = left <= 0 && !out.trim() ? "" : out;
      if (node.data.trim()) last = node;
    });
    if (words < totalWords && last) {
      const lastNode = last as Text;
      lastNode.data = lastNode.data.replace(/[\s,;:.!?\-–—]+$/u, "") + "…";
    }
  };

  // Binary search for the most words that still fit.
  let lo = 0;
  let hi = totalWords;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    keep(mid);
    if (overflows(el)) hi = mid - 1;
    else lo = mid;
  }
  keep(lo);
}

/**
 * `data-autofit`: shrink the text until it fits the element's box, down to AUTOFIT_MIN_SCALE of the
 * layout's size; if it still doesn't fit, cut it at a word and end with "…".
 */
function autofitText(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>("[data-autofit]").forEach((el) => {
    const original = autofitOriginal.get(el);
    if (original === undefined) autofitOriginal.set(el, el.innerHTML);
    else el.innerHTML = original;
    // Restore the layout's own font-size (e.g. var(--text-size)) before measuring again.
    el.dataset.autofitBase ??= el.style.fontSize;
    el.style.fontSize = el.dataset.autofitBase;
    const start = parseFloat(getComputedStyle(el).fontSize);
    if (!start) return;
    let size = start;
    while (overflows(el) && size > start * AUTOFIT_MIN_SCALE) {
      size = Math.max(size * 0.95, start * AUTOFIT_MIN_SCALE);
      el.style.fontSize = `${size}px`;
      if (size === start * AUTOFIT_MIN_SCALE) break;
    }
    if (overflows(el)) truncateWithEllipsis(el);
  });
}

/**
 * Prepares a filled layout root (already in the DOM) exactly as it is exported:
 * size, optional transparent background, design vars, `data-if`, `data-autofit`.
 * Shared by the export and the editor's live preview.
 */
export function finalizeTemplateRoot(
  root: HTMLElement,
  opts: {
    dims: { width: number; height: number };
    transparent: boolean;
    values: TemplateValues;
    vars?: Record<string, string>;
  },
): void {
  root.style.width = `${opts.dims.width}px`;
  root.style.height = `${opts.dims.height}px`;
  root.style.setProperty("-webkit-font-smoothing", "antialiased");
  root.style.setProperty("text-rendering", "optimizeLegibility");
  root.style.setProperty("filter", "none");
  if (opts.transparent) {
    root.style.background = "transparent";
    root.style.backgroundImage = "none";
  }
  // The app's own theme defines variables like --accent / --muted on :root; pin every layout
  // variable to its default on the layout root first so the app theme can't leak in.
  for (const v of parseTemplateVars(root.outerHTML)) root.style.setProperty(v.name, v.defaultValue);
  applyTemplateVars(root, opts.vars);
  removeEmptyConditionals(root, opts.values);
  // `data-plain-text`: emphasis inside keeps bold/italic but uses the layout's text color
  // (e.g. red labels would vanish on a red/pink background).
  root.querySelectorAll<HTMLElement>("[data-plain-text] [style], [data-plain-text] font").forEach((el) => {
    el.style.removeProperty("color");
    el.removeAttribute("color");
  });
  autofitText(root);
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err instanceof Event) return `Image failed to load (${err.type})`;
  return String(err);
}

export async function renderHtmlTemplateToDataUrl(
  layoutTemplate: LayoutTemplate,
  profile: Template,
  postText: string,
  opts: { dims: { width: number; height: number }; transparent: boolean },
): Promise<string> {
  const { dims, transparent } = opts;
  const values = makeTemplateValues(layoutTemplate, profile, await loadProfileImage(profile), postText);

  const wrap = document.createElement("div");
  wrap.style.cssText = [
    `position:fixed`,
    `left:${-(dims.width + 500)}px`,
    `top:0`,
    `width:${dims.width}px`,
    `height:${dims.height}px`,
    `overflow:hidden`,
    `pointer-events:none`,
  ].join(";");
  wrap.innerHTML = fillTemplate(layoutTemplate.html, values);
  document.body.appendChild(wrap);

  try {
    const root = (wrap.firstElementChild as HTMLElement | null) ?? wrap;
    finalizeTemplateRoot(root, { dims, transparent, values, vars: layoutTemplate.vars });

    return await toPng(root, {
      width: dims.width,
      height: dims.height,
      pixelRatio: 1,
      skipAutoScale: true,
    });
  } catch (err) {
    const error = new Error(`HTML render failed: ${toErrorMessage(err)}`);
    (error as Error & { cause: unknown }).cause = err;
    throw error;
  } finally {
    document.body.removeChild(wrap);
  }
}
