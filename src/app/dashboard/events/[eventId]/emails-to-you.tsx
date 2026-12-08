"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { digestLine, digestParts, type DigestPrefs } from "@/lib/notify-kinds";
import { saveMyDigestPrefs } from "@/app/dashboard/notify-actions";

// "Emails to you" on a published volunteer event's page (spec 2026-12-08, 12c; screens 38–42, 57): your own daily
// summary, for anyone who manages the event, co-hosts included. Hosts still choose who gets it in Event settings.
// Turning it off keeps you on the list with nothing checked, so you can turn it back on here without a Host.

const ON: DigestPrefs = { new_bookings: true, changes: true, cancellations: true };

export function EmailsToYou({
  eventId,
  receiving,
  prefs,
  hostsLink,
}: {
  eventId: string;
  /** A Host picked you for the daily summary in Event settings. */
  receiving: boolean;
  prefs: DigestPrefs;
  /** For hosts: Event settings, Emails and reminders, Who gets notifications. */
  hostsLink?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(prefs);
  const [asking, setAsking] = useState<"off" | "discard" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const off = !Object.values(prefs).some(Boolean);
  const parts = digestParts("volunteer");
  const dirty = parts.some((p) => value[p.key] !== prefs[p.key]);

  const start = (from: DigestPrefs) => {
    setValue(from);
    setAsking(null);
    setProblem(null);
    setOpen(true);
  };
  const shut = () => {
    setOpen(false);
    setAsking(null);
    setValue(prefs);
  };
  const close = () => (dirty ? setAsking("discard") : shut());
  const save = async (confirmed = false) => {
    if (busy.current) return;
    if (!Object.values(value).some(Boolean) && !confirmed) return setAsking("off");
    busy.current = true;
    setSaving(true);
    const form = new FormData();
    for (const p of parts) if (value[p.key]) form.append("digest", p.key);
    const r = await saveMyDigestPrefs(eventId, {}, form).catch(() => ({ error: "Couldn't save. Check your connection" }));
    busy.current = false;
    setSaving(false);
    if ("error" in r && r.error) {
      setAsking(null);
      return setProblem(r.error);
    }
    setOpen(false);
    setAsking(null);
    router.refresh();
  };

  return (
    <section id="emails" aria-labelledby="emails-heading" className="mt-10 scroll-mt-6">
      <h2 id="emails-heading" className="text-xl font-semibold">
        Emails to you
      </h2>
      <div className="mt-2 rounded-lg border border-border bg-surface px-4 py-1 text-sm">
        {!receiving ? (
          hostsLink ? (
            <p className="py-2.5">
              You don&apos;t get the daily summary ·{" "}
              <Link href={hostsLink} className={`${LINK} inline-flex min-h-11 items-center`}>
                Choose who gets it
              </Link>
            </p>
          ) : (
            <p className="py-3">You don&apos;t get the daily summary. A Host can add you in Event settings, under Emails and reminders</p>
          )
        ) : off ? (
          <p className="py-2.5">
            Daily summary: off ·{" "}
            <button type="button" onClick={() => start(ON)} aria-label="Turn on your daily summary" className={`${LINK} inline-flex min-h-11 items-center`}>
              Turn on
            </button>
          </p>
        ) : (
          <p className="py-2.5">
            Daily summary: {digestLine("volunteer", prefs)} ·{" "}
            <button type="button" onClick={() => start(prefs)} aria-label="Change your daily summary" className={`${LINK} inline-flex min-h-11 items-center`}>
              Change
            </button>
          </p>
        )}
      </div>
      <SetupDrawer
        open={open}
        title="Your daily summary"
        sub="One email a day, on days with changes"
        onClose={close}
        asking={
          asking === "off" ? (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">Turn off your daily summary?</span> You can turn it back on here any time
              </p>
              <div className="flex gap-3 [&>*]:flex-1">
                <button type="button" onClick={() => void save(true)} className={OUTLINE}>
                  Turn it off
                </button>
                <button type="button" onClick={() => setAsking(null)} className={FILLED}>
                  Keep it on
                </button>
              </div>
            </div>
          ) : asking === "discard" ? (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">Discard your changes to your daily summary?</span> They aren&apos;t saved
              </p>
              <div className="flex gap-3 [&>*]:flex-1">
                <button type="button" onClick={shut} className={OUTLINE}>
                  Discard
                </button>
                <button type="button" onClick={() => setAsking(null)} className={FILLED}>
                  Keep editing
                </button>
              </div>
            </div>
          ) : undefined
        }
        foot={
          <DrawerFoot
            note={
              problem ? (
                <p role="alert" className="text-sm font-semibold text-danger">
                  <span aria-hidden>▲ </span>
                  {problem}
                </p>
              ) : undefined
            }
          >
            <button type="button" onClick={close} className={OUTLINE}>
              Cancel
            </button>
            <button type="button" onClick={() => void save()} aria-disabled={saving || undefined} className={FILLED}>
              {saving ? "Saving…" : "Save"}
            </button>
          </DrawerFoot>
        }
      >
        <fieldset>
          <legend className="text-sm font-semibold">What it includes</legend>
          <div className="mt-1 grid">
            {parts.map((p) => (
              <label key={p.key} className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={value[p.key]}
                  onChange={(e) => {
                    setValue({ ...value, [p.key]: e.target.checked });
                    setAsking(null);
                  }}
                  className="h-5 w-5 shrink-0 accent-[var(--brand)]"
                />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>
      </SetupDrawer>
    </section>
  );
}
