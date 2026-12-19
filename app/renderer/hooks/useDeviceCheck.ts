import { useEffect, useState } from "react";
import { neon } from "@/renderer/lib/neon";

export type DeviceCheckStatus =
  | "idle"
  | "checking"
  | "allowed"
  | "not_activated"
  | "device_limit_reached"
  | "error";

function describeError(err: unknown): string | null {
  if (!err) return null;
  const e = err as { message?: string; code?: string; hint?: string | null };
  if (e.code === "PGRST202" || e.message?.includes("Could not find the function")) {
    return "check_device is missing in this database — run docs/neon_activation.sql in the Neon SQL Editor.";
  }
  if (e.code === "PGRST301" || e.code === "PGRST302" || e.message?.toLowerCase().includes("jwt")) {
    return `The Data API rejected the sign-in token (${e.code ?? "JWT"}). In Neon → Data API, make sure Neon Auth is the auth provider.`;
  }
  const text = [e.code, e.message, e.hint].filter(Boolean).join(" — ");
  return text || String(err);
}

/** Registers/verifies this machine via the `check_device` SQL function (see docs/neon_activation.sql). */
export function useDeviceCheck(userId: string | undefined) {
  const [status, setStatus] = useState<DeviceCheckStatus>("idle");
  const [isAdmin, setIsAdmin] = useState(false);
  /** Why the check failed (shown on the error screen so setup problems can be diagnosed). */
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!userId) {
      setStatus("idle");
      return;
    }
    let cancelled = false;

    const run = async () => {
      setStatus("checking");
      setErrorDetail(null);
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
        if (error || !data) {
          setErrorDetail(describeError(error) ?? "Empty response from check_device.");
          setStatus("error");
          return;
        }

        const res = data as { allowed: boolean; reason?: string; is_admin?: boolean };
        if (res.allowed) {
          setIsAdmin(res.is_admin ?? false);
          setStatus("allowed");
        } else if (res.reason === "not_activated") {
          setStatus("not_activated");
        } else if (res.reason === "device_limit_reached") {
          setStatus("device_limit_reached");
        } else {
          setErrorDetail(`check_device refused: ${res.reason ?? "unknown reason"}`);
          setStatus("error");
        }
      } catch (e) {
        if (!cancelled) {
          setErrorDetail(describeError(e) ?? "Request failed.");
          setStatus("error");
        }
      }
    };

    void run();
    return () => { cancelled = true; };
  }, [userId, retryCount]);

  return { status, isAdmin, errorDetail, retry: () => setRetryCount((c) => c + 1) };
}
