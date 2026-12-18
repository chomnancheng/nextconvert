import { useState, useCallback } from "react";
import { neon } from "@/renderer/lib/neon";

export interface DeviceRecord {
  id: string;
  device_id: string;
  device_name: string;
  registered_at: string;
  last_seen: string;
}

export function useDevices() {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await neon
        .from("devices")
        .select("id, device_id, device_name, registered_at, last_seen")
        .order("last_seen", { ascending: false });
      if (err) { setError("Failed to load devices"); return; }
      setDevices((data ?? []) as DeviceRecord[]);
    } catch {
      setError("Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, []);

  const removeDevice = useCallback(async (deviceId: string) => {
    setDevices((prev) => prev.filter((d) => d.device_id !== deviceId));
    const { error: err } = await neon.rpc("remove_device", { p_device_id: deviceId });
    if (err) void fetchDevices();
  }, [fetchDevices]);

  return { devices, loading, error, fetchDevices, removeDevice };
}
