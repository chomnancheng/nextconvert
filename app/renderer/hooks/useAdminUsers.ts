import { useCallback, useEffect, useState } from "react";
import { neon } from "@/renderer/lib/neon";

export interface AdminDevice {
  device_id: string;
  device_name: string;
  registered_at: string;
  last_seen: string;
}

export interface AdminUser {
  user_id: string;
  email: string | null;
  name: string | null;
  /** Better Auth's emailVerified flag. */
  email_verified: boolean;
  activated: boolean;
  is_admin: boolean;
  max_devices: number;
  created_at: string | null;
  /** False when the user signed up but never opened the app. */
  has_profile: boolean;
  devices: AdminDevice[];
}

function message(err: unknown): string {
  const e = err as { message?: string; code?: string } | null;
  if (e?.code === "42501" || e?.message?.includes("forbidden")) return "Your account is not an admin.";
  if (e?.code === "PGRST202" || e?.message?.includes("Could not find the function")) {
    return "Admin functions are not installed yet — run docs/neon_admin.sql in the Neon SQL Editor.";
  }
  return e?.message || "Request failed.";
}

/** Admin page data: every user + devices, via the SECURITY DEFINER functions in docs/neon_admin.sql. */
export function useAdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error: err } = await neon.rpc("admin_list_users");
      if (err) throw err;
      setUsers((data ?? []) as AdminUser[]);
      setError(null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const call = useCallback(
    async (fn: string, args: Record<string, unknown>, optimistic: (u: AdminUser[]) => AdminUser[]) => {
      setUsers(optimistic);
      const { error: err } = await neon.rpc(fn, args);
      if (err) setError(message(err));
      await refresh();
    },
    [refresh],
  );

  const setActivated = useCallback(
    (userId: string, activated: boolean) =>
      call("admin_update_user", { p_user_id: userId, p_activated: activated }, (list) =>
        list.map((u) => (u.user_id === userId ? { ...u, activated, has_profile: true } : u)),
      ),
    [call],
  );

  const setMaxDevices = useCallback(
    (userId: string, maxDevices: number) =>
      call("admin_update_user", { p_user_id: userId, p_max_devices: maxDevices }, (list) =>
        list.map((u) => (u.user_id === userId ? { ...u, max_devices: maxDevices, has_profile: true } : u)),
      ),
    [call],
  );

  const removeDevice = useCallback(
    (userId: string, deviceId: string) =>
      call("admin_remove_device", { p_user_id: userId, p_device_id: deviceId }, (list) =>
        list.map((u) => (u.user_id === userId ? { ...u, devices: u.devices.filter((d) => d.device_id !== deviceId) } : u)),
      ),
    [call],
  );

  return { users, loading, error, refresh, setActivated, setMaxDevices, removeDevice };
}
