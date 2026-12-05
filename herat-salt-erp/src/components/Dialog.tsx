"use client";

import React, { useContext, useEffect, useRef } from "react";
import { UiLanguage } from "@/components/AsyncForm";

export function Dialog({ children, label, onClose, className = "", busy = false }: { children: React.ReactNode; label: string; onClose: () => void; className?: string; busy?: boolean }) {
  const lang = useContext(UiLanguage);
  const dir = lang === "en" ? "ltr" : "rtl";
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea, button")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  return <dialog ref={ref} dir={dir} lang={lang} aria-label={label} className={`erp-dialog ${className}`} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    {children}
  </dialog>;
}
