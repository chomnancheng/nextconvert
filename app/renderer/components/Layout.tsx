import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/renderer/components/ui/tabs";
import AuthBar from "@/renderer/components/AuthBar";
import DeviceGate from "@/renderer/components/DeviceGate";
import { Clapperboard, Film, LayoutTemplate, Loader2, PenLine, Settings2, ShieldAlert, ShieldCheck, Sparkles, Users } from "lucide-react";
import AuthScreen from "@/renderer/components/AuthScreen";
import { authEnabled, neon } from "@/renderer/lib/neon";
import TitleBar from "@/renderer/components/TitleBar";
import ImageToReels from "@/renderer/pages/ImageToReels";
import AppSettings from "@/renderer/pages/AppSettings";
import Profile from "@/renderer/pages/Profile";
import Accounts from "@/renderer/pages/Accounts";
import Videos from "@/renderer/pages/Videos";
import AiReels from "@/renderer/pages/AiReels";
import Layouts from "@/renderer/pages/Layouts";
import WritingStyles from "@/renderer/pages/WritingStyles";
import Admin from "@/renderer/pages/Admin";
import { useSettings } from "@/renderer/hooks/useSettings";
import { AppNavContext, type AppNav, type AppPage } from "@/renderer/lib/appNav";
import { cn } from "@/lib/utils";
import { useEffect, useMemo, useState } from "react";

const authRequired = import.meta.env.PROD;

function MissingAuthConfig() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 overflow-auto px-6 py-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <ShieldAlert className="h-7 w-7" aria-hidden />
      </div>
      <div className="max-w-md space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">Authentication is not configured</h1>
        <p className="text-sm text-muted-foreground">
          This packaged build is missing the Neon Auth settings, so sign-in cannot start. Rebuild the installer with
          VITE_NEON_AUTH_URL and VITE_NEON_DATA_API_URL set.
        </p>
      </div>
    </main>
  );
}

function AuthedMain({ mainInner }: { mainInner: (isAdmin?: boolean) => React.ReactNode }) {
  const session = neon.auth.useSession();
  if (session.isPending) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden />
      </main>
    );
  }
  const user = session.data?.user;
  if (!user) return <AuthScreen />;
  return (
    <DeviceGate userId={user.id}>
      {(isAdmin) => <main className="flex flex-1 flex-col overflow-hidden">{mainInner(isAdmin)}</main>}
    </DeviceGate>
  );
}

/** Reports the device check's admin flag up to the title bar (which sits outside DeviceGate). */
function AdminFlag({ isAdmin, onChange }: { isAdmin: boolean; onChange: (v: boolean) => void }) {
  useEffect(() => {
    onChange(isAdmin);
    return () => onChange(false);
  }, [isAdmin, onChange]);
  return null;
}

/** Tabs that encode with the shared Settings panel; one `useSettings` so both panels stay in sync. */
function WorkspaceTabs({ isAdmin }: { isAdmin: boolean }) {
  const settingsApi = useSettings();
  return (
    <>
      {/* forceMount keeps queued files / progress alive while visiting Settings. */}
      <TabsContent
        value="reel-stories"
        forceMount
        className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden"
      >
        <ImageToReels isAdmin={isAdmin} settingsApi={settingsApi} />
      </TabsContent>
      <TabsContent value="ai-reels" forceMount className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <AiReels settingsApi={settingsApi} />
      </TabsContent>
      <TabsContent value="layouts" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <Layouts settingsApi={settingsApi} />
      </TabsContent>
      <TabsContent value="writing-styles" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <WritingStyles settingsApi={settingsApi} />
      </TabsContent>
    </>
  );
}

