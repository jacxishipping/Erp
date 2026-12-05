"use client";

import React from "react";
import { X } from "lucide-react";
import { Dialog } from "@/components/Dialog";

export function FormDialog({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog
      label={title}
      onClose={onClose}
      className="form-dialog"
      style={{ width: "min(94vw, 880px)", maxHeight: "92vh", overflow: "hidden" }}
    >
      <div
        className="form-dialog-header flex items-center justify-between gap-4 px-5 py-3.5"
        style={{ borderBottom: "1px solid var(--border-hair)", background: "var(--bg-elevated)" }}
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="btn btn-ghost btn-icon"
          aria-label={closeLabel}
          title={closeLabel}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="form-dialog-content overflow-y-auto overscroll-contain" style={{ maxHeight: "calc(92vh - 66px)" }}>{children}</div>
    </Dialog>
  );
}
