import { useEffect, useId, useState, type ReactNode } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/renderer/components/ui/input";
import { Slider } from "@/renderer/components/ui/slider";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { useAiSettings } from "@/renderer/hooks/useAiSettings";

/** App-level settings (title bar ⚙). Reel/encoding settings stay in the Reel Stories sidebar. */
export default function AppSettings() {
  return (
    <ScrollArea className="h-full flex-1">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-8 pb-16 pt-8">
        <header>
          <h1 className="text-[20px] font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            App-wide preferences. Video output and encoding live in the Reel Stories sidebar.
          </p>
        </header>
        <AiSection />
      </div>
    </ScrollArea>
  );
}

// ── AI ──────────────────────────────────────────────────────────────────────

const PROVIDER_BADGE: Record<AiProvider["id"], { bg: string; text: string }> = {
  deepseek: { bg: "bg-[#4d6bfe]", text: "DS" },
  openai: { bg: "bg-[#0f0f0f] dark:bg-[#2b2b2b]", text: "AI" },
  groq: { bg: "bg-[#f55036]", text: "GQ" },
  custom: { bg: "bg-zinc-500", text: "{ }" },
};

function providerStatus(p: AiProvider): { ready: boolean; label: string } {
  if (!p.baseUrl) return { ready: false, label: "Not set up" };
  if (p.requiresKey && !p.hasKey) return { ready: false, label: "Needs API key" };
  if (!p.model) return { ready: false, label: "Needs model" };
  return { ready: true, label: "Ready" };
}

