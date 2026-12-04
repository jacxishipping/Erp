"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck, UserPlus, X } from "lucide-react";
import type { TranslationDict } from "@/lib/i18n";
import { UserRole } from "@/types/erp";

type SupportedLang = "en" | "fa" | "ps";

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
  lang?: SupportedLang;
}

const SETUP_COPY: Record<
  SupportedLang,
  {
    title: string;
    notice: string;
    newPassword: string;
    confirmPassword: string;
    minCharsHint: string;
    submit: string;
    submitting: string;
    passwordMismatch: string;
    passwordTooShort: string;
    switchToLogin: string;
    switchToSetup: string;
  }
> = {
  en: {
    title: "Set Mine Owner Password",
    notice:
      "First-time database setup: create a strong password for the Mine Owner account (owner@heratsalt.af). This screen locks permanently once completed.",
    newPassword: "New Password (min 12 chars)",
    confirmPassword: "Confirm Password",
    minCharsHint: "Use at least 12 characters.",
    submit: "Save Password & Sign In",
    submitting: "Saving password...",
    passwordMismatch: "Passwords do not match.",
    passwordTooShort: "Password must be at least 12 characters.",
    switchToLogin: "Already set up? Sign in instead",
    switchToSetup: "First time here? Set Mine Owner password",
  },
  fa: {
    title: "تنظیم رمز عبور مالک معدن",
    notice:
      "راه‌اندازی نخستین پایگاه داده: برای حساب مالک معدن (owner@heratsalt.af) یک رمز عبور قوی بسازید. پس از تکمیل، این صفحه برای همیشه قفل می‌شود.",
    newPassword: "رمز عبور جدید (حداقل ۱۲ حرف)",
    confirmPassword: "تکرار رمز عبور",
    minCharsHint: "حداقل ۱۲ کاراکتر وارد کنید.",
    submit: "ذخیره رمز عبور و ورود",
    submitting: "در حال ذخیره...",
    passwordMismatch: "رمزهای عبور مطابقت ندارند.",
    passwordTooShort: "رمز عبور باید حداقل ۱۲ کاراکتر باشد.",
    switchToLogin: "قبلاً تنظیم کرده‌اید؟ ورود به سیستم",
    switchToSetup: "ورود نخست است؟ تنظیم رمز مالک معدن",
  },
  ps: {
    title: "د کان د مالک پټنوم وټاکئ",
    notice:
      "د ډېټابېس لومړی تنظیم: د کان د مالک حساب (owner@heratsalt.af) لپاره پیاوړی پټنوم جوړ کړئ. تر بشپړېدو وروسته دا پاڼه د تل لپاره بندېږي.",
    newPassword: "نوی پټنوم (لږ تر لږه ۱۲ توري)",
    confirmPassword: "پټنوم تایید کړئ",
    minCharsHint: "لږ تر لږه ۱۲ توري وکاروئ.",
    submit: "پټنوم خوندي کړئ او ننوځئ",
    submitting: "خوندي کېږي...",
    passwordMismatch: "پټنومونه سره ورته نه دي.",
    passwordTooShort: "پټنوم باید لږ تر لږه ۱۲ توري وي.",
    switchToLogin: "مخکې تنظیم شوی؟ سیستم ته ننوځئ",
    switchToSetup: "لومړی ځل دی؟ د مالک پټنوم وټاکئ",
  },
};

export function LoginModal({
  onSuccess,
  onClose,
  canClose = true,
  text,
  lang = "en",
}: LoginModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [setupAvailable, setSetupAvailable] = useState(false);
  const [mode, setMode] = useState<"login" | "setup">("login");
  const emailRef = useRef<HTMLInputElement>(null);
  const setupText = SETUP_COPY[lang] ?? SETUP_COPY.en;

  useEffect(() => {
    emailRef.current?.focus();
    if (!canClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canClose, onClose]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/auth/setup")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { needsSetup?: boolean } | null) => {
        if (cancelled || !data?.needsSetup) return;
        setSetupAvailable(true);
        setMode("setup");
        setEmail((prev) => (prev.trim() ? prev : "owner@heratsalt.af"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "setup") {
      if (password.length < 12) {
        setError(setupText.passwordTooShort);
        return;
      }
      if (password !== confirmPassword) {
        setError(setupText.passwordMismatch);
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === "setup" ? "/api/v1/auth/setup" : "/api/v1/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        const statusMessages: Record<number, string> =
          mode === "setup"
            ? {
                503: text.authServiceUnavailable,
              }
            : {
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
        email: email.trim().toLowerCase(),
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
              {mode === "setup" ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </span>
            <span id="login-dialog-title" className="text-[15px] font-semibold tracking-tight">
              {mode === "setup" ? setupText.title : text.title}
            </span>
          </div>
          {canClose ? (
            <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label={text.closeDialog}>
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {mode === "setup" && (
          <div
            className="rounded-lg px-3.5 py-2.5 text-xs leading-relaxed"
            style={{
              background: "var(--accent-subtle)",
              color: "var(--text-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {setupText.notice}
          </div>
        )}

        <form onSubmit={submitLogin} className="space-y-4">
          <label className="block space-y-1">
            <span className="field-label">{text.operatorEmail}</span>
            <input
              ref={emailRef}
              type="email"
              required
              autoComplete="username"
              placeholder="owner@heratsalt.af"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="field-label">
              {mode === "setup" ? setupText.newPassword : text.password}
            </span>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={mode === "setup" ? 12 : undefined}
                autoComplete={mode === "setup" ? "new-password" : "current-password"}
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
            {mode === "setup" && (
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {setupText.minCharsHint}
              </span>
            )}
          </label>

          {mode === "setup" && (
            <label className="block space-y-1">
              <span className="field-label">{setupText.confirmPassword}</span>
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="field w-full"
              />
            </label>
          )}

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
            {loading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : mode === "setup" ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {loading
              ? mode === "setup"
                ? setupText.submitting
                : text.authenticating
              : mode === "setup"
                ? setupText.submit
                : text.signInIssueJwt}
          </button>

          {setupAvailable && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode((prev) => (prev === "setup" ? "login" : "setup"));
              }}
              className="w-full text-center text-xs py-1 cursor-pointer hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              {mode === "setup" ? setupText.switchToLogin : setupText.switchToSetup}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
