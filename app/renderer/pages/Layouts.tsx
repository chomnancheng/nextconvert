import { useEffect, useMemo, useState } from "react";
import { Copy, LayoutTemplate as LayoutIcon, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import type { SettingsApi } from "@/renderer/hooks/useSettings";
import type { LayoutTemplate } from "@/renderer/features/paragraph-tab/types";
import { useLayoutTemplates, layoutGroup, isBuiltinLayout, STORY_CARD_HTML } from "@/renderer/features/paragraph-tab/hooks/useLayoutTemplates";
import ResetLayoutButton from "@/renderer/features/paragraph-tab/components/ResetLayoutButton";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import LayoutTemplateFormModal from "@/renderer/features/paragraph-tab/components/LayoutTemplateFormModal";
import LayoutPreview from "@/renderer/features/paragraph-tab/components/LayoutPreview";
import { loadProfileImage, makeTemplateValues, type TemplateValues } from "@/renderer/features/paragraph-tab/utils/renderHtmlTemplate";

const NEW = "__new";
const GROUPS = [
  { id: "social", title: "Social posts" },
  { id: "style", title: "Styles" },
  { id: "custom", title: "Your layouts" },
] as const;
const THUMB_TEXT =
  '<span style="font-weight:bold;">Small habits, big change.</span> Wake up ten minutes earlier tomorrow and spend them doing nothing but breathing.';

function presetDims(s: SettingsApi["settings"]): { width: number; height: number } {
  if (s.preset === "square") return { width: 1080, height: 1080 };
  if (s.preset === "custom") return { width: s.customWidth, height: s.customHeight };
  return { width: 1080, height: 1920 };
}

/** Layouts used by Reel Stories → By Paragraph and AI Reels: list with thumbnails + full editor. */
export default function Layouts({ settingsApi }: { settingsApi: SettingsApi }) {
  const { templates, createTemplate, updateTemplate, deleteTemplate, resetTemplate } = useLayoutTemplates();
  const { templates: profiles } = useTemplates();

  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem("layouts-page-id"));
  const [editorKey, setEditorKey] = useState(0);
  const [profileId, setProfileId] = useState<string | null>(() => localStorage.getItem("layouts-preview-profile"));
  const [profileImage, setProfileImage] = useState("");

  const selected = selectedId === NEW ? null : templates.find((t) => t.id === selectedId) ?? templates[0] ?? null;
  const creating = selectedId === NEW;
  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0] ?? null;

  const { settings } = settingsApi;
  const dims = useMemo(() => presetDims(settings), [settings]);
  const overVideo = settings.videoBg.enabled && settings.videoBg.files.length > 0;

  useEffect(() => {
    let cancelled = false;
    void loadProfileImage(profile).then((src) => !cancelled && setProfileImage(src));
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const select = (id: string) => {
    setSelectedId(id);
    setEditorKey((k) => k + 1);
    if (id !== NEW) localStorage.setItem("layouts-page-id", id);
  };

  const handleSave = (data: Omit<LayoutTemplate, "id" | "createdAt">) => {
    if (selected && !creating) {
      updateTemplate(selected.id, data);
    } else {
      select(createTemplate(data).id);
    }
  };

  const handleDelete = () => {
    if (!selected) return;
    deleteTemplate(selected.id);
    const next = templates.find((t) => t.id !== selected.id);
    setSelectedId(next?.id ?? null);
    setEditorKey((k) => k + 1);
  };

  const handleDuplicate = () => {
    if (!selected) return;
    const copy = createTemplate({
      name: `${selected.name} copy`,
      html: selected.html,
      countRanges: selected.countRanges,
      vars: selected.vars,
    });
    select(copy.id);
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* ── Layout list ── */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-5">
          <div>
            <h1 className="text-[17px] font-semibold tracking-tight">Layouts</h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">How each post looks in the video.</p>
          </div>
          <button type="button" onClick={() => select(NEW)} className="btn-secondary" title="New layout">
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <div className="shrink-0 px-4 pb-3">
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Preview with profile</label>
          <Select
            value={profile?.id ?? ""}
            onValueChange={(v) => {
              setProfileId(v);
              localStorage.setItem("layouts-preview-profile", v);
            }}
          >
            <SelectTrigger className="h-8 text-[12px]">
              <SelectValue placeholder="Sample profile" />
            </SelectTrigger>
            <SelectContent>
              {profiles.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-[12px]">
                  {p.profileName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 px-4 pb-5">
            {GROUPS.map((g) => {
              const items = templates.filter((t) => layoutGroup(t) === g.id);
              if (items.length === 0 && !(g.id === "custom" && creating)) return null;
              return (
                <section key={g.id} className="flex flex-col gap-2">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {items.map((t) => (
                      <LayoutThumb
                        key={t.id}
                        layout={t}
                        active={!creating && selected?.id === t.id}
                        onClick={() => select(t.id)}
                        values={makeTemplateValues(t, profile, profileImage, THUMB_TEXT)}
                        dims={dims}
                        overVideo={overVideo}
                      />
                    ))}
                    {g.id === "custom" && creating && (
                      <div className="flex aspect-[9/16] items-center justify-center rounded-lg border-2 border-dashed border-primary/60 text-[11px] font-medium text-primary">
                        New layout
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </ScrollArea>
      </aside>

      {/* ── Editor ── */}
      <div className="min-w-0 flex-1">
        {selected || creating ? (
          <LayoutTemplateFormModal
            key={`${creating ? NEW : selected?.id}-${editorKey}`}
            inline
            open
            template={creating ? null : selected}
            defaultHtml={STORY_CARD_HTML}
            previewProfile={profile}
            dims={dims}
            defaultOverVideo={overVideo}
            onSave={handleSave}
            onDelete={selected && !creating && !isBuiltinLayout(selected) ? handleDelete : undefined}
            onClose={() => setEditorKey((k) => k + 1)}
            footerExtra={
              selected && !creating ? (
                <>
                {isBuiltinLayout(selected) && (
                  <ResetLayoutButton
                    onReset={() => {
                      resetTemplate(selected.id);
                      setEditorKey((k) => k + 1);
                    }}
                  />
                )}
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
                </>
              ) : null
            }
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
            <LayoutIcon className="h-8 w-8" />
            No layouts yet.
            <button type="button" onClick={() => select(NEW)} className="btn-secondary">
              <Plus className="h-3.5 w-3.5" />
              New layout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function LayoutThumb({
  layout,
  active,
  onClick,
  values,
  dims,
  overVideo,
}: {
  layout: LayoutTemplate;
  active: boolean;
  onClick: () => void;
  values: TemplateValues;
  dims: { width: number; height: number };
  overVideo: boolean;
}) {
  // Fixed per thumbnail so random dates / counts don't change on every render.
  const [stableValues] = useState(values);
  const shownValues = useMemo(
    () => ({ ...stableValues, profileName: values.profileName, profileImage: values.profileImage, readMoreText: values.readMoreText }),
    [stableValues, values.profileName, values.profileImage, values.readMoreText],
  );
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex flex-col gap-1.5 rounded-lg p-1 text-left transition-colors",
        active ? "bg-primary/10 ring-2 ring-primary" : "hover:bg-muted",
      )}
    >
      <div className="aspect-[9/16] w-full">
        <LayoutPreview html={layout.html} vars={layout.vars} values={shownValues} dims={dims} overVideo={overVideo} />
      </div>
      <span className={cn("truncate px-0.5 text-[11px]", active ? "font-semibold text-foreground" : "text-muted-foreground")}>
        {layout.name}
      </span>
    </button>
  );
}
