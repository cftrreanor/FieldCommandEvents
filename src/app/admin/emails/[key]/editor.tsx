"use client";

import { useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import type { ActionState } from "@/lib/action-state";
import { brand } from "@/lib/brand";
import {
  caseForPart,
  checkSystemText,
  partText,
  previewEmail,
  systemEmailWords,
  type PreviewPiece,
  type SystemEmail,
  type SystemEmailPart,
  type SystemEmailText,
} from "@/lib/system-emails";
import { editorField } from "../../email-editor";
import { confirmDialog } from "@/components/confirm-dialog";

/**
 * The words of one system email on the left (subject, heading, message, and
 * button), and a preview with sample details on the right. An email with
 * sentence parts (owner EE1–EE3) also edits "Sentences added when they apply"
 * (folded) and its footer, and its preview shows the real email, one case at a
 * time. Without parts, locked lines show in the preview but can't be edited.
 */
export function SystemEmailEditor({
  email,
  initial,
  edited,
  samples,
  action,
  onReset,
}: {
  email: SystemEmail;
  initial: SystemEmailText;
  edited: boolean;
  samples: Record<string, string>;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  onReset: () => Promise<void>;
}) {
  const allParts = (from: SystemEmailText) => Object.fromEntries((email.parts ?? []).map((p) => [p.key, partText(email, from, p.key)]));
  const [t, setT] = useState<SystemEmailText>({ ...initial, button_label: initial.button_label ?? "", parts: allParts(initial) });
  const set = (k: keyof SystemEmailText) => (e: { target: { value: string } }) => setT((v) => ({ ...v, [k]: e.target.value }));
  const setPart = (k: string) => (e: { target: { value: string } }) => setT((v) => ({ ...v, parts: { ...v.parts, [k]: e.target.value } }));
  const [shown, setShown] = useState(email.cases?.[0]?.key ?? "");
  const [focus, setFocus] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  // Choosing a sentence's box shows the case it goes out in, with it outlined.
  const choose = (key: string) => {
    setFocus(key);
    const c = caseForPart(email, key);
    const pv = email.cases?.find((x) => x.key === shown);
    const inShown = pv?.blocks.some((b) => (b.kind === "part" && b.key === key) || (b.kind === "footer" && b.part === key));
    if (c && !inShown) setShown(c);
  };
  // A click on a sentence in the preview opens its box.
  const openBox = (key: string) => {
    if ((email.parts ?? []).some((p) => p.key === key && p.place !== "footer")) setOpen(true);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[data-part="${key}"]`)?.focus());
  };
  const sometimes = (email.parts ?? []).filter((p) => p.place !== "footer");
  const footers = (email.parts ?? []).filter((p) => p.place === "footer");
  const blankRequired = sometimes.filter((p) => p.required && !(t.parts?.[p.key] ?? "").trim());
  const partBox = (p: SystemEmailPart) => {
    const blank = Boolean(p.required && !(t.parts?.[p.key] ?? "").trim());
    return (
      <div key={p.key} className="space-y-1">
        <label className="block space-y-1">
          <span className="block text-xs font-semibold text-muted">
            {p.label}
            {p.required ? " (required)" : ""}
          </span>
          {p.place !== "footer" && <span className="block text-xs text-muted">{p.when}</span>}
          <textarea
            name={`part:${p.key}`}
            data-part={p.key}
            rows={2}
            maxLength={1000}
            value={t.parts?.[p.key] ?? ""}
            onChange={setPart(p.key)}
            onFocus={() => choose(p.key)}
            aria-invalid={blank || undefined}
            aria-describedby={blank ? `${p.key}-problem` : undefined}
            className={`${editorField} py-2 font-mono text-[13px] leading-6 ${blank ? "border-danger" : ""}`}
          />
        </label>
        {blank && (
          <p id={`${p.key}-problem`} className="text-sm text-danger">
            Write “{p.label}”: people need it.
          </p>
        )}
        {p.then && <p className="border-l-2 border-border pl-2 text-xs text-muted">{p.then}</p>}
      </div>
    );
  };
  const words = systemEmailWords(email, t, samples);
  const preview = email.cases?.length ? previewEmail(email, t, shown, brand.name) : null;
  const problem = checkSystemText(email, t);
  const button = words.button || email.starting.button_label;
  const fields = [{ key: "brand", label: "Our product name", sample: brand.name }, ...email.fields];

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div ref={formRef} className="min-w-0">
      <ActionForm action={action} resetOnSuccess={false} className="min-w-0 space-y-3">
        <input type="hidden" name="case" value={shown} />
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-muted">Subject</span>
          <input name="subject" required maxLength={300} value={t.subject} onChange={set("subject")} onFocus={() => setFocus(null)} className={`${editorField} h-9`} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-muted">Heading</span>
          <input name="heading" required maxLength={200} value={t.heading} onChange={set("heading")} onFocus={() => setFocus("heading")} data-part="heading" className={`${editorField} h-9`} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-muted">Message (a blank line starts a new paragraph)</span>
          <textarea
            name="body"
            required
            maxLength={5000}
            rows={10}
            value={t.body}
            onChange={set("body")}
            onFocus={() => setFocus("body")}
            data-part="body"
            className={`${editorField} py-2 font-mono text-[13px] leading-6`}
          />
        </label>

        {sometimes.length > 0 && (
          <details open={open || blankRequired.length > 0} onToggle={(e) => setOpen(e.currentTarget.open)} className="border-t border-border pt-3">
            <summary className="cursor-pointer text-sm">
              <span className="font-semibold">Sentences added when they apply</span>{" "}
              <span className={`text-xs ${blankRequired.length ? "text-danger" : "text-muted"}`}>
                {blankRequired.length
                  ? `${blankRequired.length} ${blankRequired.length === 1 ? "needs" : "need"} a sentence`
                  : `${sometimes.length} ${sometimes.length === 1 ? "sentence" : "sentences"}${sometimes.some((p) => p.required) ? " · calendar notes required" : ""}`}
              </span>
            </summary>
            <div className="mt-2 space-y-3">
              <p className="text-xs text-muted">
                Each one goes out only in the case under its name.{" "}
                {sometimes.some((p) => !p.required) && "Leave one that isn't required blank to leave it out. "}
                {sometimes.some((p) => p.required) && "The calendar notes are required: people need to know how their invite works."}
              </p>
              {sometimes.map(partBox)}
            </div>
          </details>
        )}

        {(email.starting.button_label || footers.length > 0) && (
          <div className={`space-y-3 ${email.parts?.length ? "border-t border-border pt-3" : ""}`}>
            {email.parts?.length ? (
              <p className="text-sm font-semibold">{email.starting.button_label ? (footers.length ? "Button and footer" : "Button") : "Footer"}</p>
            ) : null}
            {email.starting.button_label && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-muted">Button text (blank: “{email.starting.button_label}”)</span>
                <input
                  name="button"
                  maxLength={60}
                  value={t.button_label ?? ""}
                  onChange={set("button_label")}
                  onFocus={() => setFocus("button")}
                  data-part="button"
                  className={`${editorField} h-9`}
                />
              </label>
            )}
            {footers.map(partBox)}
          </div>
        )}

        <div className="rounded-sm border border-border bg-background p-2.5 text-xs">
          <p className="mb-1.5 font-semibold text-muted">Fields you can use (each email fills in the real details)</p>
          <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {fields.map((f) => (
              <li key={f.key}>
                <code className="text-foreground">{`{{${f.key}}}`}</code> <span className="text-muted">{f.label}</span>
                {email.required.includes(f.key) && <span className="text-muted"> (required)</span>}
                {email.private?.includes(f.key) && <span className="text-muted"> (not in the subject)</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-muted">Start a field with a capital letter, like {"{{Kind}}"}, to capitalize it.</p>
        </div>

        {problem && <p className="text-sm text-danger">{problem}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex gap-3 text-sm">
            <button
              type="button"
              onClick={() => setT({ ...email.starting, button_label: email.starting.button_label ?? "", parts: allParts({ ...email.starting, parts: {} }) })}
              className="text-muted hover:text-foreground"
            >
              Start from the original
            </button>
            {edited && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmDialog({
                    title: `Go back to the original wording for “${email.name}”?`,
                    message: "Your version is removed.",
                    confirmLabel: "Reset to original",
                    danger: true,
                  });
                  if (ok) await onReset();
                }}
                className="text-muted hover:text-danger"
              >
                Reset to original
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <SubmitButton name="intent" value="test" variant="secondary" className="h-9 min-h-9! rounded-sm px-4" pendingText="Sending…">
              Send me a test
            </SubmitButton>
            <SubmitButton name="intent" value="save" className="h-9 min-h-9! rounded-sm px-4">
              Save
            </SubmitButton>
          </div>
        </div>
      </ActionForm>
      </div>

      {preview ? (
        <CasePreview email={email} preview={preview} shown={shown} onShow={setShown} focus={focus} onPick={openBox} />
      ) : (
      <div className="min-w-0 space-y-1">
        <span className="text-xs font-semibold text-muted">Preview with sample details</span>
        <div className="overflow-hidden rounded-md border border-border bg-surface">
          <div className="border-b border-border px-3 py-2 text-sm">
            <p>
              <span className="text-muted">From </span>
              {brand.name}
            </p>
            <p className="font-semibold">{words.subject || <span className="text-muted">(no subject)</span>}</p>
          </div>
          <div className="space-y-4 bg-[#fcfbf8] px-6 py-6 text-[#1a2733]">
            <p className="text-xl font-bold">{words.heading}</p>
            {words.paragraphs.map((p, i) => (
              <p key={i} className="leading-6">
                {p}
              </p>
            ))}
            {email.locked.map((l) => (
              <p key={l} className="border-l-2 border-[#dfe3e8] pl-2 text-sm text-[#5b6b7a] italic" title="Always added; not editable">
                {l}
              </p>
            ))}
            {button && <span className="inline-block rounded-md bg-[#0b3558] px-5 py-2.5 font-semibold text-white">{button}</span>}
            <p className="text-xs text-[#5b6b7a]">The footer, links, and any calendar invite stay as they are.</p>
          </div>
        </div>
        <p className="text-xs text-muted">
          Lines in gray are always added. The original wording changes a little in some cases (the kind of event, or no child’s name);
          your version is used for all of them.
        </p>
      </div>
      )}
    </div>
  );
}

/** The real email for one case, with buttons for the others (owner EE1). A click on a sentence opens its box. */
function CasePreview({
  email,
  preview,
  shown,
  onShow,
  focus,
  onPick,
}: {
  email: SystemEmail;
  preview: ReturnType<typeof previewEmail>;
  shown: string;
  onShow: (key: string) => void;
  focus: string | null;
  onPick: (key: string) => void;
}) {
  const ring = (key: string | undefined) => (key && key === focus ? "outline-2 outline-offset-2 outline-[#9a5b00]" : "");
  const pick = (key: string | undefined) =>
    key ? { role: "button", tabIndex: 0, onClick: () => onPick(key), onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onPick(key) } : {};
  const piece = (x: PreviewPiece, i: number) => {
    if (x.kind === "text")
      return (
        <p key={i} {...pick(x.part ?? (x.body ? "body" : undefined))} className={`cursor-pointer rounded-xs leading-6 hover:bg-[#f1ede2] ${ring(x.part ?? (x.body ? "body" : undefined))}`}>
          {x.text}
        </p>
      );
    if (x.kind === "fixed")
      return (
        <p key={i} className="leading-6 text-[#4b5f72]">
          {x.text}
        </p>
      );
    if (x.kind === "rows")
      return (
        <div key={i}>
          <span className="inline-block rounded-xs bg-[#eef1f4] px-1.5 text-[11px] text-[#4b5f72]">From the sign-up</span>
          <div className="mt-1 border-t border-[#dfe3e8]">
            {x.rows.map((r) => (
              <div key={r.title} className="border-b border-[#dfe3e8] py-2.5">
                <p className="font-bold">{r.title}</p>
                <p className="text-sm whitespace-pre-line text-[#4b5f72]">{r.detail}</p>
              </div>
            ))}
          </div>
        </div>
      );
    if (x.kind === "button")
      return (
        <span key={i} {...pick(email.starting.button_label ? "button" : undefined)} className={`inline-block rounded-md bg-[#0b3558] px-5 py-2.5 font-semibold text-white ${ring("button")}`}>
          {x.label}
        </span>
      );
    return (
      <p key={i} className="border-t border-[#dfe3e8] pt-3 text-xs text-[#4b5f72]">
        {x.text && (
          <span {...pick(x.part)} className={`cursor-pointer rounded-xs hover:bg-[#f1ede2] ${ring(x.part)}`}>
            {x.text}
          </span>
        )}{" "}
        {x.tail}
      </p>
    );
  };
  return (
    <div className="min-w-0 space-y-1 xl:sticky xl:top-4 xl:self-start">
      <span className="text-xs font-semibold text-muted">Preview with sample details</span>
      {(email.cases?.length ?? 0) > 1 && (
        <div role="group" aria-label="Show the email for" className="flex flex-wrap gap-1.5 pb-1">
          {email.cases!.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.key === shown}
              onClick={() => onShow(c.key)}
              className={`rounded-full border px-3 py-1 text-sm ${c.key === shown ? "border-foreground bg-foreground font-semibold text-background" : "border-border hover:border-foreground"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-md border border-border bg-surface">
        <div className="border-b border-border px-3 py-2 text-sm">
          <p>
            <span className="text-muted">From </span>
            {brand.name}
          </p>
          <p className="font-semibold">{preview.subject || <span className="text-muted">(no subject)</span>}</p>
        </div>
        <div className="space-y-4 bg-[#fcfbf8] px-6 py-6 text-[#1a2733]">
          <p {...pick("heading")} className={`cursor-pointer text-xl font-bold ${ring("heading")}`}>
            {preview.heading}
          </p>
          {preview.pieces.map(piece)}
        </div>
      </div>
      <p className="text-xs text-muted">
        Click a sentence to edit it. The one you&apos;re editing is outlined. Details from the sign-up can&apos;t be reworded here; the
        calendar invite and links stay as they are.
      </p>
    </div>
  );
}
