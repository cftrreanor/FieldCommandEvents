"use client";

import { brand } from "@/lib/brand";
import type { VideoJoin } from "@/lib/conferences";

// "How families join by video" on Where you'll meet (docs/design-specs/2026-12-20-video-links.md, screens 1–4): a
// Zoom or Google Meet meeting made for each booking, or today's one pasted link. Shown only to organizers who can
// connect Zoom or Google (the tester switch, lib/video-accounts).

export type VideoAccounts = {
  /** The providers this organizer can connect. */
  providers: ("zoom" | "google")[];
  /** Their own connections: the account's email, or "" when connected with none on file. */
  connected: Partial<Record<"zoom" | "google", string>>;
  /** Someone else (a Host or Co-host) already makes this event's meetings with that account, still connected. */
  ownerElsewhere: boolean;
  /** Zoom's sign-in comes back to this step. */
  returnTo: string;
  /** Zoom said no just now (?video=zoom-blocked). */
  blocked: boolean;
  /** Their name, as the meeting's title shows it. */
  name: string;
};

const NAME = { zoom: "Zoom", google: "Google Meet" } as const;
const ACCOUNT = { zoom: "Zoom", google: "Google" } as const;

/** The first pick (decision K4): a connected provider is picked for a new video event; otherwise one link. */
export function firstJoin(saved: VideoJoin | undefined, savedLink: string | null, v: VideoAccounts | undefined): VideoJoin {
  if (!v?.providers.length) return "one_link";
  if (saved && saved !== "one_link") return saved;
  if (savedLink) return "one_link";
  return v.providers.find((p) => v.connected[p] !== undefined) ?? "one_link";
}

export function VideoJoinChoice({
  v,
  join,
  onJoin,
  booker,
  bookers,
  title,
  child,
}: {
  v: VideoAccounts;
  join: VideoJoin;
  onJoin: (j: VideoJoin) => void;
  /** "family" or "person". */
  booker: string;
  bookers: string;
  /** "Conference" or "Meeting", as each meeting's title starts. */
  title: string;
  /** Conferences ask for a child's name; meetings never do. */
  child: boolean;
}) {
  const options: { value: VideoJoin; label: string; sub: string }[] = [
    ...v.providers.map((p) => ({
      value: p as VideoJoin,
      label: `A ${NAME[p]} meeting for each ${booker}${v.connected[p] !== undefined ? " (recommended)" : ""}`,
      sub: p === v.providers[0] ? `We make one when a ${booker} books, and update it if they reschedule or cancel` : `The same, with your ${ACCOUNT[p]} account`,
    })),
    { value: "one_link", label: "One link for everyone", sub: "Paste a Zoom, Meet, or Teams link and turn on its waiting room" },
  ];
  const picked = join === "zoom" || join === "google" ? join : null;
  const connectedAs = picked ? v.connected[picked] : undefined;
  const ready = picked && (connectedAs !== undefined || v.ownerElsewhere);
  return (
    <div className="space-y-3">
      <input type="hidden" name="videoJoin" value={join} />
      <fieldset>
        <legend className="text-sm font-semibold">How {bookers} join by video</legend>
        <div className="mt-2 space-y-2">
          {options.map((o) => (
            <label
              key={o.value}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${join === o.value ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-field-border"}`}
            >
              <input type="radio" name="videoJoinPick" value={o.value} checked={join === o.value} onChange={() => onJoin(o.value)} className="h-5 w-5 shrink-0 accent-[var(--brand)]" />
              <span className="text-sm">
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-muted">{o.sub}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {picked && v.blocked && !ready && (
        // Screen 3: the likely cause, and two ways forward. Nothing filled in is lost.
        <div role="alert" className="space-y-3 rounded-lg border border-warning bg-warning-soft p-4 text-sm">
          <p className="font-semibold text-warning">
            <span aria-hidden>◆ </span>
            {ACCOUNT[picked]} didn&apos;t let us connect
          </p>
          <p>
            {picked === "google"
              ? "Check that you allowed the calendar when Google asked. If your school manages your Google account, it may need to allow the app first."
              : "Your school may need to approve new Zoom apps first."}{" "}
            Nothing you filled in was lost.
          </p>
          <button type="button" onClick={() => onJoin("one_link")} className="min-h-11 rounded-md bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand-hover">
            Use one link for now
          </button>
          <p>
            <span className="font-semibold">Ask your tech team: </span>
            &ldquo;Please {picked === "google" ? `allow the ${brand.name} app for our Google accounts` : `approve the ${brand.name} app in the Zoom App Marketplace`}.
            It only makes and removes meetings for my {title.toLowerCase()}s.&rdquo;
          </p>
        </div>
      )}

      {picked && !ready && !v.blocked && (
        <div className="space-y-2 rounded-lg border border-border bg-surface p-4 text-sm">
          <p>Connect once for all your events. We only make and remove meetings for your bookings, and never see your password or other meetings.</p>
          <a
            href={`/api/video/${picked}/connect?return=${encodeURIComponent(v.returnTo)}`}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand-hover"
          >
            Connect {ACCOUNT[picked]}
          </a>
          <p className="text-muted">Opens {ACCOUNT[picked]} to sign in, then brings you back here. What you&apos;ve filled in stays.</p>
        </div>
      )}
      {picked && !ready && v.blocked && (
        <a href={`/api/video/${picked}/connect?return=${encodeURIComponent(v.returnTo)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
          Approved? Connect again
        </a>
      )}

      {picked && ready && (
        <div className="space-y-2 rounded-lg border border-border bg-surface p-4 text-sm">
          <p className="font-semibold text-success">✓ {ACCOUNT[picked]} connected</p>
          {connectedAs ? <p className="[overflow-wrap:anywhere]">{connectedAs}</p> : v.ownerElsewhere && <p>Meetings are made in the account of the person who chose this</p>}
          <p>
            <span className="font-semibold">{ACCOUNT[picked]} gets</span> &ldquo;{title} with {v.name}&rdquo; and the time, never a {booker}&apos;s{child ? " or child\u2019s" : ""} name
          </p>
          <p>
            {picked === "google" ? (
              <>
                <span className="font-semibold">Every meeting</span> asks people to wait until you let them in, and doesn&apos;t record automatically
              </>
            ) : (
              <>
                <span className="font-semibold">Every meeting has</span> a waiting room, a passcode, and recording off
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
