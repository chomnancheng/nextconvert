import { useEffect, useState, type FormEvent } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/renderer/components/ui/sheet";
import type { Template } from "@/renderer/features/paragraph-tab/types";
import VideoSettingsFields from "@/renderer/components/VideoSettingsFields";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import { useLayoutTemplates, layoutGroup } from "@/renderer/features/paragraph-tab/hooks/useLayoutTemplates";
import { useWritingStyles } from "@/renderer/features/paragraph-tab/hooks/useWritingStyles";
import AccountLayoutPreview from "@/renderer/features/paragraph-tab/components/AccountLayoutPreview";
import { DEFAULT_VIDEO_SETTINGS, qrLinkMissing } from "@/renderer/lib/videoSettings";

export type AccountInput = Omit<Template, "id" | "createdAt" | "postDate">;

const NO_LAYOUT = "__none";
const NO_STYLE = "__none";

/** Last sample post generated for a style on the Writing Styles page, as plain text. */
function styleSampleText(styleId: string): string {
  try {
    const all = JSON.parse(localStorage.getItem("writing-style-samples") ?? "{}") as Record<string, { text?: string }>;
    const html = all[styleId]?.text ?? "";
    return html ? new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() ?? "" : "";
  } catch {
    return "";
  }
}
const LAYOUT_GROUPS = [
  { id: "social", title: "Social posts" },
  { id: "style", title: "Styles" },
  { id: "custom", title: "Your layouts" },
] as const;


interface FormState {
  profileName: string;
  profileImage: string;
  readMoreText: string;
  outputDir: string;
  layoutId: string;
  writingStyleId: string;
  video: VideoProfileSettings;
}

const EMPTY: FormState = {
  profileName: "",
  profileImage: "",
  readMoreText: "Link read more at comment",
  outputDir: "",
  layoutId: "",
  writingStyleId: "",
  video: DEFAULT_VIDEO_SETTINGS,
};

const iconBtn =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background hover:bg-muted";

