/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_NEON_AUTH_URL?: string;
  readonly VITE_NEON_DATA_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

type SizePreset = "reel" | "story" | "square" | "custom";

type PhotoFitMode = "cover" | "contain" | "stretch";

interface ConvertOptions {
  input?: string;
  inputs?: string[];
  /** When true, input is a video background; otherwise a looped still image. */
  inputIsVideo?: boolean;
  /** Still image to overlay centered on a video background. */
  overlayImagePath?: string;
  /** Hex color (e.g. "#000000") for the color wash between video bg and image overlay. */
  overlayColor?: string;
  /** Opacity of the color wash, 0–100. */
  overlayOpacity?: number;
  /** Max size of PNG on B-roll, 50–100 (% of frame). */
  overlayImageMaxPercent?: number;
  /** cover | contain | stretch */
  photoFit?: PhotoFitMode;
  outputNameBase?: string;
  outputPath?: string;
  batchDir?: string;
  preset?: SizePreset;
  customWidth?: number;
  customHeight?: number;
  quality?: number;
  duration?: number;
  imageDuration?: number;
  singleDuration?: number;
  audioPath?: string;
  audioVolume?: number;
  encoder?: "auto" | "cpu" | "nvidia" | "intel" | "amd" | "apple";
  /** Hint for unique output stem (e.g. from post text); main allocates final path. */
  outputSlug?: string;
}

interface ConvertResult {
  ok: boolean;
  outputPath?: string;
  outputSizeBytes?: number;
  error?: string;
}

interface MusicScanResult {
  files: string[];
  count: number;
}

interface MusicSavedFolder extends MusicScanResult {
  folderPath: string;
  enabled: boolean;
}

interface SavedSettings {
  preset: SizePreset;
  customWidth: number;
  customHeight: number;
  duration: number;
  quality: number;
  watermark: {
    enabled: boolean;
    type: "text" | "image";
    text: string;
    imagePath: string;
    position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
    opacity: number;
  };
  music: {
    enabled: boolean;
    folderPath: string;
    volume: number;
  };
  metadata: {
    title: string;
    author: string;
    description: string;
  };
  outputDir: string;
  encoder: "auto" | "cpu" | "nvidia" | "intel" | "amd" | "apple";
  photoFit?: "cover" | "contain" | "stretch";
  concurrentJobs?: number;
  videoBgOverlay?: {
    overlayColor: string;
    overlayOpacity: number;
    overlayImageMaxPercent: number;
  };
}

interface EncoderOption {
  value: string;
  label: string;
}

interface UpdateCheckResult {
  ok: boolean;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion?: string;
  error?: string;
}

interface UpdateDownloadResult {
  ok: boolean;
  filePath?: string;
  latestVersion?: string;
  error?: string;
}

interface TemplateRecord {
  id: string;
  name: string;
  profileImage: string;
  profileName: string;
  postDate?: string;
  readMoreText: string;
  commentLink?: string;
  /** Paragraph tab: optional per-profile output folder (absolute path). */
  outputDir?: string;
  /** Videos tab defaults applied when this profile is selected. */
  video?: VideoProfileSettings;
  createdAt: string;
}

interface VideoProfileSettings {
  quality: number;
  /** 0 = keep source size. */
  maxHeight: number;
  mute: boolean;
  qrEnabled: boolean;
  qrLink: string;
  qrSeconds: number;
  /** Bottom caption on the video (not on the QR end card), e.g. "Scan this QR now". */
  caption: string;
}

interface AiProvider {
  id: "deepseek" | "openai" | "groq" | "custom";
  label: string;
  baseUrl: string;
  defaultBaseUrl: string;
  model: string;
  defaultModel: string;
  keyUrl: string;
  keyPlaceholder: string;
  requiresKey: boolean;
  hasKey: boolean;
  /** Last 4 characters of the saved key (the key itself never reaches the renderer). */
  keyHint: string;
}

interface AiSettings {
  activeProvider: AiProvider["id"];
  /** 0–2 */
  temperature: number;
  providers: AiProvider[];
}

interface AiSettingsPatch {
  activeProvider?: AiProvider["id"];
  temperature?: number;
  providers?: Partial<Record<AiProvider["id"], { baseUrl?: string; model?: string }>>;
}

interface AiChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface AiTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

