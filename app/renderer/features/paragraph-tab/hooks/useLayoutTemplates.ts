import { useState, useCallback, useEffect, useMemo } from "react";
import type { LayoutTemplate } from "../types";
import { BUILTIN_LAYOUTS, FACEBOOK_POSTS_HTML } from "../layouts/builtinLayouts";

const STORAGE_KEY = "layout-templates";

// ── Default "Facebook Posts" template ────────────────────────────────────────
// Fills whatever export size Settings uses (e.g. 720×1280 or 1080×1920).
// container-type + cqw scales type to frame width; inline styles for capture.
// {{field}} tokens are replaced at render time.
/** v9 — upgraded to v10 (layouts/builtinLayouts.ts) only when the saved copy is unmodified. */
const FACEBOOK_POSTS_HTML_V9 = `<div style="container-type:inline-size;width:100%;height:100%;min-height:100%;box-sizing:border-box;background:linear-gradient(180deg,#E9EBEE,#D8DADF);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;flex-direction:column;padding:clamp(14px,3.5cqw,56px) clamp(12px,2.8cqw,44px) clamp(12px,2.5cqw,48px);gap:clamp(10px,1.5cqw,24px);overflow:hidden;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;">
  <div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:clamp(10px,1.5cqw,24px);">

    <div style="flex:1;min-height:0;display:flex;flex-direction:column;background:rgb(255,255,255);border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,0.18);padding:clamp(16px,3.8cqw,44px) clamp(18px,4.5cqw,56px);box-sizing:border-box;overflow:hidden;">

      <div style="display:flex;align-items:center;gap:clamp(12px,1.8cqw,22px);flex-shrink:0;">
        <img src="{{profileImage}}" alt="" style="width:clamp(76px,10cqw,118px);height:clamp(76px,10cqw,118px);border-radius:50%;object-fit:cover;background:#BEC3C9;flex-shrink:0;" />
        <div style="min-width:0;flex:1;">
          <div style="position:relative;display:inline-block;max-width:100%;padding:clamp(4px,0.6cqw,8px) clamp(2px,0.4cqw,6px);margin:clamp(-4px,-0.6cqw,-8px) 0;box-sizing:content-box;">
            <div style="font-weight:700;font-size:clamp(32px,6.5cqw,50px);line-height:1.2;color:#050505;filter:blur(clamp(5px,0.85cqw,10px));-webkit-filter:blur(clamp(5px,0.85cqw,10px));opacity:0.9;user-select:none;pointer-events:none;">{{profileName}}</div>
            <div style="position:absolute;left:0;top:0;right:0;bottom:0;border-radius:clamp(6px,1cqw,12px);background:linear-gradient(105deg,rgba(255,255,255,0.55) 0%,rgba(245,246,248,0.72) 45%,rgba(255,255,255,0.5) 100%);backdrop-filter:blur(clamp(3px,0.5cqw,8px));-webkit-backdrop-filter:blur(clamp(3px,0.5cqw,8px));pointer-events:none;"></div>
          </div>
          <div style="font-size:clamp(21px,4cqw,32px);color:#65676B;margin-top:clamp(5px,0.75cqw,10px);line-height:1.35;">{{postDate}} · 🌐</div>
        </div>
      </div>

      <div style="flex:1;min-height:0;margin-top:clamp(8px,1.2cqw,16px);font-size:clamp(28px,5.2cqw,50px);line-height:1.65;color:#050505;word-wrap:break-word;overflow-wrap:break-word;overflow-y:auto;">{{text}}</div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:clamp(10px,1.4cqw,16px) 0;color:#65676B;font-size:clamp(20px,4cqw,34px);border-bottom:1px solid #E4E6EB;margin-top:clamp(8px,1.1cqw,14px);flex-shrink:0;">
        <span style="display:inline-flex;align-items:center;gap:clamp(4px,0.7cqw,8px);"><span style="font-size:1.2em;line-height:1;">👍</span><span style="font-size:1.2em;line-height:1;">❤️</span><span>{{likeCount}}</span></span>
        <span>{{commentCount}} Comments · {{shareCount}} Shares</span>
      </div>

      <div style="display:flex;justify-content:space-around;align-items:center;padding:clamp(10px,1.4cqw,16px) 0;color:#65676B;font-size:clamp(22px,4.3cqw,38px);font-weight:600;flex-shrink:0;">
        <span style="display:inline-flex;align-items:center;gap:clamp(6px,1cqw,12px);"><span style="font-size:1.25em;line-height:1;">👍</span><span>Like</span></span>
        <span style="display:inline-flex;align-items:center;gap:clamp(6px,1cqw,12px);"><span style="font-size:1.25em;line-height:1;">💬</span><span>Comment</span></span>
        <span style="display:inline-flex;align-items:center;gap:clamp(6px,1cqw,12px);"><span style="font-size:1.25em;line-height:1;">↗</span><span>Share</span></span>
      </div>

    </div>

    <div style="display:flex;flex-direction:column;align-items:center;gap:clamp(10px,1.4cqw,14px);flex-shrink:0;">
      <div style="font-size:clamp(24px,4.6cqw,42px);font-weight:700;color:#1877F2;letter-spacing:0.02em;line-height:1.2;-webkit-font-smoothing:antialiased;">{{readMoreText}}</div>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#1877F2" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:clamp(48px,6.5cqw,72px);height:clamp(48px,6.5cqw,72px);flex-shrink:0;"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>
    </div>

  </div>
</div>`;

