import { useEffect, useRef, useState, type FormEvent } from "react";
import { Film, Loader2 } from "lucide-react";
import { neon, neonAuthUrl } from "@/renderer/lib/neon";

const inputCls =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";

export default function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [waiting, setWaiting] = useState(false);
  const stopListening = useRef<(() => void) | null>(null);

  useEffect(() => () => stopListening.current?.(), []);

  const cancelGoogle = () => {
    stopListening.current?.();
    stopListening.current = null;
    setWaiting(false);
    setBusy(false);
  };

  // Google refuses embedded webviews, so the OAuth flow runs in the default browser and
  // returns the session verifier through a one-shot 127.0.0.1 listener in the Rust backend.
  const google = async () => {
    setBusy(true);
    setError(null);
    try {
      const port = await window.nativeAPI.authOauthListen();
      const res = await fetch(`${neonAuthUrl}/sign-in/social`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: `http://127.0.0.1:${port}/auth/callback`,
          disableRedirect: true,
        }),
      });
      const data = (await res.json()) as { url?: string };
      if (!res.ok || !data.url) throw new Error("Could not start Google sign-in");

      stopListening.current = window.nativeAPI.onOauthVerifier((verifier) => {
        stopListening.current?.();
        stopListening.current = null;
        // The SDK exchanges `neon_auth_session_verifier` for a session on page load.
        const url = new URL(window.location.href.split("#")[0]);
        url.searchParams.set("neon_auth_session_verifier", verifier);
        window.location.href = url.toString();
      });
      setWaiting(true);
      await window.nativeAPI.openUrl(data.url);
    } catch (err) {
      stopListening.current?.();
      stopListening.current = null;
      setWaiting(false);
      setBusy(false);
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === "signin"
          ? await neon.auth.signIn.email({ email, password })
          : await neon.auth.signUp.email({ email, password, name: name.trim() || email.split("@")[0] });
      if (res.error) setError(res.error.message ?? "Authentication failed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 overflow-auto px-6 py-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7472f5] to-[#4644d4] text-white shadow-md">
        <Film className="h-7 w-7" aria-hidden />
      </div>
      <div className="max-w-md space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight">Welcome to NextConvert</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "signin" ? "Sign in to start turning images into Reel Stories." : "Create your account."}
        </p>
      </div>
      <div className="w-full max-w-xs space-y-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void google()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
        >
          <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
            <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/>
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
          </svg>
          Continue with Google
        </button>
        {waiting && (
          <p className="text-xs text-muted-foreground">
            Finish signing in with Google in your browser…{" "}
            <button type="button" className="underline hover:text-foreground" onClick={cancelGoogle}>Cancel</button>
          </p>
        )}
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
        </div>
      </div>
      <form onSubmit={submit} className="w-full max-w-xs space-y-3 text-left">
        {mode === "signup" && (
          <input className={inputCls} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        )}
        <input className={inputCls} type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input className={inputCls} type="password" required minLength={8} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} />
        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
        <button
          type="button"
          className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); }}
        >
          {mode === "signin" ? "No account? Sign up" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}
