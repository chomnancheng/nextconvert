/**
 * Built-in layouts (seeded once into the user's layout list; see hooks/useLayoutTemplates.ts).
 *
 * Conventions shared by every layout:
 * - Root has `container-type:inline-size`, so `cqw` sizes scale with the export width.
 * - `var(--name, default)` → a control in the layout editor's Design tab.
 * - `data-if="token"` drops an element when that value is empty (no picture / no call to action).
 * - `data-autofit` shrinks long text to fit.
 * - With video background on, the root background is removed, so every layout keeps its text on its
 *   own card / panel / highlight to stay readable over B-roll.
 */

const SANS = "-apple-system,BlinkMacSystemFont,'SF Pro Display','Segoe UI',Roboto,'Helvetica Neue',sans-serif";
const SERIF = "Georgia,'New York','Times New Roman',serif";

const ARROW_DOWN = (size: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="width:${size};height:${size};flex-shrink:0;"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>`;

/** Frosted overlays drawn over a blurred name (light cards / dark cards). */
const FROST_LIGHT = "linear-gradient(105deg,rgba(255,255,255,0.55) 0%,rgba(245,246,248,0.72) 45%,rgba(255,255,255,0.5) 100%)";
const FROST_DARK = "linear-gradient(105deg,rgba(255,255,255,0.10) 0%,rgba(255,255,255,0.18) 45%,rgba(255,255,255,0.08) 100%)";

/**
 * A name / handle blurred + frosted like Facebook Posts ("rumor" look).
 * Design tab → Name blur = 0 and Name frost = 0 shows it clearly.
 */
const BLUR = (content: string, frost = FROST_LIGHT) =>
  `<span style="position:relative;display:inline-block;max-width:100%;vertical-align:bottom;padding:0.4cqw 0.3cqw;margin:-0.4cqw -0.3cqw;"><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;filter:blur(var(--name-blur, 0.85cqw));-webkit-filter:blur(var(--name-blur, 0.85cqw));">${content}</span><span style="position:absolute;inset:0;border-radius:1cqw;background:${frost};opacity:var(--name-frost, 1);"></span></span>`;

export const STORY_CARD_ID = "builtin-story-card";

export const STORY_CARD_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:radial-gradient(120% 60% at 15% 0%,var(--glow-top, #3B2F7A) 0%,transparent 60%),radial-gradient(90% 50% at 100% 100%,var(--glow-bottom, #8A3B2E) 0%,transparent 60%),var(--page-background, #14161F);font-family:var(--font, ${SANS});display:flex;flex-direction:column;justify-content:center;padding:9cqw var(--side-margin, 6.5cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">
  <div style="display:flex;flex-direction:column;gap:5cqw;max-height:100%;min-height:0;box-sizing:border-box;background:var(--card-background, #FFFFFF);border-radius:var(--card-corner-radius, 5cqw);padding:7cqw 7cqw 6.5cqw;box-shadow:0 2cqw 7cqw rgba(0,0,0,0.35);overflow:hidden;">

    <div style="display:flex;align-items:center;gap:3cqw;flex-shrink:0;">
      <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:11cqw;height:11cqw;border-radius:50%;object-fit:cover;flex-shrink:0;box-shadow:0 0 0 0.6cqw var(--card-background, #FFFFFF),0 0 0 1cqw #E4E4EA;" />
      <div data-if="profileName" style="flex:1;min-width:0;font-size:4.4cqw;font-weight:700;line-height:1.2;color:var(--name-color, #14161F);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_LIGHT)}</div>
      <div style="margin-left:auto;font-family:Georgia,'Times New Roman',serif;font-size:16cqw;line-height:0.6;height:7cqw;color:var(--accent, #5B4BC4);opacity:var(--quote-mark-opacity, 0.9);">&ldquo;</div>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;font-size:var(--text-size, 6.4cqw);line-height:var(--line-height, 1.45);font-weight:500;letter-spacing:-0.005em;color:var(--text-color, #22242E);overflow-wrap:break-word;">{{text}}</div>

    <div data-if="readMoreText" style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:3cqw;background:var(--button-background, #14161F);color:var(--button-text, #FFFFFF);border-radius:999px;padding:3.2cqw 3.6cqw 3.2cqw 5.5cqw;font-size:4.2cqw;font-weight:700;line-height:1.2;">
      <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
      <span style="flex-shrink:0;display:flex;align-items:center;justify-content:center;width:8cqw;height:8cqw;border-radius:50%;background:var(--button-text, #FFFFFF);color:var(--button-background, #14161F);">
        ${ARROW_DOWN("4.4cqw")}
      </span>
    </div>

  </div>
</div>`;

// Bold text on highlighter strips — readable straight over video.
const HIGHLIGHT_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:linear-gradient(160deg,var(--gradient-start, #FF5F6D) 0%,var(--gradient-end, #6A3DE8) 100%);font-family:var(--font, ${SANS});display:flex;flex-direction:column;justify-content:center;gap:6cqw;padding:12cqw var(--side-margin, 7cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">

  <div style="display:flex;align-items:center;gap:2.5cqw;flex-shrink:0;">
    <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:10cqw;height:10cqw;border-radius:50%;object-fit:cover;flex-shrink:0;box-shadow:0 0 0 0.7cqw var(--highlight, #FFFFFF);" />
    <span data-if="profileName" style="min-width:0;max-width:70cqw;background:var(--button-background, #111111);color:var(--button-text, #FFFFFF);font-size:3.8cqw;font-weight:800;line-height:1.2;padding:1.6cqw 3cqw;border-radius:999px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_DARK)}</span>
  </div>

  <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;font-size:var(--text-size, 6.6cqw);line-height:var(--line-height, 1.62);font-weight:800;letter-spacing:-0.01em;overflow-wrap:break-word;"><span style="background:var(--highlight, #FFFFFF);color:var(--text-color, #111111);padding:0.6cqw 2.2cqw;border-radius:1.4cqw;-webkit-box-decoration-break:clone;box-decoration-break:clone;">{{text}}</span></div>

  <div data-if="readMoreText" style="flex-shrink:0;align-self:flex-start;display:inline-flex;align-items:center;gap:2.4cqw;max-width:100%;background:var(--button-background, #111111);color:var(--button-text, #FFFFFF);font-size:4.2cqw;font-weight:800;line-height:1.2;padding:3cqw 4.6cqw;border-radius:999px;">
    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
    ${ARROW_DOWN("4.4cqw")}
  </div>
</div>`;

// Dark card with a gradient accent stripe.
const MIDNIGHT_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:radial-gradient(100% 55% at 50% 0%,var(--glow, #1E3A8A) 0%,transparent 70%),var(--page-background, #07080D);font-family:var(--font, ${SANS});display:flex;flex-direction:column;justify-content:center;padding:9cqw var(--side-margin, 6.5cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">
  <div style="display:flex;flex-direction:column;max-height:100%;min-height:0;box-sizing:border-box;background:var(--card-background, #141823);border:0.25cqw solid rgba(255,255,255,0.08);border-radius:var(--card-corner-radius, 4.5cqw);box-shadow:0 3cqw 9cqw rgba(0,0,0,0.55);overflow:hidden;">
    <div style="height:1.3cqw;flex-shrink:0;background:linear-gradient(90deg,var(--accent, #7C5CFF),var(--accent-2, #22D3EE));"></div>

    <div style="display:flex;flex-direction:column;gap:5cqw;min-height:0;padding:7cqw 7cqw 6.5cqw;">
      <div style="display:flex;align-items:center;gap:3cqw;flex-shrink:0;">
        <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:11cqw;height:11cqw;border-radius:50%;object-fit:cover;flex-shrink:0;box-shadow:0 0 0 0.6cqw var(--card-background, #141823),0 0 0 1cqw var(--accent, #7C5CFF);" />
        <div data-if="profileName" style="min-width:0;font-size:4.4cqw;font-weight:700;line-height:1.2;color:var(--name-color, #F4F5F8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_DARK)}</div>
      </div>

      <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;font-size:var(--text-size, 6.3cqw);line-height:var(--line-height, 1.5);font-weight:500;color:var(--text-color, #D7DAE3);overflow-wrap:break-word;">{{text}}</div>

      <div data-if="readMoreText" style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:3cqw;border:0.4cqw solid var(--accent, #7C5CFF);color:var(--button-text, #FFFFFF);border-radius:999px;padding:3cqw 3.4cqw 3cqw 5.5cqw;font-size:4.2cqw;font-weight:700;line-height:1.2;">
        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
        <span style="flex-shrink:0;display:flex;align-items:center;justify-content:center;width:8cqw;height:8cqw;border-radius:50%;background:var(--accent, #7C5CFF);color:#FFFFFF;">${ARROW_DOWN("4.4cqw")}</span>
      </div>
    </div>
  </div>
</div>`;

// Warm paper note with tape, serif text and a signature.
const PAPER_NOTE_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:radial-gradient(rgba(0,0,0,0.07) 0.3cqw,transparent 0.36cqw) 0 0/4.5cqw 4.5cqw,var(--page-background, #E9E2D6);font-family:var(--font, ${SERIF});display:flex;flex-direction:column;justify-content:center;padding:12cqw var(--side-margin, 8cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">
  <div style="position:relative;display:flex;flex-direction:column;gap:5cqw;max-height:100%;min-height:0;box-sizing:border-box;background:var(--paper, #FFFDF6);border-radius:1.2cqw;padding:11cqw 8cqw 8cqw;box-shadow:0 1.2cqw 4cqw rgba(60,40,20,0.22),0 0.2cqw 0.6cqw rgba(60,40,20,0.12);transform:rotate(var(--tilt, -1.2deg));">
    <div style="position:absolute;top:-3.2cqw;left:50%;width:28cqw;height:7.5cqw;margin-left:-14cqw;background:var(--tape, #F4D27A);opacity:0.8;transform:rotate(-3deg);box-shadow:0 0.3cqw 0.8cqw rgba(0,0,0,0.12);"></div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;font-size:var(--text-size, 6.4cqw);line-height:var(--line-height, 1.55);color:var(--ink, #2B2926);overflow-wrap:break-word;">{{text}}</div>

    <div data-if="profileName" style="flex-shrink:0;display:flex;align-items:center;justify-content:flex-end;gap:2.4cqw;">
      <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:8cqw;height:8cqw;border-radius:50%;object-fit:cover;flex-shrink:0;" />
      <span style="min-width:0;font-size:4.6cqw;font-style:italic;color:var(--accent, #B4532A);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">&mdash; ${BLUR("{{profileName}}", FROST_LIGHT)}</span>
    </div>

    <div data-if="readMoreText" style="flex-shrink:0;display:flex;align-items:center;justify-content:center;gap:2cqw;padding-top:4cqw;border-top:0.25cqw dashed rgba(43,41,38,0.25);font-family:var(--font, ${SERIF});font-size:4.4cqw;font-weight:700;color:var(--accent, #B4532A);">
      <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
      ${ARROW_DOWN("4.6cqw")}
    </div>
  </div>
</div>`;

// The post as a message bubble from the profile.
const CHAT_BUBBLE_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:linear-gradient(180deg,var(--gradient-start, #E6EEFF) 0%,var(--gradient-end, #F6E7FF) 100%);font-family:var(--font, ${SANS});display:flex;flex-direction:column;justify-content:center;gap:3.5cqw;padding:12cqw var(--side-margin, 6cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">

  <div style="display:flex;align-items:center;gap:3cqw;flex-shrink:0;padding-left:1cqw;">
    <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:12cqw;height:12cqw;border-radius:50%;object-fit:cover;flex-shrink:0;box-shadow:0 0.6cqw 2cqw rgba(0,0,0,0.15);" />
    <div data-if="profileName" style="min-width:0;display:flex;flex-direction:column;gap:0.6cqw;">
      <span style="font-size:4.4cqw;font-weight:700;line-height:1.2;color:var(--name-color, #1A1C24);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_LIGHT)}</span>
      <span style="display:flex;align-items:center;gap:1.2cqw;font-size:3.2cqw;color:#5E6372;"><span style="width:1.8cqw;height:1.8cqw;border-radius:50%;background:#22C55E;"></span>online</span>
    </div>
  </div>

  <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;box-sizing:border-box;margin-right:6cqw;background:var(--bubble, #FFFFFF);border-radius:6cqw 6cqw 6cqw 1.4cqw;padding:5.5cqw 6cqw;box-shadow:0 1.2cqw 4cqw rgba(40,40,90,0.12);font-size:var(--text-size, 6.2cqw);line-height:var(--line-height, 1.48);color:var(--text-color, #1A1C24);overflow-wrap:break-word;">{{text}}</div>

  <div data-if="readMoreText" style="flex-shrink:0;align-self:flex-end;display:inline-flex;align-items:center;gap:2cqw;max-width:80%;background:var(--accent, #3B6CF6);color:#FFFFFF;border-radius:6cqw 6cqw 1.4cqw 6cqw;padding:3.4cqw 5cqw;font-size:4.4cqw;font-weight:700;line-height:1.2;box-shadow:0 1cqw 3cqw rgba(59,108,246,0.3);">
    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
    ${ARROW_DOWN("4.4cqw")}
  </div>
</div>`;

// Framed dark panel, serif type — calm and cinematic.
const CINEMATIC_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:radial-gradient(90% 55% at 50% 40%,var(--glow, #3B2A1C) 0%,transparent 75%),var(--page-background, #0A0908);font-family:var(--font, ${SERIF});display:flex;flex-direction:column;padding:10cqw var(--side-margin, 6cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">
  <div style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6cqw;box-sizing:border-box;padding:10cqw 7cqw;background:var(--panel, rgba(12,10,8,0.62));border:0.25cqw solid var(--frame, rgba(245,199,107,0.55));text-align:center;">

    <div style="display:flex;flex-direction:column;align-items:center;gap:2.6cqw;flex-shrink:0;">
      <img data-if="profileImage" src="{{profileImage}}" alt="" style="width:11cqw;height:11cqw;border-radius:50%;object-fit:cover;box-shadow:0 0 0 0.4cqw var(--frame, rgba(245,199,107,0.55));" />
      <div data-if="profileName" style="max-width:70cqw;font-family:${SANS};font-size:3.2cqw;font-weight:600;letter-spacing:0.32em;text-transform:uppercase;color:var(--muted, rgba(255,255,255,0.72));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_DARK)}</div>
      <div style="width:12cqw;height:0.25cqw;background:var(--accent, #F5C76B);"></div>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;font-size:var(--text-size, 6.6cqw);line-height:var(--line-height, 1.5);color:var(--text-color, #F7F3EC);overflow-wrap:break-word;">{{text}}</div>

    <div data-if="readMoreText" style="flex-shrink:0;display:flex;flex-direction:column;align-items:center;gap:2cqw;font-family:${SANS};font-size:3.4cqw;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;color:var(--accent, #F5C76B);">
      <span style="max-width:70cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
      ${ARROW_DOWN("5cqw")}
    </div>
  </div>
</div>`;

// ── Facebook-style post (v10) ────────────────────────────────────────────────
// Card fits its content and sits centered; name is blurred + frosted (set Name blur / Name frost to 0
// for a readable name); drawn icons instead of emoji so it looks the same on every OS.
const ICON = (size: string, body: string, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:${size};height:${size};flex-shrink:0;${extra}">${body}</svg>`;
const THUMB = '<path d="M7 10v12"></path><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"></path>';
const HEART = '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>';
const BUBBLE = '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"></path>';
const FORWARD = '<polyline points="15 17 20 12 15 7"></polyline><path d="M4 18v-2a4 4 0 0 1 4-4h12"></path>';
const GLOBE = '<circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path>';

export const FACEBOOK_POSTS_HTML = `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:var(--page-background, #E9EBEF);font-family:var(--font, -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif);display:flex;flex-direction:column;justify-content:center;gap:5cqw;padding:9cqw var(--side-margin, 5cqw);overflow:hidden;-webkit-font-smoothing:antialiased;">

  <div style="display:flex;flex-direction:column;max-height:100%;min-height:0;box-sizing:border-box;background:var(--card-background, #FFFFFF);border-radius:var(--card-corner-radius, 3cqw);box-shadow:0 0.5cqw 3cqw rgba(0,0,0,0.14);overflow:hidden;">

    <div style="display:flex;align-items:center;gap:3cqw;flex-shrink:0;padding:5cqw 5cqw 0;">
      <img src="{{profileImage}}" alt="" style="width:11.5cqw;height:11.5cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:#C9CCD1;" />
      <div style="flex:1;min-width:0;">
        <div style="position:relative;display:inline-block;max-width:100%;padding:0.6cqw 0.4cqw;margin:-0.6cqw 0;">
          <div style="font-size:4.6cqw;font-weight:700;line-height:1.25;color:var(--name-color, #050505);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;filter:blur(var(--name-blur, 0.85cqw));-webkit-filter:blur(var(--name-blur, 0.85cqw));">{{profileName}}</div>
          <div style="position:absolute;inset:0;border-radius:1cqw;background:linear-gradient(105deg,rgba(255,255,255,0.55) 0%,rgba(245,246,248,0.72) 45%,rgba(255,255,255,0.5) 100%);opacity:var(--name-frost, 1);"></div>
        </div>
        <div style="display:flex;align-items:center;gap:1.2cqw;margin-top:0.8cqw;font-size:3.5cqw;line-height:1.3;color:#65676B;">
          <span>{{postDate}}</span><span>&middot;</span>${ICON("3.4cqw", GLOBE)}
        </div>
      </div>
      <div style="display:flex;gap:0.9cqw;align-self:flex-start;padding:2cqw 1cqw;">
        <span style="width:1.3cqw;height:1.3cqw;border-radius:50%;background:#65676B;"></span><span style="width:1.3cqw;height:1.3cqw;border-radius:50%;background:#65676B;"></span><span style="width:1.3cqw;height:1.3cqw;border-radius:50%;background:#65676B;"></span>
      </div>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;padding:3.5cqw 5cqw 0;font-size:var(--text-size, 5.8cqw);line-height:var(--line-height, 1.42);color:var(--text-color, #050505);overflow-wrap:break-word;">{{text}}</div>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:3cqw;flex-shrink:0;margin:4.5cqw 5cqw 0;padding-bottom:2.8cqw;border-bottom:0.2cqw solid #E4E6EB;font-size:3.6cqw;color:#65676B;">
      <span style="display:inline-flex;align-items:center;gap:1.4cqw;">
        <span style="display:inline-flex;">
          <span style="display:flex;align-items:center;justify-content:center;width:5.4cqw;height:5.4cqw;border-radius:50%;background:var(--accent, #1877F2);color:#FFFFFF;box-shadow:0 0 0 0.45cqw var(--card-background, #FFFFFF);position:relative;z-index:1;">${ICON("3cqw", THUMB, "fill:#FFFFFF;stroke-width:1.5;")}</span>
          <span style="display:flex;align-items:center;justify-content:center;width:5.4cqw;height:5.4cqw;margin-left:-1cqw;border-radius:50%;background:#F33E58;color:#FFFFFF;box-shadow:0 0 0 0.45cqw var(--card-background, #FFFFFF);">${ICON("3cqw", HEART, "fill:#FFFFFF;stroke-width:1.5;")}</span>
        </span>
        <span>{{likeCount}}</span>
      </span>
      <span style="white-space:nowrap;">{{commentCount}} comments &middot; {{shareCount}} shares</span>
    </div>

    <div style="display:flex;justify-content:space-around;align-items:center;flex-shrink:0;padding:2.4cqw 2cqw 3cqw;font-size:3.9cqw;font-weight:600;color:#65676B;">
      <span style="display:inline-flex;align-items:center;gap:1.8cqw;">${ICON("5.2cqw", THUMB)}Like</span>
      <span style="display:inline-flex;align-items:center;gap:1.8cqw;">${ICON("5.2cqw", BUBBLE)}Comment</span>
      <span style="display:inline-flex;align-items:center;gap:1.8cqw;">${ICON("5.2cqw", FORWARD)}Share</span>
    </div>
  </div>

  <div data-if="readMoreText" style="flex-shrink:0;align-self:center;display:inline-flex;align-items:center;gap:2.4cqw;max-width:100%;background:var(--accent, #1877F2);color:#FFFFFF;border-radius:999px;padding:3.4cqw 6cqw;font-size:4.6cqw;font-weight:700;line-height:1.2;box-shadow:0 1cqw 3cqw rgba(24,119,242,0.35);">
    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
    ${ARROW_DOWN("4.8cqw")}
  </div>
</div>`;

// ── Social-network styles ────────────────────────────────────────────────────
// Look-alikes for common post formats: no logos, no verified badges; the profile's own
// name / picture / {{handle}}. Counts are the random {{likeCount}} etc. (Counts tab).
const REPOST = '<path d="m17 2 4 4-4 4"></path><path d="M3 11v-1a4 4 0 0 1 4-4h14"></path><path d="m7 22-4-4 4-4"></path><path d="M21 13v1a4 4 0 0 1-4 4H3"></path>';
const BOOKMARK = '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>';
const SEND = '<path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path>';
const UPVOTE = '<path d="M9 18v-6H5l7-7 7 7h-4v6H9z"></path>';
const DOWNVOTE = '<path d="M15 6v6h4l-7 7-7-7h4V6h6z"></path>';
const SHARE_UP = '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" x2="12" y1="2" y2="15"></line>';
const SQUARE_BUBBLE = '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>';
const DOTS = (color: string, size = "1.2cqw") =>
  `<span style="display:inline-flex;gap:0.8cqw;align-items:center;">${`<span style="width:${size};height:${size};border-radius:50%;background:${color};"></span>`.repeat(3)}</span>`;

/** Shared outer frame: centered column, gap between card and CTA. */
const FRAME = (bg: string, extra = "") =>
  `<div style="container-type:inline-size;width:100%;height:100%;box-sizing:border-box;background:${bg};font-family:var(--font, ${SANS});display:flex;flex-direction:column;justify-content:center;gap:5cqw;padding:9cqw var(--side-margin, 5cqw);overflow:hidden;-webkit-font-smoothing:antialiased;${extra}">`;

const CTA_PILL = (bg: string, fg = "#FFFFFF") =>
  `<div data-if="readMoreText" style="flex-shrink:0;align-self:center;display:inline-flex;align-items:center;gap:2.4cqw;max-width:100%;background:${bg};color:${fg};border-radius:999px;padding:3.4cqw 6cqw;font-size:4.6cqw;font-weight:700;line-height:1.2;box-shadow:0 1cqw 3cqw rgba(0,0,0,0.25);">
    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{readMoreText}}</span>
    ${ARROW_DOWN("4.8cqw")}
  </div>`;

const CARD = (extra = "") =>
  `<div style="display:flex;flex-direction:column;max-height:100%;min-height:0;box-sizing:border-box;background:var(--card-background, #FFFFFF);border-radius:var(--card-corner-radius, 3cqw);box-shadow:0 0.5cqw 3cqw rgba(0,0,0,0.14);overflow:hidden;${extra}">`;

// X / Twitter
const X_POST_HTML = `${FRAME("var(--page-background, #EEF1F4)")}
  ${CARD("padding:6cqw 6cqw 4cqw;")}
    <div style="display:flex;align-items:center;gap:3cqw;flex-shrink:0;">
      <img src="{{profileImage}}" alt="" style="width:12cqw;height:12cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:#CFD9DE;" />
      <div style="flex:1;min-width:0;line-height:1.25;">
        <div style="font-size:4.6cqw;font-weight:800;color:var(--text-color, #0F1419);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_LIGHT)}</div>
        <div style="font-size:4cqw;color:var(--muted-color, #536471);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("@{{handle}}", FROST_LIGHT)}</div>
      </div>
      <div style="align-self:flex-start;padding:1.5cqw 0;">${DOTS("var(--muted-color, #536471)")}</div>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;margin-top:4.5cqw;font-size:var(--text-size, 6cqw);line-height:var(--line-height, 1.4);color:var(--text-color, #0F1419);overflow-wrap:break-word;">{{text}}</div>

    <div style="flex-shrink:0;margin-top:4.5cqw;padding-bottom:3.5cqw;border-bottom:0.2cqw solid #EFF3F4;font-size:3.8cqw;color:var(--muted-color, #536471);">{{postDate}}</div>

    <div style="flex-shrink:0;display:flex;justify-content:space-between;align-items:center;padding:3.5cqw 1cqw 0;font-size:3.8cqw;color:var(--muted-color, #536471);">
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5.4cqw", BUBBLE)}{{commentCount}}</span>
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5.4cqw", REPOST)}{{shareCount}}</span>
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;color:var(--like-color, #F91880);">${ICON("5.4cqw", HEART, "fill:currentColor;")}{{likeCount}}</span>
      <span style="display:inline-flex;align-items:center;">${ICON("5.4cqw", BOOKMARK)}</span>
    </div>
  </div>
  ${CTA_PILL("var(--accent, #1D9BF0)")}
</div>`;

// Threads
const THREADS_POST_HTML = `${FRAME("var(--page-background, #ECECEC)")}
  ${CARD("padding:6cqw 6cqw 5cqw;flex-direction:row;gap:3.5cqw;")}
    <div style="display:flex;flex-direction:column;align-items:center;gap:2.5cqw;flex-shrink:0;">
      <img src="{{profileImage}}" alt="" style="width:11cqw;height:11cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:#D9D9D9;" />
      <div style="flex:1;width:0.45cqw;min-height:6cqw;border-radius:1cqw;background:#D9D9D9;"></div>
    </div>
    <div style="flex:1;min-width:0;display:flex;flex-direction:column;min-height:0;">
      <div style="display:flex;align-items:center;gap:2cqw;flex-shrink:0;line-height:1.3;">
        <span style="font-size:4.4cqw;font-weight:700;color:var(--text-color, #101010);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{handle}}", FROST_LIGHT)}</span>
        <span style="font-size:3.8cqw;color:var(--muted-color, #999999);white-space:nowrap;">{{postDate}}</span>
        <span style="margin-left:auto;">${DOTS("var(--text-color, #101010)", "1.1cqw")}</span>
      </div>
      <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;margin-top:1.5cqw;font-size:var(--text-size, 5.8cqw);line-height:var(--line-height, 1.42);color:var(--text-color, #101010);overflow-wrap:break-word;">{{text}}</div>
      <div style="flex-shrink:0;display:flex;align-items:center;gap:6cqw;margin-top:4cqw;color:var(--text-color, #101010);">
        ${ICON("5.8cqw", HEART)}${ICON("5.8cqw", BUBBLE)}${ICON("5.8cqw", REPOST)}${ICON("5.8cqw", SEND)}
      </div>
      <div style="flex-shrink:0;margin-top:3.5cqw;font-size:3.8cqw;color:var(--muted-color, #999999);">{{commentCount}} replies &middot; {{likeCount}} likes</div>
    </div>
  </div>
  ${CTA_PILL("var(--button-background, #101010)")}
</div>`;

// Instagram
const INSTAGRAM_POST_HTML = `${FRAME("var(--page-background, #FAFAFA)", "gap:4cqw;")}
  ${CARD("border:0.2cqw solid #DBDBDB;box-shadow:0 0.5cqw 3cqw rgba(0,0,0,0.08);")}
    <div style="display:flex;align-items:center;gap:2.6cqw;flex-shrink:0;padding:3.2cqw 3.6cqw;">
      <div style="padding:0.55cqw;border-radius:50%;background:linear-gradient(45deg,#F9CE34,#EE2A7B,#6228D7);flex-shrink:0;">
        <img src="{{profileImage}}" alt="" style="display:block;width:8.6cqw;height:8.6cqw;border-radius:50%;object-fit:cover;border:0.5cqw solid var(--card-background, #FFFFFF);background:#DBDBDB;" />
      </div>
      <span style="flex:1;min-width:0;font-size:3.9cqw;font-weight:700;color:var(--text-color, #262626);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{handle}}", FROST_LIGHT)}</span>
      ${DOTS("var(--text-color, #262626)", "1.1cqw")}
    </div>

    <div style="aspect-ratio:1/1;flex:0 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:8cqw;background:linear-gradient(135deg,var(--photo-start, #833AB4) 0%,var(--photo-middle, #E1306C) 55%,var(--photo-end, #F77737) 100%);">
      <div data-autofit data-plain-text style="max-height:100%;overflow:hidden;font-size:var(--text-size, 6cqw);line-height:var(--line-height, 1.4);font-weight:700;color:var(--photo-text, #FFFFFF);text-align:center;text-shadow:0 0.3cqw 1.2cqw rgba(0,0,0,0.25);overflow-wrap:break-word;">{{text}}</div>
    </div>

    <div style="flex-shrink:0;display:flex;align-items:center;gap:4.4cqw;padding:3.2cqw 3.6cqw 1.6cqw;color:var(--text-color, #262626);">
      ${ICON("6.4cqw", HEART)}${ICON("6.4cqw", BUBBLE)}${ICON("6.4cqw", SEND)}
      <span style="margin-left:auto;display:inline-flex;">${ICON("6.4cqw", BOOKMARK)}</span>
    </div>
    <div style="flex-shrink:0;padding:0 3.6cqw;font-size:3.8cqw;font-weight:700;color:var(--text-color, #262626);">{{likeCount}} likes</div>
    <div data-if="readMoreText" style="flex-shrink:0;padding:1.2cqw 3.6cqw 0;font-size:3.8cqw;line-height:1.35;color:var(--text-color, #262626);"><b>${BLUR("{{handle}}", FROST_LIGHT)}</b> {{readMoreText}} 👇</div>
    <div style="flex-shrink:0;padding:1.2cqw 3.6cqw 0;font-size:3.6cqw;color:var(--muted-color, #8E8E8E);">View all {{commentCount}} comments</div>
    <div style="flex-shrink:0;padding:1.2cqw 3.6cqw 3.6cqw;font-size:2.9cqw;letter-spacing:0.02em;text-transform:uppercase;color:var(--muted-color, #8E8E8E);">{{postDate}}</div>
  </div>
</div>`;

// Reddit
const REDDIT_POST_HTML = `${FRAME("var(--page-background, #DAE0E6)")}
  ${CARD("padding:5cqw 5cqw 4.5cqw;border-radius:var(--card-corner-radius, 2.5cqw);")}
    <div style="display:flex;align-items:center;gap:2.4cqw;flex-shrink:0;font-size:3.6cqw;line-height:1.3;">
      <img src="{{profileImage}}" alt="" style="width:8.5cqw;height:8.5cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:var(--accent, #FF4500);" />
      <span style="font-weight:700;color:var(--text-color, #1A1A1B);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("r/{{handle}}", FROST_LIGHT)}</span>
      <span style="color:var(--muted-color, #787C7E);white-space:nowrap;">&middot; {{postDate}}</span>
      <span style="margin-left:auto;">${DOTS("var(--muted-color, #787C7E)", "1.1cqw")}</span>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;margin-top:3.5cqw;font-size:var(--text-size, 5.6cqw);line-height:var(--line-height, 1.45);color:var(--text-color, #1A1A1B);overflow-wrap:break-word;">{{text}}</div>

    <div style="flex-shrink:0;display:flex;align-items:center;gap:2.4cqw;margin-top:4.5cqw;font-size:3.6cqw;font-weight:700;color:var(--text-color, #1A1A1B);">
      <span style="display:inline-flex;align-items:center;gap:1.4cqw;background:#EDEFF1;border-radius:999px;padding:1.6cqw 2.8cqw;">
        <span style="display:inline-flex;color:var(--accent, #FF4500);">${ICON("5cqw", UPVOTE, "fill:currentColor;")}</span>{{likeCount}}${ICON("5cqw", DOWNVOTE)}
      </span>
      <span style="display:inline-flex;align-items:center;gap:1.4cqw;background:#EDEFF1;border-radius:999px;padding:1.6cqw 3cqw;">${ICON("5cqw", SQUARE_BUBBLE)}{{commentCount}}</span>
      <span style="display:inline-flex;align-items:center;gap:1.4cqw;background:#EDEFF1;border-radius:999px;padding:1.6cqw 3cqw;">${ICON("5cqw", SHARE_UP)}Share</span>
    </div>
  </div>
  ${CTA_PILL("var(--accent, #FF4500)")}
</div>`;

// LinkedIn
const LINKEDIN_POST_HTML = `${FRAME("var(--page-background, #F4F2EE)")}
  ${CARD("border-radius:var(--card-corner-radius, 2.5cqw);")}
    <div style="display:flex;align-items:flex-start;gap:3cqw;flex-shrink:0;padding:5cqw 5cqw 0;">
      <img src="{{profileImage}}" alt="" style="width:12.5cqw;height:12.5cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:#D0CDC7;" />
      <div style="flex:1;min-width:0;line-height:1.3;">
        <div style="font-size:4.3cqw;font-weight:700;color:var(--text-color, #191919);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${BLUR("{{profileName}}", FROST_LIGHT)}</div>
        <div style="display:flex;align-items:center;gap:1cqw;font-size:3.4cqw;color:var(--muted-color, #666666);">{{postDate}} &middot; ${ICON("3.2cqw", GLOBE)}</div>
      </div>
      <span style="flex-shrink:0;font-size:3.9cqw;font-weight:700;color:var(--accent, #0A66C2);padding-top:0.5cqw;">+ Follow</span>
    </div>

    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;padding:3.5cqw 5cqw 0;font-size:var(--text-size, 5.5cqw);line-height:var(--line-height, 1.45);color:var(--text-color, #191919);overflow-wrap:break-word;">{{text}}</div>

    <div style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;margin:4.5cqw 5cqw 0;padding-bottom:2.6cqw;border-bottom:0.2cqw solid #E8E8E8;font-size:3.4cqw;color:var(--muted-color, #666666);">
      <span style="display:inline-flex;align-items:center;gap:1.4cqw;">
        <span style="display:inline-flex;">
          <span style="display:flex;align-items:center;justify-content:center;width:5cqw;height:5cqw;border-radius:50%;background:#378FE9;color:#FFFFFF;box-shadow:0 0 0 0.4cqw #FFFFFF;position:relative;z-index:2;">${ICON("2.8cqw", THUMB, "fill:#FFFFFF;stroke-width:1.5;")}</span>
          <span style="display:flex;align-items:center;justify-content:center;width:5cqw;height:5cqw;margin-left:-0.9cqw;border-radius:50%;background:#DF704D;color:#FFFFFF;box-shadow:0 0 0 0.4cqw #FFFFFF;position:relative;z-index:1;">${ICON("2.8cqw", HEART, "fill:#FFFFFF;stroke-width:1.5;")}</span>
          <span style="display:flex;align-items:center;justify-content:center;width:5cqw;height:5cqw;margin-left:-0.9cqw;border-radius:50%;background:#6DAE4F;color:#FFFFFF;box-shadow:0 0 0 0.4cqw #FFFFFF;font-size:2.8cqw;">👏</span>
        </span>
        {{likeCount}}
      </span>
      <span style="white-space:nowrap;">{{commentCount}} comments &middot; {{shareCount}} reposts</span>
    </div>

    <div style="flex-shrink:0;display:flex;justify-content:space-around;align-items:center;padding:2.6cqw 2cqw 3.2cqw;font-size:3.6cqw;font-weight:700;color:var(--muted-color, #666666);">
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5cqw", THUMB)}Like</span>
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5cqw", SQUARE_BUBBLE)}Comment</span>
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5cqw", REPOST)}Repost</span>
      <span style="display:inline-flex;align-items:center;gap:1.6cqw;">${ICON("5cqw", SEND)}Send</span>
    </div>
  </div>
  ${CTA_PILL("var(--accent, #0A66C2)")}
</div>`;

// TikTok "reply to comment" sticker
const TIKTOK_REPLY_HTML = `${FRAME("radial-gradient(90% 60% at 30% 20%,var(--glow-top, #25F4EE) 0%,transparent 55%),radial-gradient(90% 60% at 80% 90%,var(--glow-bottom, #FE2C55) 0%,transparent 55%),var(--page-background, #0B0B0F)", "gap:6cqw;")}
  <div style="display:flex;flex-direction:column;max-height:100%;min-height:0;box-sizing:border-box;background:var(--card-background, #FFFFFF);border-radius:var(--card-corner-radius, 3.5cqw);padding:4.5cqw 5.5cqw 5.5cqw;box-shadow:0 1.5cqw 5cqw rgba(0,0,0,0.35);overflow:hidden;">
    <div style="display:flex;align-items:center;gap:2cqw;flex-shrink:0;font-size:3.6cqw;color:var(--muted-color, #6B6B70);line-height:1.3;">
      <img src="{{profileImage}}" alt="" style="width:6.5cqw;height:6.5cqw;border-radius:50%;object-fit:cover;flex-shrink:0;background:#D9D9D9;" />
      <span style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Reply to <b style="color:var(--text-color, #121212);">${BLUR("{{handle}}", FROST_LIGHT)}</b>'s comment</span>
    </div>
    <div data-autofit style="flex:0 1 auto;min-height:0;overflow:hidden;margin-top:2.6cqw;font-size:var(--text-size, 6.2cqw);line-height:var(--line-height, 1.38);font-weight:700;color:var(--text-color, #121212);overflow-wrap:break-word;">{{text}}</div>
  </div>
  ${CTA_PILL("var(--accent, #FE2C55)")}
</div>`;

export interface BuiltinLayout {
  id: string;
  name: string;
  html: string;
  group: "social" | "style";
}

/**
 * Seeded into every user's layout list once each, in this order (Facebook Posts is seeded separately
 * and sorts first among the social layouts — see `sortLayouts`).
 */
export const BUILTIN_LAYOUTS: BuiltinLayout[] = [
  { id: "builtin-instagram-post", name: "Instagram Post", html: INSTAGRAM_POST_HTML, group: "social" },
  { id: "builtin-tiktok-reply", name: "TikTok Comment Reply", html: TIKTOK_REPLY_HTML, group: "social" },
  { id: "builtin-x-post", name: "X / Twitter Post", html: X_POST_HTML, group: "social" },
  { id: "builtin-threads-post", name: "Threads Post", html: THREADS_POST_HTML, group: "social" },
  { id: "builtin-reddit-post", name: "Reddit Post", html: REDDIT_POST_HTML, group: "social" },
  { id: "builtin-linkedin-post", name: "LinkedIn Post", html: LINKEDIN_POST_HTML, group: "social" },
  { id: STORY_CARD_ID, name: "Story Card", html: STORY_CARD_HTML, group: "style" },
  { id: "builtin-highlight", name: "Highlight", html: HIGHLIGHT_HTML, group: "style" },
  { id: "builtin-midnight", name: "Midnight", html: MIDNIGHT_HTML, group: "style" },
  { id: "builtin-paper-note", name: "Paper Note", html: PAPER_NOTE_HTML, group: "style" },
  { id: "builtin-chat-bubble", name: "Chat Bubble", html: CHAT_BUBBLE_HTML, group: "style" },
  { id: "builtin-cinematic", name: "Cinematic", html: CINEMATIC_HTML, group: "style" },
];
