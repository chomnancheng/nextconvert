import { useMemo, useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import DropZone from "@/renderer/components/DropZone";
import MediaTable from "@/renderer/components/MediaTable";
import ConvertBar from "@/renderer/components/ConvertBar";
import SettingsPanel from "@/renderer/pages/Settings";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { useImageFiles } from "@/renderer/hooks/useImageFiles";
import { useConvert } from "@/renderer/hooks/useConvert";
import type { SettingsApi } from "@/renderer/hooks/useSettings";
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
import { FolderOpen, Images, Pencil, Plus, Type } from "lucide-react";
import { useAccountSettings } from "@/renderer/hooks/useAccountSettings";
import { useAppNav } from "@/renderer/lib/appNav";

export type ReelStoryMode = "images" | "paragraph";

export default function ImageToReels({
  isAdmin = false,
  settingsApi,
}: {
  isAdmin?: boolean;
  settingsApi: SettingsApi;
}) {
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
  } = settingsApi;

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

  // The sidebar follows the account of the visible mode (By Images profile, or the one picked in By Paragraph).
  const { page } = useAppNav();
  const [paragraphAccount, setParagraphAccount] = useState<Template | null>(null);
  const accountSettings = useAccountSettings(
    workMode === "images" ? selectedTemplate : paragraphAccount,
    settingsApi,
    page === "reel-stories",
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
    const dir = await window.nativeAPI.pickFolder(selectedTemplate?.outputDir || undefined);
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
    void window.nativeAPI.getFileSizes(paths).then((map) => {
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

  const modeButton = (mode: "images" | "paragraph", label: string, Icon: typeof Images) => {
    const active = mode === "images" ? imagesMode : !imagesMode;
    return (
      <button
        type="button"
        onClick={() => setWorkMode(mode)}
        className={cn(
          "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors",
          active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-1 overflow-hidden">

      {/* ── Left: workspace ── */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-end justify-between gap-4 px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h1 className="text-[17px] font-semibold tracking-tight">Image to Reels</h1>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {imagesMode
                ? "Turn photos into vertical videos — one image, one MP4."
                : "Write a paragraph, render it as a post, export it as a reel."}
            </p>
          </div>
          {isAdmin && (
            <div
              className="inline-flex shrink-0 gap-0.5 rounded-lg bg-foreground/[0.05] p-0.5"
              role="group"
              aria-label="Story source mode"
            >
              {modeButton("images", "By Images", Images)}
              {modeButton("paragraph", "By Paragraph", Type)}
            </div>
          )}
        </div>

        {imagesMode ? (
          <>
            <ScrollArea className="flex-1">
              <div className="flex flex-col gap-4 px-6 pb-6">

                {/* ── Profile + output ── */}
                <div className="panel grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 p-4">
                  <label className="text-[13px] font-medium text-muted-foreground">Profile</label>
                  <div className="flex items-center gap-2">
                    <Select
                      value={selectedTemplateId ?? ""}
                      onValueChange={(v) => { setSelectedTemplateId(v); localStorage.setItem("img-profile-id", v); }}
                      disabled={isLocked || templatesLoading}
                    >
                      <SelectTrigger className="h-8 flex-1 text-[13px]">
                        <SelectValue placeholder={templatesLoading ? "Loading…" : "Select a profile…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-muted-foreground">
                            No profiles yet — click <strong>New</strong> to create one.
                          </div>
                        ) : (
                          templates.map((t) => (
                            <SelectItem key={t.id} value={t.id} className="text-[13px]">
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
                        className="btn-secondary"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openNewModal}
                      disabled={isLocked}
                      title="Add new profile"
                      className="btn-secondary"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New
                    </button>
                  </div>

                  <label className="text-[13px] font-medium text-muted-foreground">Output</label>
                  <div className="flex items-center gap-2">
                    <div
                      className={cn(
                        "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-background px-2.5",
                        (!selectedTemplate || isLocked) && "opacity-50",
                      )}
                    >
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <input
                        value={selectedTemplate?.outputDir ?? ""}
                        readOnly
                        placeholder={selectedTemplate ? "Settings → Output folder + /converted/" : "Select a profile first"}
                        title={selectedTemplate?.outputDir || undefined}
                        className="h-full min-w-0 flex-1 truncate bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleBrowseOutputFolder()}
                      disabled={!selectedTemplate || isLocked}
                      title="Choose output folder"
                      className="btn-secondary"
                    >
                      Choose…
                    </button>
                  </div>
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

            <div className="shrink-0 border-t border-border bg-card/80 px-6 py-3 backdrop-blur">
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
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pb-6">
            <ParagraphTab settings={settings} onAccountChange={setParagraphAccount} />
          </div>
        ) : null}
      </div>

      {/* ── Right: settings panel ── */}
      <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-sidebar">
        <ScrollArea className="h-full">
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
            account={accountSettings}
          />
        </ScrollArea>
      </aside>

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