interface Window {
  nativeAPI: {
    getDeviceId: () => Promise<string>;
    getDeviceName: () => Promise<string>;
    /** Starts a one-shot 127.0.0.1 listener for the OAuth redirect; resolves to its port. */
    authOauthListen: () => Promise<number>;
    /** Fires with the Neon Auth session verifier when the system browser completes OAuth. */
    onOauthVerifier: (cb: (verifier: string) => void) => () => void;
    openFiles: () => Promise<string[]>;
    /** Videos tab: pick video files / a folder; drops are expanded to the videos inside. */
    openVideos: () => Promise<string[]>;
    openVideoFolder: () => Promise<string[]>;
    expandVideoPaths: (paths: string[]) => Promise<string[]>;
    /** Videos tab: re-encode one video to MP4. Progress arrives via onConvertProgress; cancel with cancelConvert. */
    convertVideo: (
      jobId: string,
      options: {
        input: string;
        outputDir?: string;
        quality?: number;
        maxHeight?: number;
        mute?: boolean;
        encoder?: string;
        qrLink?: string;
        qrSeconds?: number;
        captionImage?: string;
      },
    ) => Promise<{ ok: boolean; outputPath?: string; outputSizeBytes?: number; error?: string }>;
    openFolder: () => Promise<string[]>;
    pickFolder: (defaultPath?: string) => Promise<string>;
    /** Drag-and-drop: keeps image paths, expands folders to the images inside (recursive). */
    expandImagePaths: (paths: string[]) => Promise<string[]>;
    convert: (jobId: string, options: ConvertOptions) => Promise<ConvertResult>;
    onConvertProgress: (cb: (jobId: string, percent: number) => void) => () => void;
    showItem: (filePath: string) => Promise<void>;
    openPrivacySettings: () => Promise<void>;
    /** Opens an https URL in the default browser. */
    openUrl: (url: string) => Promise<void>;
    imageToDataUrl: (filePath: string) => Promise<string>;
    getFileSizes: (paths: string[]) => Promise<Record<string, number>>;
    scanMusicFolder: (dir: string) => Promise<MusicScanResult>;
    getSavedMusicFolder: () => Promise<MusicSavedFolder>;
    saveMusicEnabled: (enabled: boolean) => Promise<void>;
    scanVideoBgFolder: (dir: string) => Promise<MusicScanResult>;
    getSavedVideoBgFolder: () => Promise<MusicSavedFolder>;
    saveVideoBgEnabled: (enabled: boolean) => Promise<void>;
    saveOutputDir: (dir: string) => Promise<void>;
    saveGpuEncoder: (encoder: string) => Promise<void>;
    saveAllSettings: (settings: SavedSettings) => Promise<void>;
    resetSettingsDefaults: () => Promise<void>;
    getSavedSettings: () => Promise<SavedSettings>;
    pickMusicTrack: (folderPath: string, minDuration: number) => Promise<string | null>;
    cancelConvert: (jobId: string) => Promise<{ ok: boolean }>;
    listEncoders: () => Promise<EncoderOption[]>;
    checkForUpdates: () => Promise<UpdateCheckResult>;
    downloadLatestUpdate: () => Promise<UpdateDownloadResult>;
    minimizeWindow: () => Promise<void>;
    toggleMaximizeWindow: () => Promise<boolean>;
    isWindowMaximized: () => Promise<boolean>;
    closeWindow: () => Promise<void>;
    getTemplates: () => Promise<TemplateRecord[]>;
    saveTemplates: (templates: TemplateRecord[]) => Promise<void>;
    saveParagraphTempImage: (base64Data: string, filename: string) => Promise<string>;
    cleanupParagraphTemp: () => Promise<void>;
    aiGetSettings: () => Promise<AiSettings>;
    aiSaveSettings: (patch: AiSettingsPatch) => Promise<AiSettings>;
    /** Pass null/empty to remove the saved key. */
    aiSetKey: (providerId: AiProvider["id"], key: string | null) => Promise<AiSettings>;
    aiTest: (providerId: AiProvider["id"]) => Promise<AiTestResult>;
    aiListModels: (providerId: AiProvider["id"]) => Promise<string[]>;
    /** Chat completion with the active provider (or `providerId`). Rejects with a user-facing message. */
    aiChat: (messages: AiChatMessage[], opts?: { temperature?: number; providerId?: AiProvider["id"] }) => Promise<string>;
  };
}