function AiSection() {
  const { settings, save } = useAiSettings();

  if (!settings) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading AI settings…
      </div>
    );
  }

  const active = settings.providers.find((p) => p.id === settings.activeProvider) ?? settings.providers[0]!;

  return (
    <section className="flex flex-col gap-5">
      <SectionHeading
        icon={<Sparkles className="h-4 w-4" />}
        title="AI content generation"
        description="Used by By Paragraph → AI Generate to write posts. Works with any OpenAI-compatible API."
      />

      {/* Provider picker */}
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="AI provider">
        {settings.providers.map((p) => {
          const selected = p.id === active.id;
          const status = providerStatus(p);
          const badge = PROVIDER_BADGE[p.id];
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => void save({ activeProvider: p.id })}
              className={cn(
                "flex items-center gap-3 rounded-lg border bg-card p-3 text-left shadow-xs transition-all",
                selected
                  ? "border-primary ring-[3px] ring-primary/15"
                  : "border-border hover:border-foreground/20",
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white",
                  badge.bg,
                )}
              >
                {badge.text}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{p.label}</div>
                <div className="truncate text-xs text-muted-foreground">{p.model || "No model set"}</div>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                  status.ready ? "bg-success/10 text-success" : "bg-foreground/[0.06] text-muted-foreground",
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", status.ready ? "bg-success" : "bg-muted-foreground/60")} />
                {status.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active provider configuration */}
      <ProviderConfig key={active.id} provider={active} />

      {/* Generation */}
      <div className="panel flex flex-col gap-4 p-5">
        <div>
          <h3 className="text-[13px] font-semibold">Creativity</h3>
          <p className="text-xs text-muted-foreground">
            Lower is more predictable, higher is more varied. Applies to every provider.
          </p>
        </div>
        <TemperatureSlider value={settings.temperature} onCommit={(t) => void save({ temperature: t })} />
      </div>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" />
        API keys are saved in NextConvert's settings file on this computer. They are only sent to the provider you
        choose and are never shown again after saving.
      </p>
    </section>
  );
}

function ProviderConfig({ provider: p }: { provider: AiProvider }) {
  const { save, setKey } = useAiSettings();
  const modelListId = useId();

  const [keyDraft, setKeyDraft] = useState("");
  const [editingKey, setEditingKey] = useState(!p.hasKey);
  const [model, setModel] = useState(p.model);
  const [baseUrl, setBaseUrl] = useState(p.baseUrl);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState<"key" | "models" | "test" | null>(null);
  const [test, setTest] = useState<AiTestResult | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Re-sync drafts when the backend value changes (e.g. after reset).
  useEffect(() => setModel(p.model), [p.model]);
  useEffect(() => setBaseUrl(p.baseUrl), [p.baseUrl]);
  useEffect(() => setEditingKey(!p.hasKey), [p.hasKey]);

  const saveField = (field: "model" | "baseUrl", value: string) => {
    if (value.trim() === (field === "model" ? p.model : p.baseUrl)) return;
    setTest(null);
    void save({ providers: { [p.id]: { [field]: value.trim() } } });
  };

  const saveKey = async () => {
    if (!keyDraft.trim()) return;
    setBusy("key");
    try {
      await setKey(p.id, keyDraft);
      setKeyDraft("");
      setTest(null);
    } finally {
      setBusy(null);
    }
  };

  const removeKey = async () => {
    setBusy("key");
    try {
      await setKey(p.id, null);
      setTest(null);
    } finally {
      setBusy(null);
    }
  };

  const loadModels = async () => {
    setBusy("models");
    setModelsError(null);
    try {
      const list = await window.nativeAPI.aiListModels(p.id);
      setModels(list);
      if (list.length === 0) setModelsError("The provider returned no models.");
    } catch (e) {
      setModelsError(String(e));
    } finally {
      setBusy(null);
    }
  };

  const runTest = async () => {
    setBusy("test");
    setTest(null);
    try {
      setTest(await window.nativeAPI.aiTest(p.id));
    } finally {
      setBusy(null);
    }
  };

  const canTest = !!p.baseUrl && !!p.model && (!p.requiresKey || p.hasKey);

  return (
    <div className="panel divide-y divide-border">
      {/* API key */}
      <Row
        label="API key"
        hint={
          p.keyUrl ? (
            <button
              type="button"
              onClick={() => void window.nativeAPI.openUrl(p.keyUrl)}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Get a {p.label} key <ExternalLink className="h-3 w-3" />
            </button>
          ) : (
            "Leave empty for local servers like Ollama or LM Studio."
          )
        }
      >
        {p.hasKey && !editingKey ? (
          <div className="flex items-center gap-2">
            <div className="flex h-8 flex-1 items-center gap-2 rounded-md border border-input bg-muted/50 px-2.5 text-[13px]">
              <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="font-mono tracking-wider text-muted-foreground">••••••••{p.keyHint}</span>
              <span className="ml-auto inline-flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Saved
              </span>
            </div>
            <button type="button" className="btn-secondary" onClick={() => setEditingKey(true)}>
              Replace
            </button>
            <button
              type="button"
              className="btn-ghost hover:text-destructive"
              disabled={busy === "key"}
              onClick={() => void removeKey()}
            >
              Remove
            </button>
          </div>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveKey();
            }}
          >
            <Input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder={p.keyPlaceholder}
              className="flex-1 font-mono"
              autoFocus={p.hasKey}
            />
            <button type="submit" className="btn-primary" disabled={!keyDraft.trim() || busy === "key"}>
              {busy === "key" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save key
            </button>
            {p.hasKey && (
              <button type="button" className="btn-ghost" onClick={() => { setEditingKey(false); setKeyDraft(""); }}>
                Cancel
              </button>
            )}
          </form>
        )}
      </Row>

      {/* Model */}
      <Row
        label="Model"
        hint={
          modelsError ? (
            <span className="text-destructive">{modelsError}</span>
          ) : models.length > 0 ? (
            `${models.length} models available — start typing to pick one.`
          ) : p.id === "deepseek" ? (
            "deepseek-chat is fast and cheap; deepseek-reasoner thinks longer before answering."
          ) : (
            "Any model ID your provider supports."
          )
        }
      >
        <div className="flex items-center gap-2">
          <Input
            list={modelListId}
            value={model}
            spellCheck={false}
            onChange={(e) => setModel(e.target.value)}
            onBlur={() => saveField("model", model)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            placeholder={p.defaultModel || "model-id"}
            className="flex-1 font-mono"
          />
          <datalist id={modelListId}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadModels()}
            disabled={busy === "models" || !p.baseUrl || (p.requiresKey && !p.hasKey)}
            title="Fetch the model list from the provider"
          >
            {busy === "models" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Load models
          </button>
          {p.defaultModel && p.model !== p.defaultModel && (
            <ResetButton title={`Reset to ${p.defaultModel}`} onClick={() => saveField("model", "")} />
          )}
        </div>
      </Row>

      {/* Base URL */}
      <Row
        label="Base URL"
        hint={p.id === "custom" ? "e.g. http://localhost:11434/v1 (Ollama) or https://openrouter.ai/api/v1" : "Change only if you use a proxy or regional endpoint."}
      >
        <div className="flex items-center gap-2">
          <Input
            value={baseUrl}
            spellCheck={false}
            onChange={(e) => setBaseUrl(e.target.value)}
            onBlur={() => saveField("baseUrl", baseUrl)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            placeholder={p.defaultBaseUrl || "https://…/v1"}
            className="flex-1 font-mono"
          />
          {p.defaultBaseUrl && p.baseUrl !== p.defaultBaseUrl && (
            <ResetButton title="Reset to default URL" onClick={() => saveField("baseUrl", "")} />
          )}
        </div>
      </Row>

      {/* Test */}
      <div className="flex items-center gap-3 px-5 py-4">
        <button type="button" className="btn-secondary" disabled={!canTest || busy === "test"} onClick={() => void runTest()}>
          {busy === "test" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          Test connection
        </button>
        {test ? (
          <p
            className={cn(
              "flex min-w-0 items-start gap-1.5 text-xs",
              test.ok ? "text-success" : "text-destructive",
            )}
          >
            {test.ok ? <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />}
            <span className="selectable">{test.message}</span>
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {canTest ? "Sends a one-word request to check your key and model." : "Add a key and model to test."}
          </p>
        )}
      </div>
    </div>
  );
}

function TemperatureSlider({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const label = draft < 0.5 ? "Precise" : draft <= 1.1 ? "Balanced" : "Creative";
  return (
    <div className="flex items-center gap-4">
      <span className="w-14 text-xs text-muted-foreground">Precise</span>
      <Slider
        className="flex-1"
        min={0}
        max={2}
        step={0.05}
        value={[draft]}
        onValueChange={([v]) => setDraft(v ?? 0)}
        onValueCommit={([v]) => onCommit(v ?? 0)}
      />
      <span className="w-14 text-right text-xs text-muted-foreground">Creative</span>
      <span className="w-24 rounded-md bg-foreground/[0.05] px-2 py-1 text-center text-xs tabular-nums">
        {label} · {draft.toFixed(2)}
      </span>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-start gap-4 px-5 py-4">
      <div className="pt-1.5 text-[13px] font-medium">{label}</div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {children}
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

function ResetButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" className="btn-ghost btn-icon" title={title} onClick={onClick}>
      <RotateCcw className="h-3.5 w-3.5" />
    </button>
  );
}

function SectionHeading({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</div>
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
