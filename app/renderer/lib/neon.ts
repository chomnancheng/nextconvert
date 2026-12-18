import { createClient } from "@neondatabase/neon-js";
import { BetterAuthReactAdapter } from "@neondatabase/neon-js/auth/react/adapters";

export const neonAuthUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim() ?? "";
export const neonDataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL?.trim() ?? "";
export const authEnabled = Boolean(neonAuthUrl && neonDataApiUrl);

// Only constructed when configured; callers must check `authEnabled` first.
export const neon = createClient({
  auth: { adapter: BetterAuthReactAdapter(), url: neonAuthUrl || "http://invalid.local" },
  dataApi: { url: neonDataApiUrl || "http://invalid.local" },
});

export const signOut = () => neon.auth.signOut();
