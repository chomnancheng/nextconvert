import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Loader2, LogOut, Monitor, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { authEnabled, neon, signOut } from "@/renderer/lib/neon";
import { useDevices } from "@/renderer/hooks/useDevices";

interface ProfileRow {
  activated: boolean;
  is_admin: boolean;
  max_devices: number;
}

const btnPrimary =
  "inline-flex h-8 items-center justify-center gap-2 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50";
const btnOutline =
  "inline-flex h-8 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 text-[13px] font-medium hover:bg-accent";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="text-[14px] font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Notice({ kind, children }: { kind: "ok" | "error"; children: ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={kind === "ok" ? "flex items-center gap-1.5 text-xs text-emerald-600" : "text-xs text-destructive"}
    >
      {kind === "ok" && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </p>
  );
}

export default function Profile() {
  if (!authEnabled) {
    return (
      <ScrollArea className="h-full flex-1">
        <div className="px-8 pt-8 text-[13px] text-muted-foreground">
          Accounts are not configured in this build.
        </div>
      </ScrollArea>
    );
  }
  return <ProfileInner />;
}

function ProfileInner() {
  const session = neon.auth.useSession();
  const user = session.data?.user;

  return (
    <ScrollArea className="h-full flex-1">
      <div className="flex w-full flex-col gap-6 px-8 pb-16 pt-8">
        <header>
          <h1 className="text-[20px] font-semibold tracking-tight">Profile</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Your account, password and registered devices.</p>
        </header>
        {user ? (
          <>
            <AccountSection userId={user.id} email={user.email} name={user.name} />
            <PasswordSection />
            <DevicesSection />
            <button type="button" className={`${btnOutline} self-start`} onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </>
        ) : (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>
    </ScrollArea>
  );
}

function AccountSection({ userId, email, name }: { userId: string; email: string; name: string }) {
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);

  useEffect(() => setValue(name), [name]);

  useEffect(() => {
    void neon
      .from("profiles")
      .select("activated, is_admin, max_devices")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => setProfile((data as ProfileRow | null) ?? null));
  }, [userId]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const next = value.trim();
    if (!next) { setMsg({ kind: "error", text: "Name can't be empty." }); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await neon.auth.updateUser({ name: next });
    setBusy(false);
    setMsg(error ? { kind: "error", text: error.message ?? "Could not save" } : { kind: "ok", text: "Saved" });
  };

  const initials = (name || email).trim().slice(0, 2).toUpperCase();

  return (
    <Section title="Account">
      <div className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7472f5] to-[#4644d4] text-base font-semibold text-white">
          {initials}
        </div>
        <div className="min-w-0 text-[13px]">
          <div className="truncate font-medium">{name || email}</div>
          <div className="truncate text-muted-foreground">{email}</div>
          {profile && (
            <div className="mt-1 inline-flex items-center gap-1 text-xs">
              {profile.activated ? (
                <><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> Activated{profile.is_admin ? " · Admin" : ""}</>
              ) : (
                <><ShieldAlert className="h-3.5 w-3.5 text-destructive" aria-hidden /> Not activated</>
              )}
            </div>
          )}
        </div>
      </div>
      <form onSubmit={save} className="flex max-w-sm flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-name">Display name</Label>
          <Input id="profile-name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-email">Email</Label>
          <Input id="profile-email" value={email} readOnly disabled />
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className={btnPrimary} disabled={busy || value.trim() === name}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Save changes
          </button>
          {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        </div>
      </form>
    </Section>
  );
}

function PasswordSection() {
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    void neon.auth
      .listAccounts()
      .then(({ data }) => setHasPassword(Boolean(data?.some((a: { providerId: string }) => a.providerId === "credential"))))
      .catch(() => setHasPassword(true));
  }, []);

  if (hasPassword === null) return null;

  if (!hasPassword) {
    return (
      <Section title="Password" description="You sign in with Google, so there is no password to change." >
        <span />
      </Section>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await neon.auth.changePassword({ currentPassword: current, newPassword: next });
    setBusy(false);
    if (error) {
      setMsg({ kind: "error", text: error.message ?? "Could not change password" });
    } else {
      setCurrent("");
      setNext("");
      setMsg({ kind: "ok", text: "Password updated" });
    }
  };

  return (
    <Section title="Password">
      <form onSubmit={submit} className="flex max-w-sm flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pw-current">Current password</Label>
          <Input id="pw-current" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pw-new">New password</Label>
          <Input id="pw-new" type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className={btnPrimary} disabled={busy || !current || next.length < 8}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Update password
          </button>
          {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        </div>
      </form>
    </Section>
  );
}

function DevicesSection() {
  const { devices, loading, error, fetchDevices, removeDevice } = useDevices();
  const [thisDevice, setThisDevice] = useState<string | null>(null);

  useEffect(() => {
    void fetchDevices();
    void window.nativeAPI.getDeviceId().then(setThisDevice);
  }, [fetchDevices]);

  return (
    <Section title="Devices" description="Machines registered to your account. Removing one frees a slot.">
      {loading ? (
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </div>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : devices.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No devices registered.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {devices.map((d) => {
            const isThis = d.device_id === thisDevice;
            return (
              <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
                <Monitor className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">
                    {d.device_name}
                    {isThis && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium">This device</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">Last seen {new Date(d.last_seen).toLocaleDateString()}</p>
                </div>
                <button
                  type="button"
                  title={isThis ? "Remove this device (you will be asked to re-register it)" : "Remove device"}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => void removeDevice(d.device_id)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Remove {d.device_name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
