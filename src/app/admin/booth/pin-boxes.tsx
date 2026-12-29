"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui";

/** Choosing a 4-digit PIN, typed twice. `ready`: the PIN, once both match. */
export function usePin() {
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 4);
  const box = (label: string, value: string, set: (v: string) => void) => (
    <Field label={label}>
      <Input
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={4}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "booth-pin-error" : undefined}
        onChange={(e) => {
          set(digits(e.target.value));
          setError(null);
        }}
      />
    </Field>
  );
  return {
    check(): string | null {
      const problem = pin.length < 4 ? "Choose a PIN with 4 numbers" : pin !== again ? "Those two PINs don't match" : null;
      setError(problem);
      return problem ? null : pin;
    },
    boxes: (
      <div>
        <div className="grid grid-cols-2 gap-4">
          {box("PIN", pin, setPin)}
          {box("Type it again", again, setAgain)}
        </div>
        <p id="booth-pin-error" aria-live="polite" className="text-sm font-semibold text-danger">
          {error}
        </p>
      </div>
    ),
  };
}
