import { useEffect, useState } from "react";
import { neon } from "@/renderer/lib/neon";

export type DeviceCheckStatus =
  | "idle"
  | "checking"
  | "allowed"
  | "not_activated"
  | "device_limit_reached"
  | "error";

/** Registers/verifies this machine via the `check_device` SQL function (see docs/neon_activation.sql). */
export function useDeviceCheck(userId: string | undefined) {
  const [status, setStatus] = useState<DeviceCheckStatus>("idle");
  const [isAdmin, setIsAdmin] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!userId) {
      setStatus("idle");
      return;
    }
    let cancelled = false;

    const run = async () => {
      setStatus("checking");
      try {
        const [deviceId, deviceName] = await Promise.all([
          window.nativeAPI.getDeviceId(),
          window.nativeAPI.getDeviceName(),
        ]);
        const { data, error } = await neon.rpc("check_device", {
          p_device_id: deviceId,
          p_device_name: deviceName,
        });
        if (cancelled) return;
        if (error || !data) { setStatus("error"); return; }

        const res = data as { allowed: boolean; reason?: string; is_admin?: boolean };
        if (res.allowed) {
          setIsAdmin(res.is_admin ?? false);
          setStatus("allowed");
        } else if (res.reason === "not_activated") {
          setStatus("not_activated");
        } else if (res.reason === "device_limit_reached") {
          setStatus("device_limit_reached");
        } else {
          setStatus("error");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    };

    void run();
    return () => { cancelled = true; };
  }, [userId, retryCount]);

  return { status, isAdmin, retry: () => setRetryCount((c) => c + 1) };
}
