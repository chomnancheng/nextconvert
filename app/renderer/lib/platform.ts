/** Host OS as seen by the webview (WKWebView on macOS, WebView2 on Windows). */
export const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
export const isWindows = /Windows/.test(navigator.userAgent);

/** Name of the OS file manager, for "Show in …" buttons. */
export const fileManagerName = isMac ? "Finder" : isWindows ? "Explorer" : "Files";
