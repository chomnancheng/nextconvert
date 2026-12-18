export const DEFAULT_VIDEO_SETTINGS: VideoProfileSettings = {
  quality: 75,
  maxHeight: 0,
  mute: false,
  qrEnabled: false,
  qrLink: "",
  qrSeconds: 8,
  caption: "Scan this QR now",
};

export const RESOLUTIONS: { value: number; label: string }[] = [
  { value: 0, label: "Original size" },
  { value: 2160, label: "Up to 4K (2160p)" },
  { value: 1440, label: "Up to 1440p" },
  { value: 1080, label: "Up to 1080p" },
  { value: 720, label: "Up to 720p" },
  { value: 480, label: "Up to 480p" },
];

/** True when the QR end card is on but no usable link was given. */
export function qrLinkMissing(v: VideoProfileSettings): boolean {
  return v.qrEnabled && v.qrLink.trim().length === 0;
}
