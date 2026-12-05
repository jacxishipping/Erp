"use client";

import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { LangCode } from "@/types/erp";
import { UI_TEXT } from "@/lib/ui-text";
import { applyTranslationOverrides } from "@/lib/runtime-translations";

export const UiLanguage = createContext<LangCode>("en");
export const UiTextOverrides = createContext<Record<string, string>>({});

function useUiText() {
  const lang = useContext(UiLanguage);
  const overrides = useContext(UiTextOverrides);
  return useMemo(() => applyTranslationOverrides(UI_TEXT[lang], overrides), [lang, overrides]);
}

/**
 * Normalizes Persian/Pashto (۰-۹) and Eastern Arabic-Indic (٠-٩) numerals
 * and Arabic decimal separators (٫) into standard ASCII digits (0-9) and period (.).
 */
export function normalizeNumericInput(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066B/g, ".")
    .replace(/[\u066C\u060C]/g, "");
}

/**
 * Normalizes vehicle license plates and code tags by converting Persian/Arabic numerals
 * to ASCII digits and uppercasing Latin characters while preserving Dari/Pashto letters.
 */
export function normalizePlateInput(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .toUpperCase();
}

function isNumericControl(el: Element): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  return (
    el.type === "number" ||
    el.type === "tel" ||
    el.inputMode === "decimal" ||
    el.inputMode === "numeric" ||
    el.dataset.numeric === "true"
  );
}

export function AsyncForm({
  children,
  onSubmit,
  className,
  savingLabel,
  fieldsetClassName = "async-fields",
  ...props
}: Omit<React.FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & {
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  savingLabel?: string;
  fieldsetClassName?: string;
}) {
  const ui = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Array<{ control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement; message: string }>>([]);
  const submitting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const id = useId();
  const previousFocus = useRef<Element | null>(null);
  useEffect(() => {
    previousFocus.current = document.activeElement;
    return () => {
      const previous = previousFocus.current;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);

  return (
    <form
      {...props}
      ref={form}
      className={className}
      noValidate
      aria-busy={busy}
      aria-describedby={error || invalid.length ? id : undefined}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (!event.defaultPrevented && (event.ctrlKey || event.metaKey) && event.key === "Enter" && !submitting.current) {
          event.preventDefault();
          form.current?.requestSubmit();
        }
      }}
      onInputCapture={(event) => {
        props.onInputCapture?.(event);
        const control = event.target;
        if (control instanceof Element && isNumericControl(control) && /[\u06F0-\u06F9\u0660-\u0669\u066B]/.test(control.value)) {
          const normalized = normalizeNumericInput(control.value);
          if (normalized !== control.value) {
            control.value = normalized;
          }
        }
        if (control instanceof HTMLElement) {
          control.removeAttribute("aria-invalid");
          control.removeAttribute("aria-errormessage");
          setInvalid((items) => items.filter((item) => item.control !== control));
        }
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current) return;
        const controls = Array.from(event.currentTarget.elements).filter(
          (control): control is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
            control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement
        );
        const errors = controls
          .filter((control) => !control.disabled && control.type !== "hidden" && control.type !== "submit" && control.type !== "button" && !control.validity.valid)
          .map((control) => {
            control.setAttribute("aria-invalid", "true");
            control.setAttribute("aria-errormessage", id);
            const rawLabel =
              control.labels?.[0]?.querySelector("span")?.textContent ||
              control.getAttribute("aria-label") ||
              control.name;
            const cleanLabel = rawLabel ? rawLabel.replace(/\s*\*\s*$/, "").trim() : "";
            return { control, message: `${cleanLabel ? `${cleanLabel}: ` : ""}${control.validationMessage}` };
          });
        setInvalid(errors);
        if (errors.length) {
          errors[0].control.focus();
          return;
        }
        submitting.current = true;
        setBusy(true);
        setError(null);
        try {
          await onSubmit(event);
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : ui.saveFailed);
        } finally {
          submitting.current = false;
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className={fieldsetClassName}>
        {children}
      </fieldset>
      {(busy || error || invalid.length > 0) && (
        <div
          id={id}
          ref={feedback}
          tabIndex={-1}
          className={`form-feedback col-span-full ${error || invalid.length ? "form-error" : ""}`}
          role={error || invalid.length ? "alert" : "status"}
        >
          {busy ? savingLabel || ui.saving : error}
          {invalid.map((item, index) => (
            <p key={index}>
              <button className="validation-link" type="button" onClick={() => item.control.focus()}>
                {item.message}
              </button>
            </p>
          ))}
        </div>
      )}
    </form>
  );
}

