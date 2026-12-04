"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck, X } from "lucide-react";
import type { TranslationDict } from "@/lib/i18n";
import { UserRole } from "@/types/erp";

interface LoginModalProps {
  onSuccess: (auth: {
    token: string;
    fullName: string;
    role: UserRole;
    email: string;
  }) => void;
  onClose: () => void;
  canClose?: boolean;
  text: TranslationDict["login"];
}

export function LoginModal({ onSuccess, onClose, canClose = true, text }: LoginModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailRef.current?.focus();
    if (!canClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canClose, onClose]);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        const statusMessages: Record<number, string> = {
          400: text.emailPasswordRequired,
          401: text.invalidCredentials,
          503: text.authServiceUnavailable,
        };
        const serverMessage = typeof data.error === "string" ? data.error : undefined;
        throw new Error(statusMessages[res.status] ?? serverMessage ?? text.loginFailed);
      }
      onSuccess({
        token: data.token,
        fullName: data.user.fullName,
        role: data.user.role,
        email,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : text.authenticationFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
      onMouseDown={canClose ? onClose : undefined}
      style={{ background: "rgba(6, 5, 4, 0.68)", backdropFilter: "blur(5px)" }}
    >
      <div
        className="surface modal-card w-full max-w-md p-6 space-y-5"
        style={{ boxShadow: "var(--shadow-xl)", borderColor: "var(--border-hover)" }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div
          className="flex items-center justify-between pb-3.5"
          style={{ borderBottom: "1px solid var(--border-hair)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--accent-subtle)", color: "var(--accent)" }}
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span id="login-dialog-title" className="text-[15px] font-semibold tracking-tight">
              {text.title}
            </span>
          </div>
          {canClose ? (
            <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label={text.closeDialog}>
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <form onSubmit={submitLogin} className="space-y-4">
          <label className="block space-y-1">
            <span className="field-label">{text.operatorEmail}</span>
            <input
              ref={emailRef}
              type="email"
              required
              autoComplete="username"
              placeholder="name@heratsalt.af"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="field-label">{text.password}</span>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field w-full pe-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute end-2 p-1.5 rounded-md cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div className="alert-banner alert-banner-error text-xs" role="alert">
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full py-2.5"
          >
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            {loading ? text.authenticating : text.signInIssueJwt}
          </button>
        </form>
      </div>
    </div>
  );
}
