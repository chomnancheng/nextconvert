import type { ProfileReelSettings } from "@/renderer/hooks/useSettings";

export interface Template {
  id: string;
  name: string;          // mirrors profileName; kept for backward-compat
  profileImage: string;
  profileName: string;
  postDate?: string;
  readMoreText: string;
  commentLink?: string;  // deprecated; ignored by canvas
  /** Reel Stories (paragraph): if set, MP4s write here (no /converted). Overrides Settings → Output for that run. */
  outputDir?: string;
  /** Videos tab defaults applied when this profile is selected. */
  video?: VideoProfileSettings;
  /** Layout (LayoutTemplate id) picked automatically on AI Reels / By Paragraph when this account is selected. */
  layoutId?: string;
  /** Writing style (WritingStyle id) picked automatically in the AI panel when this account is selected. */
  writingStyleId?: string;
  /** Settings-sidebar values loaded when this account is selected on Image to Reels / AI Reels. */
  reelSettings?: ProfileReelSettings;
  createdAt: string;
}

export interface CountRanges {
  likeMin: number;
  likeMax: number;
  commentMin: number;
  commentMax: number;
  shareMin: number;
  shareMax: number;
}

export const DEFAULT_COUNT_RANGES: CountRanges = {
  likeMin: 1000,  likeMax: 99000,
  commentMin: 100, commentMax: 20000,
  shareMin: 50,   shareMax: 10000,
};

export interface LayoutTemplate {
  id: string;
  name: string;
  html: string;
  countRanges?: CountRanges;
  /** Design-setting overrides for `var(--name, default)` in the HTML (see utils/templateVars.ts). */
  vars?: Record<string, string>;
  /** Built-ins: hash of the built-in HTML last written, to tell an unedited copy (safe to upgrade) from an edited one. */
  builtinHtmlHash?: string;
  createdAt: string;
}

export interface WritingStyle {
  id: string;
  name: string;
  prompt: string;    // uses {count} and {wordCount} tokens
  wordCount: number;
  createdAt: string;
}

export interface ParagraphQueueItem {
  id: string;
  text: string;
  lineNumber: number;
}