export default function Layout() {
  const [isChecking, setIsChecking] = useState(true);
  const [updateMessage, setUpdateMessage] = useState<string>("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [hasUpdate, setHasUpdate] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<string>("");
  const [page, setPage] = useState<AppPage>("reel-stories");
  const [isAdminUser, setIsAdminUser] = useState(false);
  const nav = useMemo<AppNav>(
    () => ({ page, go: setPage, openSettings: () => setPage("settings") }),
    [page],
  );

  useEffect(() => {
    const saved = localStorage.getItem("themeMode");
    const mode = saved === "dark" ? "dark" : "light";
    setTheme(mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, []);

  useEffect(() => {
    const check = async () => {
      setIsChecking(true);
      const result = await window.nativeAPI.checkForUpdates();
      if (!result.ok) {
        setHasUpdate(false);
        setUpdateMessage("Update unavailable");
        setCurrentVersion(result.currentVersion ?? "");
        setIsChecking(false);
        return;
      }
      setCurrentVersion(result.currentVersion);
      if (result.hasUpdate) {
        setHasUpdate(true);
        setUpdateMessage(`v${result.latestVersion} available`);
      } else {
        setHasUpdate(false);
        setUpdateMessage("");
      }
      setIsChecking(false);
    };
    void check();
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("themeMode", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const handleUpdateClick = async () => {
    if (isChecking || !hasUpdate) return;
    setIsChecking(true);
    setUpdateMessage("Downloading update...");
    const download = await window.nativeAPI.downloadLatestUpdate();
    if (!download.ok) {
      setUpdateMessage(`Download failed: ${download.error ?? "Unknown error"}`);
      setIsChecking(false);
      return;
    }
    setUpdateMessage(`Downloaded v${download.latestVersion}. Installer opened.`);
    setHasUpdate(false);
    setIsChecking(false);
  };

  const mainInner = (isAdmin = false) => (
    <>
      <AdminFlag isAdmin={isAdmin && authEnabled} onChange={setIsAdminUser} />
      <WorkspaceTabs isAdmin={isAdmin} />
      {isAdmin && authEnabled && (
        <TabsContent value="admin" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
          <Admin />
        </TabsContent>
      )}
      <TabsContent value="videos" forceMount className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <Videos />
      </TabsContent>
      <TabsContent value="settings" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <AppSettings />
      </TabsContent>
      <TabsContent value="accounts" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <Accounts />
      </TabsContent>
      <TabsContent value="profile" className="mt-0 flex flex-1 overflow-hidden data-[state=inactive]:hidden">
        <Profile />
      </TabsContent>
    </>
  );

  const navTabs = (
    <TabsList className="h-8 gap-0.5 rounded-lg bg-foreground/[0.05] p-0.5">
      <TabsTrigger
        value="reel-stories"
        className="h-7 gap-1.5 rounded-md px-3 text-[12px] font-medium data-[state=active]:shadow-xs"
      >
        <Clapperboard className="h-3.5 w-3.5" />
        Image to Reels
      </TabsTrigger>
      <TabsTrigger
        value="ai-reels"
        className="h-7 gap-1.5 rounded-md px-3 text-[12px] font-medium data-[state=active]:shadow-xs"
      >
        <Sparkles className="h-3.5 w-3.5" />
        AI Reels
      </TabsTrigger>
      <TabsTrigger
        value="videos"
        className="h-7 gap-1.5 rounded-md px-3 text-[12px] font-medium data-[state=active]:shadow-xs"
      >
        <Film className="h-3.5 w-3.5" />
        Video Converter
      </TabsTrigger>
    </TabsList>
  );

  return (
    <AppNavContext.Provider value={nav}>
    <Tabs
      value={page}
      onValueChange={(v) => setPage(v as AppPage)}
      className="flex h-screen flex-col overflow-hidden bg-background text-foreground"
    >
      <TitleBar
        center={<div className="ml-3 border-l border-border pl-3">{navTabs}</div>}
        right={
          <>
            <button
              type="button"
              title="Layouts"
              aria-pressed={page === "layouts"}
              onClick={() => setPage(page === "layouts" ? "reel-stories" : "layouts")}
              className={cn("btn-ghost btn-icon h-7 w-7", page === "layouts" && "bg-accent text-foreground")}
            >
              <LayoutTemplate className="h-4 w-4" />
              <span className="sr-only">Layouts</span>
            </button>
            <button
              type="button"
              title="Writing styles"
              aria-pressed={page === "writing-styles"}
              onClick={() => setPage(page === "writing-styles" ? "reel-stories" : "writing-styles")}
              className={cn("btn-ghost btn-icon h-7 w-7", page === "writing-styles" && "bg-accent text-foreground")}
            >
              <PenLine className="h-4 w-4" />
              <span className="sr-only">Writing styles</span>
            </button>
            <button
              type="button"
              title="Accounts"
              aria-pressed={page === "accounts"}
              onClick={() => setPage(page === "accounts" ? "reel-stories" : "accounts")}
              className={cn("btn-ghost btn-icon h-7 w-7", page === "accounts" && "bg-accent text-foreground")}
            >
              <Users className="h-4 w-4" />
              <span className="sr-only">Accounts</span>
            </button>
            {isAdminUser && (
              <button
                type="button"
                title="Admin"
                aria-pressed={page === "admin"}
                onClick={() => setPage(page === "admin" ? "reel-stories" : "admin")}
                className={cn("btn-ghost btn-icon h-7 w-7", page === "admin" && "bg-accent text-foreground")}
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="sr-only">Admin</span>
              </button>
            )}
            <button
              type="button"
              title="Settings"
              aria-pressed={page === "settings"}
              onClick={() => setPage(page === "settings" ? "reel-stories" : "settings")}
              className={cn("btn-ghost btn-icon h-7 w-7", page === "settings" && "bg-accent text-foreground")}
            >
              <Settings2 className="h-4 w-4" />
              <span className="sr-only">Settings</span>
            </button>
            <AuthBar />
          </>
        }
        theme={theme}
        onToggleTheme={toggleTheme}
        version={currentVersion}
        update={{
          available: hasUpdate,
          busy: hasUpdate && isChecking,
          message: updateMessage,
          onClick: () => void handleUpdateClick(),
        }}
      />

      {/* Main: packaged builds require Neon Auth; local dev can still run without auth env. */}
      {authRequired && !authEnabled ? (
        <MissingAuthConfig />
      ) : authEnabled ? (
        <AuthedMain mainInner={mainInner} />
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">{mainInner()}</main>
      )}
    </Tabs>
    </AppNavContext.Provider>
  );
}
