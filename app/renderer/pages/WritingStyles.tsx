import { useMemo, useState } from "react";
import { Copy, PenLine, Plus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import type { WritingStyle } from "@/renderer/features/paragraph-tab/types";
import { useWritingStyles } from "@/renderer/features/paragraph-tab/hooks/useWritingStyles";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import WritingStyleFormModal from "@/renderer/features/paragraph-tab/components/WritingStyleFormModal";
import WritingStylePreview from "@/renderer/features/paragraph-tab/components/WritingStylePreview";
import type { SettingsApi } from "@/renderer/hooks/useSettings";

const NEW = "__new";
const PAGE_KEY = "writing-styles-page-id";

/** AI writing styles (prompts) used by Reel Stories → By Paragraph and AI Reels: list + full editor. */
export default function WritingStyles({ settingsApi }: { settingsApi: SettingsApi }) {
  const { styles, createStyle, updateStyle, deleteStyle } = useWritingStyles();
  const { templates: accounts } = useTemplates();

  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem(PAGE_KEY));
  const [editorKey, setEditorKey] = useState(0);
  const [draft, setDraft] = useState<Omit<WritingStyle, "id" | "createdAt">>({ name: "", prompt: "", wordCount: 100 });

  const { settings } = settingsApi;
  const dims = useMemo(() => {
    if (settings.preset === "square") return { width: 1080, height: 1080 };
    if (settings.preset === "custom") return { width: settings.customWidth, height: settings.customHeight };
    return { width: 1080, height: 1920 };
  }, [settings.preset, settings.customWidth, settings.customHeight]);

  const creating = selectedId === NEW;
  const selected = creating ? null : styles.find((s) => s.id === selectedId) ?? styles[0] ?? null;

  const select = (id: string) => {
    setSelectedId(id);
    setEditorKey((k) => k + 1);
    if (id !== NEW) localStorage.setItem(PAGE_KEY, id);
  };

  const handleSave = (data: Omit<WritingStyle, "id" | "createdAt">) => {
    if (selected && !creating) updateStyle(selected.id, data);
    else select(createStyle(data).id);
  };

  const handleDelete = () => {
    if (!selected) return;
    deleteStyle(selected.id);
    const samples = JSON.parse(localStorage.getItem("writing-style-samples") ?? "{}") as Record<string, unknown>;
    delete samples[selected.id];
    localStorage.setItem("writing-style-samples", JSON.stringify(samples));
    const next = styles.find((s) => s.id !== selected.id);
    setSelectedId(next?.id ?? null);
    setEditorKey((k) => k + 1);
  };

  const handleDuplicate = () => {
    if (!selected) return;
    select(createStyle({ name: `${selected.name} copy`, prompt: selected.prompt, wordCount: selected.wordCount }).id);
  };

  const usedBy = (id: string) => accounts.filter((a) => a.writingStyleId === id);
  const selectedUsers = selected ? usedBy(selected.id) : [];

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* ── Style list ── */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-5">
          <div>
            <h1 className="text-[17px] font-semibold tracking-tight">Writing styles</h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">How the AI writes each post.</p>
          </div>
          <button type="button" onClick={() => select(NEW)} className="btn-secondary" title="New writing style">
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-1 px-3 pb-5 pt-2">
            {creating && (
              <div className="rounded-md border-2 border-dashed border-primary/60 px-3 py-2 text-[12px] font-medium text-primary">
                New writing style
              </div>
            )}
            {styles.map((s) => {
              const active = !creating && selected?.id === s.id;
              const n = usedBy(s.id).length;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => select(s.id)}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-md px-3 py-2 text-left transition-colors",
                    active ? "bg-primary/10 ring-1 ring-primary" : "hover:bg-muted",
                  )}
                >
                  <span className={cn("truncate text-[13px]", active ? "font-semibold" : "font-medium")}>{s.name}</span>
                  <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>{s.wordCount} words</span>
                    {n > 0 && (
                      <span className="inline-flex items-center gap-1" title={`Mapped to ${n} account${n === 1 ? "" : "s"}`}>
                        <Users className="h-3 w-3" />
                        {n}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </aside>

      {/* ── Editor ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {selected || creating ? (
          <>
            {selectedUsers.length > 0 && (
              <div className="shrink-0 border-b border-border bg-muted/40 px-5 py-2 text-[11px] text-muted-foreground">
                Used by {selectedUsers.map((a) => a.profileName || a.name).join(", ")} — set in Accounts.
              </div>
            )}
            <div className="flex min-h-0 flex-1">
              <div className="min-w-0 flex-1">
              <WritingStyleFormModal
                key={`${creating ? NEW : selected?.id}-${editorKey}`}
                inline
                open
                style={creating ? null : selected}
                onSave={handleSave}
                onDelete={selected && !creating ? handleDelete : undefined}
                onClose={() => setEditorKey((k) => k + 1)}
                onDraftChange={setDraft}
                footerExtra={
                  selected && !creating ? (
                    <button
                      type="button"
                      onClick={handleDuplicate}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </button>
                  ) : null
                }
              />
              </div>
              <WritingStylePreview styleId={creating ? null : selected?.id ?? null} draft={draft} dims={dims} />
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
            <PenLine className="h-8 w-8" />
            No writing styles yet.
            <button type="button" onClick={() => select(NEW)} className="btn-secondary">
              <Plus className="h-3.5 w-3.5" />
              New writing style
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