/** Right-side sheet to create or edit an account (converter profile). */
export default function AccountSheet({
  open,
  account,
  onSave,
  onDelete,
  onClose,
}: {
  open: boolean;
  account: Template | null;
  onSave: (data: AccountInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { templates: layouts } = useLayoutTemplates();
  const { styles } = useWritingStyles();

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setForm(
      account
        ? {
            profileName: account.profileName,
            profileImage: account.profileImage,
            readMoreText: account.readMoreText,
            outputDir: account.outputDir ?? "",
            layoutId: account.layoutId ?? "",
            writingStyleId: account.writingStyleId ?? "",
            video: { ...DEFAULT_VIDEO_SETTINGS, ...account.video },
          }
        : EMPTY,
    );
  }, [open, account]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const valid = form.profileName.trim().length > 0 && !qrLinkMissing(form.video);

  const pickImage = async () => {
    const paths = await window.nativeAPI.openFiles();
    if (paths[0]) set("profileImage", paths[0]);
  };
  const pickFolder = async () => {
    const dir = await window.nativeAPI.pickFolder(form.outputDir || undefined);
    if (dir) set("outputDir", dir);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    onSave({
      name: form.profileName.trim(),
      profileName: form.profileName.trim(),
      profileImage: form.profileImage,
      readMoreText: form.readMoreText,
      outputDir: form.outputDir.trim(),
      layoutId: layouts.some((l) => l.id === form.layoutId) ? form.layoutId : undefined,
      writingStyleId: styles.some((st) => st.id === form.writingStyleId) ? form.writingStyleId : undefined,
      video: form.video,
    });
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-xl">
        <form onSubmit={submit} className="flex h-full flex-col">
          <SheetHeader>
            <SheetTitle>{account ? "Edit account" : "New account"}</SheetTitle>
            <SheetDescription>
              {account ? "Changes apply to the next conversion." : "Name, photo and where its videos are saved."}
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-name">Account name *</Label>
              <Input id="acc-name" required autoFocus value={form.profileName} onChange={(e) => set("profileName", e.target.value)} placeholder="e.g. John Doe" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-image">Photo</Label>
              <div className="flex gap-1.5">
                <Input id="acc-image" readOnly value={form.profileImage} placeholder="No image selected" className="font-mono text-[11px]" />
                {form.profileImage && (
                  <button type="button" className={iconBtn} aria-label="Clear photo" onClick={() => set("profileImage", "")}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button type="button" className={iconBtn} aria-label="Choose photo" onClick={() => void pickImage()}>
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-cta">Call to action</Label>
              <Input id="acc-cta" value={form.readMoreText} onChange={(e) => set("readMoreText", e.target.value)} placeholder="e.g. Link read more at comment" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-layout">Layout</Label>
              <Select
                value={layouts.some((l) => l.id === form.layoutId) ? form.layoutId : NO_LAYOUT}
                onValueChange={(v) => set("layoutId", v === NO_LAYOUT ? "" : v)}
              >
                <SelectTrigger id="acc-layout" className="h-9 text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LAYOUT} className="text-[13px]">No fixed layout</SelectItem>
                  {LAYOUT_GROUPS.map((g) => {
                    const items = layouts.filter((l) => layoutGroup(l) === g.id);
                    if (items.length === 0) return null;
                    return (
                      <SelectGroup key={g.id}>
                        <SelectSeparator />
                        <SelectLabel className="text-[10px] uppercase tracking-wide text-muted-foreground">{g.title}</SelectLabel>
                        {items.map((l) => (
                          <SelectItem key={l.id} value={l.id} className="text-[13px]">{l.name}</SelectItem>
                        ))}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Picked automatically on AI Reels and By Paragraph when you select this account.
              </p>
              {(() => {
                const layout = layouts.find((l) => l.id === form.layoutId);
                return layout ? (
                  <div className="mt-1 h-[256px] w-[144px] overflow-hidden rounded-lg border border-border">
                    <AccountLayoutPreview
                      layout={layout}
                      account={{ profileName: form.profileName || "Account name", profileImage: form.profileImage, readMoreText: form.readMoreText }}
                    />
                  </div>
                ) : null;
              })()}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-style">Writing style</Label>
              <Select
                value={styles.some((st) => st.id === form.writingStyleId) ? form.writingStyleId : NO_STYLE}
                onValueChange={(v) => set("writingStyleId", v === NO_STYLE ? "" : v)}
              >
                <SelectTrigger id="acc-style" className="h-9 text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_STYLE} className="text-[13px]">No fixed writing style</SelectItem>
                  {styles.length > 0 && <SelectSeparator />}
                  {styles.map((st) => (
                    <SelectItem key={st.id} value={st.id} className="text-[13px]">{st.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Picked automatically for AI generation on AI Reels and By Paragraph when you select this account.
              </p>
              {(() => {
                if (!styles.some((st) => st.id === form.writingStyleId)) return null;
                const sample = styleSampleText(form.writingStyleId);
                return (
                  <div className="mt-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed">
                    {sample ? (
                      <p className="line-clamp-5 whitespace-pre-line text-foreground/80">{sample}</p>
                    ) : (
                      <p className="text-muted-foreground">No sample yet — generate one on the Writing Styles page.</p>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-out">Output folder (optional)</Label>
              <div className="flex gap-1.5">
                <Input id="acc-out" value={form.outputDir} onChange={(e) => set("outputDir", e.target.value)} placeholder="Uses Settings → Output when empty" className="font-mono text-[11px]" />
                <button type="button" className={iconBtn} aria-label="Choose output folder" onClick={() => void pickFolder()}>
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                When set, Image to Reels videos for this account save directly in this folder.
              </p>
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-5">
              <div>
                <h3 className="text-[13px] font-semibold">Video defaults</h3>
                <p className="text-[11px] text-muted-foreground">Auto-filled on the Video Converter tab when you select this account.</p>
              </div>
              <VideoSettingsFields value={form.video} onChange={(video) => set("video", video)} />
            </div>
          </div>

          <SheetFooter>
            {onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-destructive">Delete this account?</span>
                  <button type="button" onClick={onDelete} className="rounded-md bg-destructive px-2.5 py-1.5 font-semibold text-destructive-foreground">
                    Yes
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-md border border-border px-2.5 py-1.5">
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="h-8 rounded-md border border-border px-3 text-[13px] hover:bg-muted">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!valid}
                className="h-8 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {account ? "Save changes" : "Create account"}
              </button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
