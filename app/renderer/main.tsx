import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import App from "./App";
import { installNativeAPI } from "./lib/nativeApi";
import "./globals.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Missing #root");
}

if (!installNativeAPI()) {
  rootEl.innerHTML =
    "<div style=\"padding:24px;font-family:system-ui,sans-serif;max-width:520px\">" +
    "<h1 style=\"font-size:18px;margin:0 0 12px\">Not running inside Tauri</h1>" +
    "<p style=\"margin:0 0 12px;color:#444\">" +
    "The native backend is unavailable. Start the app with <code>bun run dev</code> " +
    "(Tauri) instead of opening the Vite URL in a browser." +
    "</p></div>";
} else {
  const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim();
  const appUrl = window.location.href.split("#")[0];
  const app = <App />;
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      {clerkKey ? (
        <ClerkProvider afterSignOutUrl={appUrl} publishableKey={clerkKey}>
          {app}
        </ClerkProvider>
      ) : (
        app
      )}
    </React.StrictMode>,
  );
}
