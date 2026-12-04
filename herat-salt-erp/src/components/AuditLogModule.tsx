"use client";

import React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { AdminInlineActions } from "@/components/AdminCrudContext";
import { AuditLogEntry, UserRole } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface AuditLogModuleProps {
  t: TranslationDict;
  role: UserRole;
  logs: AuditLogEntry[];
}

export function AuditLogModule({ t, role, logs }: AuditLogModuleProps) {
  const perms = ROLE_PERMISSIONS[role];

  if (!perms.canViewAuditLogs) {
    return (
      <div className="surface p-10 text-center space-y-3 anim-enter">
        <div
          className="mx-auto h-12 w-12 rounded-full flex items-center justify-center"
          style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}
        >
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold">{t.audit.title}</h3>
        <p className="text-xs max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>
          {t.audit.restricted}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 anim-enter">
      <div className="page-header">
        <div className="flex items-start gap-3">
          <span
            className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{ background: "var(--accent-subtle)", color: "var(--accent)" }}
          >
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="page-title">{t.audit.title}</h2>
            <p className="page-subtitle">{t.audit.subtitle}</p>
          </div>
        </div>
      </div>

      {/* Activity Timeline Feed */}
      <div className="surface p-5 space-y-4">
        {logs.map((entry, idx) => {
          const tone =
            entry.action === "VOID_APPROVE"
              ? { dot: "var(--rose)", badge: "badge-rose" }
              : entry.action === "VOID_REQUEST"
              ? { dot: "var(--amber)", badge: "badge-amber" }
              : entry.action === "SYNC_RECONCILE"
              ? { dot: "var(--sky)", badge: "badge-sky" }
              : { dot: "var(--green)", badge: "badge-green" };
          return (
            <div key={entry.id} className="flex gap-3.5">
              <div className="flex flex-col items-center">
                <span
                  className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                  style={{ background: tone.dot }}
                />
                {idx < logs.length - 1 && (
                  <span
                    className="w-px flex-1 mt-1.5"
                    style={{ background: "var(--border-hair)" }}
                  />
                )}
              </div>
              <div className="pb-3.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${tone.badge} mono`}>
                      {t.audit.actions[entry.action] ?? entry.action}
                    </span>
                    <span className="code-tag">{entry.recordRef}</span>
                    <span style={{ color: "var(--text-primary)" }}>
                      {entry.summary}
                    </span>
                  </div>
                  <AdminInlineActions entity="auditLogs" record={entry as unknown as Record<string, unknown>} />
                </div>
                <div
                  className="text-[11px] mono mt-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {new Date(entry.createdAt).toLocaleString()} · {t.audit.tables[entry.tableName] ?? entry.tableName} ·{" "}
                  {entry.actorName}{entry.actorRole ? ` (${t.roles[entry.actorRole]})` : ""}
                </div>
              </div>
            </div>
          );
        })}
        {logs.length === 0 ? <p className="empty-state">{t.audit.noEntries}</p> : null}
      </div>
    </div>
  );
}
