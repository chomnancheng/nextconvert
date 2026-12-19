import { useState, useCallback, useEffect, useRef } from "react";
import { Loader2, Sparkles, AlertCircle, Pencil, Plus, Settings2, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import type { WritingStyle } from "../types";
import { useWritingStyles } from "../hooks/useWritingStyles";
import WritingStyleFormModal from "./WritingStyleFormModal";
import { countWordsInPost, isQueueablePost } from "../utils/postValidation";
import { useAiSettings } from "@/renderer/hooks/useAiSettings";
import { useAppNav } from "@/renderer/lib/appNav";

interface AIGeneratePanelProps {
  onGenerate: (posts: string[]) => void;
  disabled?: boolean;
  /** Show a "Topic" field; its text steers every generated post. */
  withTopic?: boolean;
  /** Show a post-length picker that overrides the writing style's word count. */
  withLength?: boolean;
  /** Selected account: its mapped writing style is picked when the account (or its mapping) changes. */
  account?: { id: string; writingStyleId?: string } | null;
}

export const POST_LENGTHS = [
  { id: "short", label: "Short", words: 60 },
  { id: "medium", label: "Medium", words: 100 },
  { id: "long", label: "Long", words: 140 },
  { id: "xl", label: "Very long", words: 180 },
] as const;
type PostLengthId = (typeof POST_LENGTHS)[number]["id"];
const DEFAULT_POST_LENGTH: PostLengthId = "long";

/** Words per request; bigger batches risk the provider's output limit cutting the last post off. */
const WORDS_PER_REQUEST = 1600;

const SYSTEM_PROMPT =
  "You are a viral Facebook post writer. Write exactly the requested number of posts. " +
  "Separate each post with one blank line. " +
  "Use HTML span tags for emphasis exactly as specified. " +
  "Respect the requested maximum word count for every post. " +
  "Never output a placeholder instead of a post (no line that is only dashes, underscores, or punctuation). " +
  "Return ONLY the posts — no numbering, no labels, no preamble.";

function trimTextToWordLimit(text: string, remaining: { value: number }): string {
  const tokens = text.match(/\s+|\S+/g) ?? [];
  let out = "";

  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      if (out && remaining.value > 0) out += token;
      continue;
    }

    if (remaining.value <= 0) break;
    out += token;
    remaining.value -= 1;
  }

  return out.trimEnd();
}

function trimNodeToWordLimit(node: Node, remaining: { value: number }): void {
  if (node.nodeType === Node.TEXT_NODE) {
    node.textContent = trimTextToWordLimit(node.textContent ?? "", remaining);
    return;
  }

  for (const child of Array.from(node.childNodes)) {
    if (remaining.value <= 0) {
      child.remove();
      continue;
    }
    trimNodeToWordLimit(child, remaining);
  }
}

function enforceWordLimit(html: string, maxWords: number): string {
  const limit = Math.max(1, Math.floor(maxWords));
  if (countWordsInPost(html) <= limit) return html.trim();

  const template = document.createElement("template");
  template.innerHTML = html.trim();
  trimNodeToWordLimit(template.content, { value: limit });
  return template.innerHTML.trim();
}

/** One request for `count` posts with the provider configured in Settings → AI (runs in the backend). */
async function requestPosts(
  style: Pick<WritingStyle, "prompt" | "wordCount">,
  count: number,
  topic: string,
  targetWords: number | null,
): Promise<string[]> {
  const wordLimit = Math.max(1, Math.floor(targetWords ?? style.wordCount));
  const topicLine = topic.trim()
    ? `\n\nTopic: ${topic.trim()}\nEvery post must be about this topic, and each post must take a different angle on it.`
    : "";
  let stylePrompt = style.prompt;
  let lengthLine = `\n\nHard limit: each post must be ${wordLimit} words or fewer. Do not exceed this word count.`;
  if (targetWords) {
    // The chosen length wins over a style's fixed sentence count ("4-6 sentences").
    stylePrompt = stylePrompt.replace(/\b\d+\s*[-–]\s*\d+\s+sentences\b/gi, "as many sentences as the story needs");
    const min = Math.round(wordLimit * 0.8);
    lengthLine =
      `\n\nLength: every post must be between ${min} and ${wordLimit} words. ` +
      `Write a full, detailed story with vivid specifics, building tension through the middle — never shorter than ${min} words, never longer than ${wordLimit}.`;
  }
  const userPrompt = stylePrompt
    .replace(/\{count\}/g, String(count))
    .replace(/\{wordCount\}/g, String(wordLimit)) +
    topicLine +
    lengthLine;

  const content = await window.nativeAPI.aiChat([
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt },
  ]);

  return content
    .split(/\n{2,}/)
    .map((p) => p.replace(/^\d+[.)]\s*/, "").trim())
    .map((p) => enforceWordLimit(p, wordLimit))
    .filter((p) => isQueueablePost(p));
}

