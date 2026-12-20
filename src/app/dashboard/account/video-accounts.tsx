"use client";

import { useState, useTransition } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui";
import type { VideoProvider } from "@/lib/video-accounts";
import { disconnectVideo } from "./actions";

/** Disconnect, after the confirm that says what happens (screen 6). */
export function DisconnectVideo({ provider, name }: { provider: VideoProvider; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ask = async () => {
    const ok = await confirmDialog({
      title: `Disconnect ${name}?`,
      message: `We stop making and moving meetings in your ${name} account.`,
      bullets: [
        "Families already booked keep their links",
        `If one of them reschedules, their meeting in ${name} won’t move. We’ll tell you so you can send them the new time.`,
        "New bookings wait for a link until you connect again or pick one link for everyone",
        `Meetings we made stay in your ${name} account for you to delete`,
      ],
      confirmLabel: `Disconnect ${name}`,
      cancelLabel: "Keep connected",
      danger: true,
      cancelIsMain: true,
    });
    if (!ok) return;
    start(async () => {
      const res = await disconnectVideo(provider);
      setError(res.error ?? null);
    });
  };
  return (
    <div className="flex flex-col items-end">
      <Button type="button" variant="quiet-danger" onClick={ask} disabled={pending} aria-label={`Disconnect ${name}`}>
        {pending ? "Disconnecting…" : "Disconnect"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
