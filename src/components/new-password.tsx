"use client";

import type { ReactNode } from "react";
import { PasswordInput } from "@/components/password-input";
import { FieldError } from "@/components/ui";
import { passwordGuidelines, passwordStrength } from "@/lib/password-strength";

const BAR = ["bg-danger", "bg-danger", "bg-warning", "bg-success"];
const TEXT = ["text-danger", "text-danger", "text-warning", "text-success"];

/** A new password's box: the strength bar as they type, and the guidelines, each checked off (owner, 2026-12-28). */
export function NewPassword({
  id = "new-password",
  label = "Choose a password",
  beside,
  value,
  onChange,
  email,
  name,
  error,
}: {
  id?: string;
  label?: string;
  /** At the right of the label. */
  beside?: ReactNode;
  value: string;
  onChange: (v: string) => void;
  /** Theirs, so the password can't be built from them. */
  email?: string;
  name?: string;
  /** Shown after trying to save. */
  error?: string;
}) {
  const strength = passwordStrength(value, { email, name });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {beside}
      </div>
      <PasswordInput
        id={id}
        name="password"
        autoComplete="new-password"
        maxLength={72}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${error ? `${id}-error ` : ""}${id}-guidelines`}
      />
      {value && (
        <>
          <div aria-hidden className="mt-1 grid grid-cols-3 gap-1">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`h-1.5 rounded-full ${strength.level >= n ? BAR[strength.level] : "bg-border"}`} />
            ))}
          </div>
          <p className="text-sm text-muted" aria-live="polite">
            Strength: <span className={`font-semibold ${TEXT[strength.level]}`}>{strength.label}</span>
          </p>
        </>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      <div id={`${id}-guidelines`} className="mt-1 text-sm">
        <p className="font-semibold">Password guidelines</p>
        <ul className="text-muted">
          {passwordGuidelines(value, { email, name }).map((g) => (
            <li key={g.label} className={`flex gap-2 ${value && !g.ok && error ? "font-semibold text-danger" : ""}`}>
              <span aria-hidden className={`w-4 shrink-0 text-center font-semibold ${!value ? "" : g.ok ? "text-success" : "text-danger"}`}>
                {!value ? "•" : g.ok ? "✓" : "✕"}
              </span>
              {value && <span className="sr-only">{g.ok ? "Done: " : "Not yet: "}</span>}
              {g.label}
            </li>
          ))}
        </ul>
        {!value && <p className="mt-1 text-muted">Tip: three or four random words make a strong one.</p>}
      </div>
    </div>
  );
}