/** Splits long requests into parallel batches so no single reply gets cut off. */
export async function callAI(
  style: Pick<WritingStyle, "prompt" | "wordCount">,
  count: number,
  topic = "",
  targetWords: number | null = null,
): Promise<string[]> {
  const words = targetWords ?? style.wordCount;
  const perBatch = Math.max(1, Math.floor(WORDS_PER_REQUEST / Math.max(1, words)));
  const sizes: number[] = [];
  for (let left = count; left > 0; left -= perBatch) sizes.push(Math.min(perBatch, left));
  const batches = await Promise.all(sizes.map((n) => requestPosts(style, n, topic, targetWords)));
  return batches.flat().slice(0, count);
}

// ── Component ─────────────────────────────────────────────────────────────

const inputCls =
  "flex h-8 w-full rounded-md border border-border bg-background px-3 text-xs " +
  "text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export default function AIGeneratePanel({
  onGenerate,
  disabled,
  withTopic = false,
  withLength = false,
  account = null,
}: AIGeneratePanelProps) {
  const [lengthId, setLengthId] = useState<PostLengthId>(() => {
    const saved = localStorage.getItem("ai-reels-length");
    return POST_LENGTHS.some((l) => l.id === saved) ? (saved as PostLengthId) : DEFAULT_POST_LENGTH;
  });
  const targetWords = withLength ? POST_LENGTHS.find((l) => l.id === lengthId)!.words : null;
  const [topic, setTopic] = useState(() => (withTopic ? localStorage.getItem("ai-reels-topic") ?? "" : ""));
  const { styles, createStyle, updateStyle, deleteStyle } = useWritingStyles();

  const { active, activeReady } = useAiSettings();
  const { openSettings, go } = useAppNav();
  const [count, setCount] = useState(() => Number(localStorage.getItem("ai-count") || "5"));

  // Selected style — persist by ID; fall back to first style
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(
    () => localStorage.getItem("ai-skill"),
  );
  const selectedStyle = styles.find((s) => s.id === selectedStyleId) ?? styles[0] ?? null;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // An account mapped to a writing style switches to it when the account is picked (or its mapping changes).
  // The style can still be changed by hand afterwards.
  const appliedAccountStyle = useRef<string | null>(null);
  const accountStyleId = account?.writingStyleId;
  useEffect(() => {
    const key = account ? `${account.id}:${accountStyleId ?? ""}` : null;
    if (key === appliedAccountStyle.current) return;
    if (!accountStyleId) {
      appliedAccountStyle.current = key;
      return;
    }
    if (!styles.some((s) => s.id === accountStyleId)) return; // style deleted
    appliedAccountStyle.current = key;
    setSelectedStyleId(accountStyleId);
    localStorage.setItem("ai-skill", accountStyleId);
  }, [account, accountStyleId, styles]);

  // Style modal
  const [styleModalOpen, setStyleModalOpen] = useState(false);
  const [editingStyle, setEditingStyle] = useState<WritingStyle | null>(null);

  const handleStyleSelect = useCallback((id: string) => {
    setSelectedStyleId(id);
    localStorage.setItem("ai-skill", id);
  }, []);

  const handleStyleSave = useCallback(
    (data: Omit<WritingStyle, "id" | "createdAt">) => {
      if (editingStyle) {
        updateStyle(editingStyle.id, data);
      } else {
        const created = createStyle(data);
        handleStyleSelect(created.id);
      }
      setStyleModalOpen(false);
      setEditingStyle(null);
    },
    [editingStyle, updateStyle, createStyle, handleStyleSelect],
  );

  const handleStyleDelete = useCallback(() => {
    if (!editingStyle) return;
    deleteStyle(editingStyle.id);
    if (selectedStyleId === editingStyle.id) {
      const remaining = styles.filter((s) => s.id !== editingStyle.id);
      const next = remaining[0] ?? null;
      setSelectedStyleId(next?.id ?? null);
      if (next) localStorage.setItem("ai-skill", next.id);
      else localStorage.removeItem("ai-skill");
    }
    setStyleModalOpen(false);
    setEditingStyle(null);
  }, [editingStyle, deleteStyle, selectedStyleId, styles]);

  const handleGenerate = useCallback(async () => {
    if (!activeReady)   { setError("Finish setting up your AI provider in Settings → AI."); return; }
    if (!selectedStyle) { setError("Select a writing style."); return; }
    setError(null);
    setLoading(true);
    try {
      const posts = await callAI(selectedStyle, count, withTopic ? topic : "", targetWords);
      if (posts.length === 0) throw new Error("No posts returned — try again.");
      onGenerate(posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [activeReady, selectedStyle, count, onGenerate, withTopic, topic, targetWords]);

  const isLocked = disabled || loading;

  return (
    <div className="flex flex-col gap-5">

      {/* ── Provider (configured in Settings → AI) ── */}
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border px-3 py-2.5",
          activeReady ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/[0.06]",
        )}
      >
        <Sparkles className={cn("h-4 w-4 shrink-0", activeReady ? "text-primary" : "text-amber-600")} />
        <div className="min-w-0 flex-1">
          {active ? (
            activeReady ? (
              <p className="truncate text-xs">
                Using <span className="font-medium">{active.label}</span>
                <span className="text-muted-foreground"> · {active.model}</span>
              </p>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                {active.label} isn&apos;t set up yet — add an API key and model to generate posts.
              </p>
            )
          ) : (
            <p className="text-xs text-muted-foreground">Loading AI settings…</p>
          )}
        </div>
        <button type="button" onClick={() => openSettings("ai")} className="btn-secondary h-7 px-2.5 text-xs">
          <Settings2 className="h-3.5 w-3.5" />
          {activeReady ? "Change" : "Set up"}
        </button>
      </div>

      {/* ── Writing style + count + generate ── */}
      <div className="flex flex-col gap-3">
      {withTopic && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ai-topic" className="text-xs font-medium text-foreground/70">
            Topic <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id="ai-topic"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              localStorage.setItem("ai-reels-topic", e.target.value);
            }}
            placeholder="e.g. Morning habits that change your life"
            rows={2}
            disabled={isLocked}
            className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
          />
        </div>
      )}
      {/* Writing style + count */}
      <div className="flex items-end gap-3">
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-foreground/70">Writing style</label>
          {accountStyleId && accountStyleId === selectedStyle?.id && (
            <span
              className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
              title="Set in Accounts for this account"
            >
              Account's style
            </span>
          )}
          <button
            type="button"
            onClick={() => go("writing-styles")}
            className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
          >
            <PenLine className="h-3 w-3" />
            Manage styles
          </button>
        </div>
        <div className="flex gap-1.5">
          <Select
            value={selectedStyle?.id ?? ""}
            onValueChange={handleStyleSelect}
            disabled={isLocked}
          >
            <SelectTrigger className="h-8 w-48 text-xs">
              <SelectValue placeholder="Select a style…" />
            </SelectTrigger>
            <SelectContent>
              {styles.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedStyle && (
            <button
              type="button"
              onClick={() => { setEditingStyle(selectedStyle); setStyleModalOpen(true); }}
              disabled={isLocked}
              title="Edit style"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50"
            >
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          )}

          <button
            type="button"
            onClick={() => { setEditingStyle(null); setStyleModalOpen(true); }}
            disabled={isLocked}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/60 px-2.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
          >
            <Plus className="h-3 w-3" />
            New
          </button>
        </div>
      </div>

      <div className="flex w-20 shrink-0 flex-col gap-1.5">
        <label className="text-xs font-medium text-foreground/70">Count</label>
        <input
          type="number"
          min={1}
          max={20}
          value={count}
          onChange={(e) => {
            const v = Math.min(20, Math.max(1, Number(e.target.value) || 1));
            setCount(v);
            localStorage.setItem("ai-count", String(v));
          }}
          disabled={isLocked}
          className={inputCls}
        />
      </div>
      </div>

      {/* Post length */}
      {withLength ? (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-foreground/70">Post length</label>
          <div className="inline-flex self-start rounded-lg border border-border bg-muted/50 p-0.5" role="group" aria-label="Post length">
            {POST_LENGTHS.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={isLocked}
                aria-pressed={lengthId === l.id}
                onClick={() => {
                  setLengthId(l.id);
                  localStorage.setItem("ai-reels-length", l.id);
                }}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                  lengthId === l.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground">
            About {Math.round(targetWords! * 0.8)}–{targetWords} words per post · long posts shrink to fit the layout
          </p>
        </div>
      ) : (
        selectedStyle && (
          <p className="text-[10px] text-muted-foreground">
            Max {selectedStyle.wordCount} words per post
          </p>
        )
      )}

      {/* Generate button */}
      <button
        type="button"
        onClick={!isLocked ? () => void handleGenerate() : undefined}
        disabled={isLocked || !activeReady || !selectedStyle}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors",
          "border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isLocked || !activeReady || !selectedStyle
            ? "cursor-not-allowed border-border bg-muted text-muted-foreground opacity-70"
            : "cursor-pointer border-violet-500/60 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20",
        )}
      >
        {loading
          ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
          : <Sparkles className="h-3.5 w-3.5" />}
        {loading ? "Generating…" : withTopic ? "Generate Scripts" : "Generate Posts"}
      </button>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="text-xs text-destructive leading-relaxed">{error}</p>
        </div>
      )}
      </div>

      {/* Writing style modal */}
      <WritingStyleFormModal
        open={styleModalOpen}
        style={editingStyle}
        onSave={handleStyleSave}
        onDelete={editingStyle ? handleStyleDelete : undefined}
        onClose={() => { setStyleModalOpen(false); setEditingStyle(null); }}
      />
    </div>
  );
}
