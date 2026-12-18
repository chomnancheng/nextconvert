import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppNav } from "@/renderer/lib/appNav";
import { authEnabled, neon, signOut } from "@/renderer/lib/neon";

export default function AuthBar() {
  if (!authEnabled) return null;
  return <AuthBarInner />;
}

function AuthBarInner() {
  const session = neon.auth.useSession();
  const nav = useAppNav();
  const user = session.data?.user;
  if (!user) return null;

  return (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        title="Profile"
        aria-pressed={nav.page === "profile"}
        onClick={() => nav.go(nav.page === "profile" ? "reel-stories" : "profile")}
        className={cn(
          "max-w-[180px] truncate rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground",
          nav.page === "profile" && "bg-accent text-foreground",
        )}
      >
        {user.name || user.email}
      </button>
      <button type="button" title="Sign out" className="btn-ghost btn-icon h-7 w-7" onClick={() => void signOut()}>
        <LogOut className="h-4 w-4" />
        <span className="sr-only">Sign out</span>
      </button>
    </div>
  );
}
