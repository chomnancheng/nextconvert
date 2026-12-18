import { useId } from "react";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { Slider } from "@/renderer/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/renderer/components/ui/select";
import { RESOLUTIONS, qrLinkMissing } from "@/renderer/lib/videoSettings";

/** Video conversion settings + QR end card. Used by the Videos tab and by the profile editor (defaults). */
export default function VideoSettingsFields({
  value,
  onChange,
  disabled,
}: {
  value: VideoProfileSettings;
  onChange: (next: VideoProfileSettings) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const set = <K extends keyof VideoProfileSettings>(k: K, v: VideoProfileSettings[K]) => onChange({ ...value, [k]: v });
  const linkMissing = qrLinkMissing(value);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-q`}>Quality — {value.quality}</Label>
          <Slider id={`${id}-q`} min={0} max={100} step={1} value={[value.quality]} onValueChange={([v]) => set("quality", v)} disabled={disabled} />
          <p className="text-[11px] text-muted-foreground">Lower = smaller file, higher = sharper.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-r`}>Resolution</Label>
          <Select value={String(value.maxHeight)} onValueChange={(v) => set("maxHeight", Number(v))} disabled={disabled}>
            <SelectTrigger id={`${id}-r`} className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RESOLUTIONS.map((r) => <SelectItem key={r.value} value={String(r.value)} className="text-xs">{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">Never upscales smaller videos.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-m`}>Audio</Label>
          <label className="flex h-8 items-center gap-2 text-[13px]">
            <input id={`${id}-m`} type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={value.mute} onChange={(e) => set("mute", e.target.checked)} disabled={disabled} />
            Remove sound (mute)
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
        <label className="flex items-center gap-2 text-[13px] font-medium">
          <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={value.qrEnabled} onChange={(e) => set("qrEnabled", e.target.checked)} disabled={disabled} />
          Add a QR code end card
        </label>
        {value.qrEnabled && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <Label htmlFor={`${id}-l`}>Link for the QR code *</Label>
              <Input id={`${id}-l`} value={value.qrLink} onChange={(e) => set("qrLink", e.target.value)} placeholder="https://…" disabled={disabled} aria-invalid={linkMissing} />
              {linkMissing && <p className="text-[11px] text-destructive">Enter the link people should open when they scan.</p>}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-s`}>End card length — {value.qrSeconds}s</Label>
              <Slider id={`${id}-s`} min={3} max={30} step={1} value={[value.qrSeconds]} onValueChange={([v]) => set("qrSeconds", v)} disabled={disabled} />
              <p className="text-[11px] text-muted-foreground">Shown after the video ends (white screen with the QR code, silent).</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-c`}>Caption at the bottom</Label>
              <Input id={`${id}-c`} value={value.caption} onChange={(e) => set("caption", e.target.value)} placeholder="Scan this QR now" disabled={disabled} />
              <p className="text-[11px] text-muted-foreground">Shown over the whole video except the QR end card. Leave empty for none.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
