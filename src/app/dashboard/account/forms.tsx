"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { NewPassword } from "@/components/new-password";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { Button, Field, FieldError, Input } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import { newPasswordProblem } from "@/lib/password-strength";
import { setPassword, updateProfile } from "./actions";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  return (
    <ActionForm action={updateProfile} className="space-y-4" resetOnSuccess={false}>
      <Field label="Your name">
        <Input name="fullName" defaultValue={fullName} autoComplete="name" required />
      </Field>
      <Field
        label="Mobile phone"
        hint="10-digit US number. Shared with your event team, and with your sign-up's volunteers on event day."
      >
        <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={phone} />
      </Field>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}

/** Password status, and the form to set or change it (opened on request, or at once from a security email: `secure`). */
export function PasswordSection({ hasPassword, passkeys, email, name, secure }: { hasPassword: boolean; passkeys: boolean; email: string; name: string; secure: boolean }) {
  const [open, setOpen] = useState(secure);
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  // A box says what to fix in itself, so the message box is only for what the server says.
  const [checked, setChecked] = useState(false);
  const router = useRouter();
  const close = () => {
    setPw("");
    setAgain("");
    setErrors({});
    setOpen(false);
  };

  if (!open) {
    return (
      <div className="space-y-4">
        {hasPassword ? (
          <p className="text-sm leading-6">
            <span className="font-semibold text-success">✓ You have a password.</span>{" "}
            <span className="text-muted">Sign in with it{passkeys ? ", a passkey, or an email link" : " or with an email link"}, whichever is handier.</span>
          </p>
        ) : (
          <p className="text-sm leading-6 text-muted">
            No password yet. It&apos;s optional: with one, you can sign in without waiting for an email. Email links
            keep working too.
          </p>
        )}
        <Button type="button" variant="secondary" className="w-full" onClick={() => setOpen(true)}>
          {hasPassword ? "Change password" : "Set a password"}
        </Button>
      </div>
    );
  }

  return (
    <ActionForm
      action={setPassword}
      className="space-y-4"
      noValidate
      messageInside
      onSuccess={() => {
        close();
        // Next, their passkeys, or the page's usual order.
        if (secure) router.replace(passkeys ? "/dashboard/account?secure=2" : "/dashboard/account");
      }}
      validate={() => {
        const password = newPasswordProblem(pw, { email, name }) ?? undefined;
        const confirm = !password && pw !== again ? "The two passwords don't match" : undefined;
        setErrors({ password, confirm });
        setChecked(!password && !confirm);
        return password || confirm ? { error: password ?? confirm! } : null;
      }}
    >
      {secure && <input type="hidden" name="secure" value="1" />}
      {checked && <ActionFormMessage />}
      <NewPassword
        label={hasPassword ? "New password" : "Choose a password"}
        value={pw}
        onChange={(v) => {
          setPw(v);
          setErrors({});
        }}
        email={email}
        name={name}
        error={errors.password}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="confirm-password" className="text-sm font-semibold">
          Type it again
        </label>
        <PasswordInput
          id="confirm-password"
          name="confirm"
          autoComplete="new-password"
          maxLength={72}
          value={again}
          onChange={(e) => {
            setAgain(e.target.value);
            setErrors({});
          }}
          aria-invalid={errors.confirm ? true : undefined}
          aria-describedby={errors.confirm ? "confirm-password-error" : undefined}
        />
        {errors.confirm && <FieldError id="confirm-password-error">{errors.confirm}</FieldError>}
      </div>
      <div>
        <SubmitButton className="w-full">Save password</SubmitButton>
        <button type="button" onClick={close} className={`${LINK} mt-1 min-h-11 w-full text-sm`}>
          Cancel
        </button>
      </div>
    </ActionForm>
  );
}
