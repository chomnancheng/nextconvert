import { Fragment, useMemo, useState } from "react";
import { AlertCircle, ChevronRight, Loader2, Monitor, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/renderer/components/ui/input";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { useAdminUsers, type AdminUser } from "@/renderer/hooks/useAdminUsers";

type Filter = "all" | "pending" | "active" | "blocked";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Waiting" },
  { id: "active", label: "Active" },
  { id: "blocked", label: "Blocked" },
];

/** Not activated + no devices = new sign-up waiting; not activated with devices = was active, now blocked. */
function statusOf(u: AdminUser): Exclude<Filter, "all"> {
  if (u.activated) return "active";
  return u.devices.length === 0 ? "pending" : "blocked";
}

const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString() : "—");

/** Admin only: activate users, set how many devices each may use, remove devices. */
export default function Admin() {
  const { users, loading, error, refresh, setActivated, setMaxDevices, removeDevice } = useAdminUsers();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: users.length, pending: 0, active: 0, blocked: 0 };
    for (const u of users) c[statusOf(u)]++;
    return c;
  }, [users]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) =>
        (filter === "all" || statusOf(u) === filter) &&
        (!q || (u.email ?? "").toLowerCase().includes(q) || (u.name ?? "").toLowerCase().includes(q)),
    );
  }, [users, query, filter]);

  return (
    <ScrollArea className="h-full flex-1">
      <div className="flex w-full flex-col gap-5 px-8 pb-16 pt-8">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-[20px] font-semibold tracking-tight">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Admin
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Activate new users and choose how many computers each one can use.
            </p>
          </div>
          <button type="button" onClick={() => void refresh()} disabled={loading} className="btn-secondary">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Refresh
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search email or name…" className="pl-8" aria-label="Search users" />
          </div>
          <div className="inline-flex rounded-lg bg-foreground/[0.05] p-0.5" role="group" aria-label="Filter users">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors",
                  filter === f.id ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
                <span className="tabular-nums text-muted-foreground">{counts[f.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <p className="text-[13px] text-destructive">{error}</p>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-8 px-3 py-2.5" />
                <th className="px-3 py-2.5 font-medium">User</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Devices</th>
                <th className="px-3 py-2.5 font-medium">Device limit</th>
                <th className="px-3 py-2.5 font-medium">Signed up</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {users.length === 0 ? "No users yet." : "No users match."}
                  </td>
                </tr>
              ) : (
                shown.map((u) => (
                  <UserRow
                    key={u.user_id}
                    user={u}
                    open={expanded === u.user_id}
                    onToggle={() => setExpanded(expanded === u.user_id ? null : u.user_id)}
                    onActivate={(v) => void setActivated(u.user_id, v)}
                    onMaxDevices={(n) => void setMaxDevices(u.user_id, n)}
                    onRemoveDevice={(id) => void removeDevice(u.user_id, id)}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Changes apply the next time the user opens the app. Admin rights are granted in the Neon SQL Editor only.
        </p>
      </div>
    </ScrollArea>
  );
}

function UserRow({
  user: u,
  open,
  onToggle,
  onActivate,
  onMaxDevices,
  onRemoveDevice,
}: {
  user: AdminUser;
  open: boolean;
  onToggle: () => void;
  onActivate: (v: boolean) => void;
  onMaxDevices: (n: number) => void;
  onRemoveDevice: (deviceId: string) => void;
}) {
  const status = statusOf(u);
  const [limit, setLimit] = useState(String(u.max_devices));
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [lastMax, setLastMax] = useState(u.max_devices);
  if (lastMax !== u.max_devices) {
    setLastMax(u.max_devices);
    setLimit(String(u.max_devices));
  }

  const commitLimit = () => {
    const n = Math.round(Number(limit));
    if (!Number.isFinite(n) || n < 1 || n > 1000) {
      setLimit(String(u.max_devices));
      return;
    }
    if (n !== u.max_devices) onMaxDevices(n);
  };

  const over = u.devices.length > u.max_devices;

  return (
    <Fragment>
      <tr className="hover:bg-muted/30">
        <td className="px-3 py-2.5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={open ? "Hide devices" : "Show devices"}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
          >
            <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")} />
          </button>
        </td>
        <td className="px-3 py-2.5">
          <div className="flex flex-col">
            <span className="flex items-center gap-1.5 font-medium">
              {u.email ?? u.user_id}
              {u.is_admin && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Admin</span>}
              {!u.email_verified && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground" title="Email address not verified in Neon Auth">
                  Unverified
                </span>
              )}
            </span>
            {u.name && <span className="text-[11px] text-muted-foreground">{u.name}</span>}
          </div>
        </td>
        <td className="px-3 py-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
              status === "active" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
              status === "pending" && "bg-amber-500/10 text-amber-700 dark:text-amber-400",
              status === "blocked" && "bg-muted text-muted-foreground",
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {status === "active" ? "Active" : status === "pending" ? "Waiting" : "Blocked"}
          </span>
        </td>
        <td className={cn("px-3 py-2.5 tabular-nums", over && "font-medium text-destructive")}>
          {u.devices.length} / {u.max_devices}
        </td>
        <td className="px-3 py-2.5">
          <Input
            type="number"
            min={1}
            max={1000}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            onBlur={commitLimit}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            className="h-8 w-20 text-[13px]"
            aria-label={`Device limit for ${u.email ?? u.user_id}`}
          />
        </td>
        <td className="px-3 py-2.5 text-muted-foreground">{fmtDate(u.created_at)}</td>
        <td className="px-3 py-2.5 text-right">
          {u.activated ? (
            <button
              type="button"
              onClick={() => onActivate(false)}
              disabled={u.is_admin}
              title={u.is_admin ? "Admins can't be blocked here" : "Block this user"}
              className="h-8 rounded-md border border-border px-3 text-[12px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
            >
              Block
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onActivate(true)}
              className="h-8 rounded-md bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:opacity-90"
            >
              Activate
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="bg-muted/20">
          <td />
          <td colSpan={6} className="px-3 pb-3 pt-1">
            {u.devices.length === 0 ? (
              <p className="py-2 text-[12px] text-muted-foreground">
                {u.has_profile ? "No devices registered." : "Signed up but hasn't opened the app yet."}
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                {u.devices.map((d) => (
                  <li key={d.device_id} className="flex items-center gap-3 px-3 py-2">
                    <Monitor className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{d.device_name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Added {fmtDate(d.registered_at)} · last seen {fmtDate(d.last_seen)}
                      </p>
                    </div>
                    {confirmRemove === d.device_id ? (
                      <div className="flex items-center gap-1.5 text-[12px]">
                        <span className="text-destructive">Remove?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveDevice(d.device_id);
                            setConfirmRemove(null);
                          }}
                          className="rounded bg-destructive px-2 py-1 font-semibold text-destructive-foreground"
                        >
                          Yes
                        </button>
                        <button type="button" onClick={() => setConfirmRemove(null)} className="rounded border border-border px-2 py-1">
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(d.device_id)}
                        title="Remove device (frees a slot)"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="sr-only">Remove {d.device_name}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}