// ── Built-in layouts (Story Card, Highlight, Midnight, …) ────────────────────
export { STORY_CARD_ID, STORY_CARD_HTML, FACEBOOK_POSTS_HTML } from "../layouts/builtinLayouts";

/** Small stable string hash (djb2) — only used to detect edits to a built-in's HTML. */
function hashHtml(html: string): string {
  let h = 5381;
  for (let i = 0; i < html.length; i++) h = ((h << 5) + h + html.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const BUILTIN_BY_ID = new Map(BUILTIN_LAYOUTS.map((b) => [b.id, b]));

/** Brings an unedited saved copy of a built-in up to the current built-in HTML (design vars are kept). */
function upgradeBuiltin(t: LayoutTemplate): LayoutTemplate {
  const builtin = BUILTIN_BY_ID.get(t.id);
  if (!builtin) return t;
  const currentHash = hashHtml(builtin.html);
  if (t.html === builtin.html) return t.builtinHtmlHash === currentHash ? t : { ...t, builtinHtmlHash: currentHash };
  const unedited = t.builtinHtmlHash === undefined || hashHtml(t.html) === t.builtinHtmlHash;
  return unedited ? { ...t, html: builtin.html, builtinHtmlHash: currentHash } : t;
}

/** Social look-alikes first (Facebook, then the order in BUILTIN_LAYOUTS), then styles, then the user's own. */
export function layoutGroup(t: Pick<LayoutTemplate, "id" | "name">): "social" | "style" | "custom" {
  if (isFacebookPosts(t)) return "social";
  return BUILTIN_BY_ID.get(t.id)?.group ?? "custom";
}

export function sortLayouts(templates: LayoutTemplate[]): LayoutTemplate[] {
  const rank = (t: LayoutTemplate) => {
    const group = layoutGroup(t);
    const i = BUILTIN_LAYOUTS.findIndex((b) => b.id === t.id);
    if (group === "social") return i === -1 ? 0 : 1 + i;
    if (group === "style") return 1 + i;
    return 1000;
  };
  return templates
    .map((t, index) => ({ t, index }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.index - b.index)
    .map(({ t }) => t);
}

/** Facebook Posts predates fixed built-in ids; new installs get this id. */
const FACEBOOK_POSTS_ID = "builtin-facebook-posts";

/** Built-ins are always part of the app: any that are missing (new install, older data) are added back. */
function withBuiltins(templates: LayoutTemplate[]): LayoutTemplate[] {
  const now = new Date().toISOString();
  const add: LayoutTemplate[] = [];
  if (!templates.some(isFacebookPosts)) {
    add.push({ id: FACEBOOK_POSTS_ID, name: "Facebook Posts", html: FACEBOOK_POSTS_HTML, createdAt: now });
  }
  for (const b of BUILTIN_LAYOUTS) {
    if (!templates.some((t) => t.id === b.id)) {
      add.push({ id: b.id, name: b.name, html: b.html, builtinHtmlHash: hashHtml(b.html), createdAt: now });
    }
  }
  if (add.length === 0) return templates;
  const next = [...templates, ...add];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function isFacebookPosts(t: Pick<LayoutTemplate, "id" | "name">): boolean {
  return t.id === FACEBOOK_POSTS_ID || (t.name === "Facebook Posts" && !BUILTIN_BY_ID.has(t.id));
}

/** Built-in layouts can be edited and reset, but not deleted. */
export function isBuiltinLayout(t: Pick<LayoutTemplate, "id" | "name">): boolean {
  return BUILTIN_BY_ID.has(t.id) || isFacebookPosts(t);
}

/** The original HTML of a built-in layout (null for the user's own layouts). */
export function builtinOriginalHtml(t: Pick<LayoutTemplate, "id" | "name">): string | null {
  if (isFacebookPosts(t)) return FACEBOOK_POSTS_HTML;
  return BUILTIN_BY_ID.get(t.id)?.html ?? null;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function loadFromStorage(): LayoutTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LayoutTemplate[];
      // Migrate default "Facebook Posts" template through layout revisions.
      const migrated = parsed.map((t) => {
        let html = t.html;
        // v1→v2: replace hardcoded counts with tokens
        if (!html.includes("{{likeCount}}") && html.includes("1.4K")) {
          html = html
            .replace(/1\.4K/g, "{{likeCount}}")
            .replace(/234 Comments/g, "{{commentCount}} Comments")
            .replace(/87 Shares/g, "{{shareCount}} Shares");
        }
        // v2→v3: move {{readMoreText}} outside the card as a CTA
        if (html.includes('color:#1877F2;margin-bottom:22px;">{{readMoreText}}</div>')) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v3/v4→v5: switch to explicit outer padding (padding-top+centering was unreliable)
        if (html.includes('padding-top:80px;gap:28px')) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v5→v6: drop align-items:center + width:100% on card (use stretch + no width instead)
        if (html.includes('align-items:center;padding:20px 40px 40px')) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v6→v7: fixed 1080×1920 Facebook-style shell (any outer padding, e.g. 80/40/60 or 40×3)
        // → responsive fill + cqw typography + CTA in flex flow
        if (
          html.includes("width:1080px;height:1920px") &&
          html.includes("{{profileName}}") &&
          html.includes("linear-gradient(180deg,#E9EBEE,#D8DADF)") &&
          !html.includes("container-type:inline-size")
        ) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v7→v8: larger type + solid card (sharper name) + bigger avatar / action icons
        if (html.includes("clamp(60px,8cqw,92px)") && html.includes("container-type:inline-size")) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v8→v9: “rumor” look — blurred name + frosted overlay (replaces readable name)
        if (
          html.includes("clamp(76px,10cqw,118px)") &&
          html.includes("container-type:inline-size") &&
          html.includes("{{profileName}}") &&
          !html.includes("-webkit-backdrop-filter:blur(clamp(3px")
        ) {
          html = FACEBOOK_POSTS_HTML;
        }
        // v9→v10: centered card, drawn icons, CTA button, design vars (unmodified copies only)
        if (html === FACEBOOK_POSTS_HTML_V9) {
          html = FACEBOOK_POSTS_HTML;
        }
        // Built-ins (incl. Story Card v1) are upgraded by upgradeBuiltin, which leaves edited copies alone.
        return upgradeBuiltin(html !== t.html ? { ...t, html } : t);
      });
      const changed = migrated.some((t, i) => t !== parsed[i]);
      if (changed) localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return withBuiltins(migrated);
    }
  } catch { /* ignore */ }
  return withBuiltins([]);
}

/** Fired after layouts are saved so every mounted `useLayoutTemplates` (tabs, Layouts page) reloads. */
const LAYOUTS_CHANGED = "layouts:changed";

function persist(templates: LayoutTemplate[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
  // After the current state update, so the dispatching hook isn't re-rendered mid-update.
  queueMicrotask(() => window.dispatchEvent(new Event(LAYOUTS_CHANGED)));
}

export function useLayoutTemplates() {
  const [templates, setTemplates] = useState<LayoutTemplate[]>(() => loadFromStorage());

  useEffect(() => {
    const reload = () => setTemplates(loadFromStorage());
    window.addEventListener(LAYOUTS_CHANGED, reload);
    return () => window.removeEventListener(LAYOUTS_CHANGED, reload);
  }, []);

  const createTemplate = useCallback((data: Omit<LayoutTemplate, "id" | "createdAt">) => {
    const created: LayoutTemplate = { ...data, id: makeId(), createdAt: new Date().toISOString() };
    setTemplates((prev) => {
      const next = [created, ...prev];
      persist(next);
      return next;
    });
    return created;
  }, []);

  const updateTemplate = useCallback((id: string, patch: Partial<Omit<LayoutTemplate, "id" | "createdAt">>) => {
    setTemplates((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
      persist(next);
      return next;
    });
  }, []);

  const deleteTemplate = useCallback((id: string) => {
    setTemplates((prev) => {
      const next = prev.filter((t) => t.id !== id || isBuiltinLayout(t));
      persist(next);
      return next;
    });
  }, []);

  /** Built-ins only: back to the original design (HTML, design settings, counts). */
  const resetTemplate = useCallback((id: string) => {
    setTemplates((prev) => {
      const next = prev.map((t) => {
        const html = builtinOriginalHtml(t);
        if (t.id !== id || html === null) return t;
        return { id: t.id, name: t.name, html, builtinHtmlHash: hashHtml(html), createdAt: t.createdAt };
      });
      persist(next);
      return next;
    });
  }, []);

  const sorted = useMemo(() => sortLayouts(templates), [templates]);

  return { templates: sorted, createTemplate, updateTemplate, deleteTemplate, resetTemplate };
}
