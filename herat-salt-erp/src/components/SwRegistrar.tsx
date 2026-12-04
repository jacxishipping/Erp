"use client";

import { useEffect } from "react";

const EXTENSION_PROTOCOL_RE = /(?:chrome|moz|safari-web)-extension:\/\//i;

function isThirdPartyExtensionError(source: unknown): boolean {
  if (typeof source !== "string" || !source) return false;
  return EXTENSION_PROTOCOL_RE.test(source);
}

export function SwRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in restricted contexts
      });
    }

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { stack?: unknown; message?: unknown } | string | undefined;
      const stack = typeof reason === "object" && reason !== null ? String(reason.stack ?? "") : "";
      const msg =
        typeof reason === "string"
          ? reason
          : typeof reason === "object" && reason !== null
            ? String(reason.message ?? "")
            : "";
      if (isThirdPartyExtensionError(stack) || /Failed to connect to MetaMask/i.test(msg)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    const handleWindowError = (event: ErrorEvent) => {
      const stack = event.error instanceof Error ? String(event.error.stack ?? "") : "";
      if (isThirdPartyExtensionError(event.filename) || isThirdPartyExtensionError(stack)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener("unhandledrejection", handleUnhandledRejection, true);
    window.addEventListener("error", handleWindowError, true);
    return () => {
      window.removeEventListener("unhandledrejection", handleUnhandledRejection, true);
      window.removeEventListener("error", handleWindowError, true);
    };
  }, []);

  return null;
}
