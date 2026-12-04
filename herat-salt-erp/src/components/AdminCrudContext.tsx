"use client";

import React, { createContext, useContext } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { AdminEntity } from "@/lib/admin-schema";
import type { LangCode } from "@/types/erp";

export interface AdminCrudContextValue {
  isAdmin: boolean;
  lang: LangCode;
  findRecord: (entity: AdminEntity, key: string) => Record<string, unknown> | undefined;
  openEdit: (entity: AdminEntity, record: Record<string, unknown>) => void;
  openDelete: (entity: AdminEntity, record: Record<string, unknown>) => void;
  openManager: (initialEntity?: AdminEntity) => void;
}

export const AdminCrudContext = createContext<AdminCrudContextValue | null>(null);

export function useAdminCrud(): AdminCrudContextValue | null {
  return useContext(AdminCrudContext);
}

interface AdminInlineActionsProps {
  entity: AdminEntity;
  record: Record<string, unknown>;
  compact?: boolean;
  className?: string;
}

const LABELS: Record<LangCode, { edit: string; del: string }> = {
  en: { edit: "Edit", del: "Delete" },
  fa: { edit: "ویرایش", del: "حذف" },
  ps: { edit: "سمون", del: "لرې کول" },
};

export function AdminInlineActions({
  entity,
  record,
  compact = true,
  className = "",
}: AdminInlineActionsProps) {
  const admin = useAdminCrud();
  if (!admin?.isAdmin) return null;

  const t = LABELS[admin.lang] ?? LABELS.en;

  return (
    <span
      className={`inline-flex items-center gap-1 ${className}`.trim()}
      data-admin-actions={entity}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          admin.openEdit(entity, record);
        }}
        title={t.edit}
        aria-label={t.edit}
        className={`inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 transition-colors cursor-pointer ${
          compact ? "px-1.5 py-1 text-[11px]" : "px-2 py-1 text-xs font-medium"
        }`}
      >
        <Pencil className="w-3.5 h-3.5" />
        {!compact && <span>{t.edit}</span>}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          admin.openDelete(entity, record);
        }}
        title={t.del}
        aria-label={t.del}
        className={`inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer ${
          compact ? "px-1.5 py-1 text-[11px]" : "px-2 py-1 text-xs font-medium"
        }`}
      >
        <Trash2 className="w-3.5 h-3.5" />
        {!compact && <span>{t.del}</span>}
      </button>
    </span>
  );
}
