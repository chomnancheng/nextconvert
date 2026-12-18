/**
 * Layout "design settings": a layout exposes a knob by using `var(--name, default)` in its HTML.
 * The editor builds a control per variable; overrides are saved on the layout (`LayoutTemplate.vars`)
 * and applied as CSS custom properties on the layout's root at render time.
 */

export type TemplateVarKind = "color" | "length" | "number" | "font" | "text";

export interface TemplateVar {
  name: string;
  label: string;
  defaultValue: string;
  kind: TemplateVarKind;
}

const COLOR_RE = /^(#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla)\(.*\)|transparent)$/i;
const LENGTH_RE = /^(-?\d*\.?\d+)(px|cqw|cqh|em|rem|%|vw|vh|deg)$/;
const NUMBER_RE = /^-?\d*\.?\d+$/;

/** The text between `var(` and its matching `)`, starting right after `var(`. */
function readArgs(src: string, start: number): { inner: string; end: number } | null {
  let depth = 1;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return { inner: src.slice(start, i), end: i };
  }
  return null;
}

function labelFor(name: string): string {
  const words = name.replace(/^--/, "").split("-").filter(Boolean).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function kindFor(name: string, value: string): TemplateVarKind {
  if (COLOR_RE.test(value)) return "color";
  if (LENGTH_RE.test(value)) return "length";
  if (NUMBER_RE.test(value)) return "number";
  if (/font/i.test(name)) return "font";
  return "text";
}

/** Every `var(--name, default)` in the HTML (first default wins; vars without a default are skipped). */
export function parseTemplateVars(html: string): TemplateVar[] {
  const found = new Map<string, TemplateVar>();
  let at = html.indexOf("var(");
  while (at !== -1) {
    const args = readArgs(html, at + 4);
    if (!args) break;
    const comma = args.inner.indexOf(",");
    const name = (comma === -1 ? args.inner : args.inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? "" : args.inner.slice(comma + 1).trim();
    if (/^--[\w-]+$/.test(name) && fallback && !found.has(name)) {
      found.set(name, { name, label: labelFor(name), defaultValue: fallback, kind: kindFor(name, fallback) });
    }
    at = html.indexOf("var(", at + 4);
  }
  return [...found.values()];
}

export function splitLength(value: string): { num: number; unit: string } | null {
  const m = LENGTH_RE.exec(value.trim()) ?? (NUMBER_RE.test(value.trim()) ? [value, value, ""] : null);
  return m ? { num: parseFloat(m[1]), unit: m[2] } : null;
}

/** Slider bounds for a length/number knob, based on its default. */
export function rangeFor(defaultValue: string): { min: number; max: number; step: number } {
  const parsed = splitLength(defaultValue);
  if (!parsed) return { min: 0, max: 100, step: 1 };
  const { num, unit } = parsed;
  if (unit === "deg") return { min: -15, max: 15, step: 0.1 };
  if (unit === "px") return { min: 0, max: Math.max(200, num * 3), step: 1 };
  if (unit === "%") return { min: 0, max: 100, step: 1 };
  if (unit === "") return { min: 0, max: Math.max(3, num * 3), step: 0.05 };
  return { min: 0, max: Math.max(20, Math.ceil(num * 3)), step: 0.1 };
}

/** Sets saved overrides as CSS custom properties on the layout root. */
export function applyTemplateVars(root: HTMLElement, vars: Record<string, string> | undefined): void {
  for (const [name, value] of Object.entries(vars ?? {})) {
    if (/^--[\w-]+$/.test(name) && value.trim()) root.style.setProperty(name, value.trim());
  }
}

export const FONT_CHOICES: { label: string; value: string }[] = [
  { label: "System (SF / Segoe)", value: "-apple-system,BlinkMacSystemFont,'SF Pro Display','Segoe UI',Roboto,'Helvetica Neue',sans-serif" },
  { label: "Helvetica / Arial", value: "'Helvetica Neue',Helvetica,Arial,sans-serif" },
  { label: "Avenir", value: "'Avenir Next',Avenir,'Segoe UI',sans-serif" },
  { label: "Georgia (serif)", value: "Georgia,'Times New Roman',serif" },
  { label: "New York / Times (serif)", value: "'New York','Times New Roman',Times,serif" },
  { label: "Rounded", value: "'SF Pro Rounded',ui-rounded,'Arial Rounded MT Bold',sans-serif" },
  { label: "Monospace", value: "ui-monospace,'SF Mono',Menlo,Consolas,monospace" },
];
