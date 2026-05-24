import { useMemo, useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import DropZone from "@/renderer/components/DropZone";
import MediaTable from "@/renderer/components/MediaTable";
import ConvertBar from "@/renderer/components/ConvertBar";
import SettingsPanel from "@/renderer/pages/Settings";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { useImageFiles } from "@/renderer/hooks/useImageFiles";
import { useConvert } from "@/renderer/hooks/useConvert";
import { useSettings } from "@/renderer/hooks/useSettings";
import ParagraphTab from "@/renderer/features/paragraph-tab/ParagraphTab";
import { useTemplates } from "@/renderer/features/paragraph-tab/hooks/useTemplates";
import TemplateFormModal from "@/renderer/features/paragraph-tab/components/TemplateFormModal";
import type { Template } from "@/renderer/features/paragraph-tab/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import { FolderOpen, Pencil, Plus } from "lucide-react";

export type ReelStoryMode = "images" | "paragraph";

export default function ImageToReels({ isAdmin = false }: { isAdmin?: boolean }) {
  const { files, addPaths, removeFile, clearFiles } = useImageFiles();
  const { status, fileProgress, outputPaths, errorMessage, run, reset, stop } = useConvert();
  const {
    settings,
    encoders,
    setPreset,
    setCustomSize,
    setDuration,
    setQuality,
    setWatermark,
    setMusic,
    setVideoBg,
    setMetadata,
    setOutputDir,
    setEncoder,
    setPhotoFit,
    setConcurrentJobs,
    reset: resetSettings,
  } = useSettings();

  const [workMode, setWorkMode] = useState<ReelStoryMode>("images");

  // ── Profile ───────────────────────────────────────────────────────────────
  const { templates, loading: templatesLoading, createTemplate, updateTemplate, deleteTemplate } = useTemplates();
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    () => localStorage.getItem("img-profile-id"),
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const openNewModal = useCallback(() => { setEditingTemplate(null); setProfileModalOpen(true); }, []);
  const openEditModal = useCallback((t: Template) => { setEditingTemplate(t); setProfileModalOpen(true); }, []);
  const closeModal = useCallback(() => { setProfileModalOpen(false); setEditingTemplate(null); }, []);

  const handleTemplateSave = useCallback(
    (data: Omit<Template, "id" | "createdAt" | "postDate">) => {
      if (editingTemplate) {
        updateTemplate(editingTemplate.id, data);
      } else {
        const created = createTemplate(data);
        setSelectedTemplateId(created.id);
        localStorage.setItem("img-profile-id", created.id);
      }
      closeModal();
    },
    [editingTemplate, updateTemplate, createTemplate, closeModal],
  );

  const handleTemplateDelete = useCallback(() => {
    if (!editingTemplate) return;
    deleteTemplate(editingTemplate.id);
    if (selectedTemplateId === editingTemplate.id) {
      setSelectedTemplateId(null);
      localStorage.removeItem("img-profile-id");
    }
    closeModal();
  }, [editingTemplate, deleteTemplate, selectedTemplateId, closeModal]);

  const handleBrowseOutputFolder = async () => {
    const dir = await window.electronAPI.pickFolder(selectedTemplate?.outputDir || undefined);
    if (!dir || !selectedTemplate) return;
    updateTemplate(selectedTemplate.id, { outputDir: dir });
  };
  // ─────────────────────────────────────────────────────────────────────────

  const isLocked = status === "running";
  const imagesMode = workMode === "images";

  // Overall progress aggregated from per-item state
  const { overallProgress, currentLabel } = useMemo(() => {
    const vals = Object.values(fileProgress);
    if (vals.length === 0) return { overallProgress: 0, currentLabel: "" };
    const totalPct = vals.reduce(
      (sum, v) => sum + (v.status === "done" ? 100 : v.progress),
      0,
    );
    const doneCount = vals.filter((v) => v.status === "done").length;
    const total = vals.length;
    return {
      overallProgress: Math.round(totalPct / vals.length),
      currentLabel: total > 0 ? `${doneCount}/${total}` : "",
    };
  }, [fileProgress]);

  const [inputSizesById, setInputSizesById] = useState<Record<string, number>>({});

  const handleClearAll = useCallback(() => {
    clearFiles();
    reset();
  }, [clearFiles, reset]);

  useEffect(() => {
    const paths = files.map((f) => f.path).filter(Boolean);
    if (paths.length === 0) {
      setInputSizesById({});
      return;
    }
    let cancelled = false;
    void window.electronAPI.getFileSizes(paths).then((map) => {
      if (cancelled) return;
      setInputSizesById(
        Object.fromEntries(
          files.filter((f) => f.path).map((f) => [f.id, map[f.path] ?? 0]),
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [files]);

  const tableItems = useMemo(
    () =>
      files.map((f) => ({
        id: f.id,
        name: f.name,
        previewUrl: f.previewUrl,
        inputSizeBytes: inputSizesById[f.id],
      })),
    [files, inputSizesById],
  );

  return (
    <div className="flex flex-1 gap-4 overflow-hidden">

      {/* ── Left: mode switch + main area + convert ── */}
      <div className="flex flex-1 flex-col gap-3 overflow-hidden min-w-0">
        <div
          className="inline-flex shrink-0 rounded-lg border border-border p-0.5 bg-muted/50"
          role="group"
          aria-label="Story source mode"
        >
          <button
            type="button"
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              imagesMode
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setWorkMode("images")}
          >
            By Images
          </button>
          {isAdmin && (
            <button
              type="button"
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                !imagesMode
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setWorkMode("paragraph")}
            >
              By Paragraph
            </button>
          )}
        </div>

        {imagesMode ? (
          <>
            <ScrollArea className="flex-1 pr-2">
              <div className="flex flex-col gap-4">

                {/* ── Profile selector ── */}
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">Profile</span>
                  <Select
                    value={selectedTemplateId ?? ""}
                    onValueChange={(v) => { setSelectedTemplateId(v); localStorage.setItem("img-profile-id", v); }}
                    disabled={isLocked || templatesLoading}
                  >
                    <SelectTrigger className="flex-1 h-8 text-xs">
                      <SelectValue placeholder={templatesLoading ? "Loading…" : "Select a profile…"} />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-muted-foreground">
                          No profiles yet — click <strong>New</strong> to create one.
                        </div>
                      ) : (
                        templates.map((t) => (
                          <SelectItem key={t.id} value={t.id} className="text-xs">
                            {t.profileName}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {selectedTemplate && (
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedTemplate)}
                      disabled={isLocked}
                      title="Edit profile"
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5",
                        "text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
                        isLocked && "opacity-50 pointer-events-none",
                      )}
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewModal}
                    disabled={isLocked}
                    title="Add new profile"
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/60 px-2.5",
                      "text-xs font-medium text-primary hover:bg-primary/10 transition-colors",
                      isLocked && "opacity-50 pointer-events-none",
                    )}
                  >
                    <Plus className="h-3 w-3" />
                    New
                  </button>
                </div>

                {/* ── Output folder ── */}
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">Output</span>
                  <input
                    value={selectedTemplate?.outputDir ?? ""}
                    readOnly
                    placeholder={selectedTemplate ? "Uses Settings → Output + /converted/" : "Select a profile first"}
                    className={cn(
                      "flex h-8 flex-1 rounded-md border border-border bg-background px-3 text-xs",
                      "font-mono text-foreground placeholder:text-muted-foreground focus:outline-none",
                      (!selectedTemplate || isLocked) && "opacity-50",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => void handleBrowseOutputFolder()}
                    disabled={!selectedTemplate || isLocked}
                    title="Browse output folder"
                    className={cn(
                      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background",
                      "hover:bg-muted transition-colors",
                      (!selectedTemplate || isLocked) && "opacity-50 pointer-events-none",
                    )}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </button>
                </div>

                <DropZone
                  onPaths={addPaths}
                  hasFiles={files.length > 0}
                  disabled={isLocked}
                />
                <MediaTable
                  items={tableItems}
                  fileProgress={fileProgress}
                  onRemove={removeFile}
                  onClear={handleClearAll}
                  label="images"
                  disabled={isLocked}
                />
              </div>
            </ScrollArea>

            <div className="shrink-0 border-t border-border pt-4">
              <ConvertBar
                fileCount={files.length}
                status={status}
                progress={overallProgress}
                currentLabel={currentLabel}
                outputPaths={outputPaths}
                errorMessage={errorMessage}
                onConvert={() => run(files, "by-images", settings, {
                  outputDirOverride: selectedTemplate?.outputDir?.trim() || undefined,
                })}
                onReset={reset}
                onStop={stop}
              />
            </div>
          </>
        ) : isAdmin ? (
          <ParagraphTab settings={settings} />
        ) : null}
      </div>

      {/* ── Right: settings panel ── */}
      <div className="w-72 shrink-0 border-l border-border pl-4">
        <ScrollArea className="h-full pr-2">
          <SettingsPanel
            settings={settings}
            onPreset={setPreset}
            onDuration={setDuration}
            onQuality={setQuality}
            onWatermark={setWatermark}
            onMusic={setMusic}
            onVideoBg={setVideoBg}
            onMetadata={setMetadata}
            onOutputDir={setOutputDir}
            onEncoder={setEncoder}
            onPhotoFit={setPhotoFit}
            onConcurrentJobs={setConcurrentJobs}
            onCustomSize={setCustomSize}
            onResetDefaults={resetSettings}
            encoderOptions={encoders}
            disabled={isLocked}
          />
        </ScrollArea>
      </div>

      {/* ── Profile modal ── */}
      <TemplateFormModal
        open={profileModalOpen}
        template={editingTemplate}
        onSave={handleTemplateSave}
        onDelete={editingTemplate ? handleTemplateDelete : undefined}
        onClose={closeModal}
        hideImageFields
      />

    </div>
  );
}
