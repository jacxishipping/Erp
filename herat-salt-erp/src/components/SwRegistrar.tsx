"use client";

import { useEffect } from "react";

const EXTENSION_ERROR_RE =
  /(?:chrome|moz|safari-web)-extension:\/\/|Failed to connect to MetaMask|nkbihfbeogaeaoehlefnkodbefgpgknn|inpage\.js/i;

function isThirdPartyExtensionError(val: unknown): boolean {
  if (!val) return false;
  if (typeof val === "string") return EXTENSION_ERROR_RE.test(val);
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    const msg = typeof rec.message === "string" ? rec.message : "";
    const stack = typeof rec.stack === "string" ? rec.stack : "";
    const file = typeof rec.filename === "string" ? rec.filename : "";
    if (
      EXTENSION_ERROR_RE.test(msg) ||
      EXTENSION_ERROR_RE.test(stack) ||
      EXTENSION_ERROR_RE.test(file)
    ) {
      return true;
    }
  }
  return false;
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
      if (isThirdPartyExtensionError(event.reason)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
    };

    const handleWindowError = (event: ErrorEvent) => {
      if (
        isThirdPartyExtensionError(event.filename) ||
        isThirdPartyExtensionError(event.message) ||
        isThirdPartyExtensionError(event.error)
      ) {
        event.preventDefault();
        event.stopPropagation();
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
