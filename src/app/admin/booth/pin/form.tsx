"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/toaster";
import { setBoothPin } from "../floor-actions";
import { usePin } from "../pin-boxes";
import { SaveBar } from "../save-bar";

export function PinForm({ campaign }: { campaign: string }) {
  const router = useRouter();
  const { check, boxes } = usePin();
  const [error, setError] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const save = () => {
    const pin = check();
    if (!pin) return;
    setError(null);
    go(async () => {
      try {
        const res = await setBoothPin(campaign, pin);
        if (res.error) return setError(res.error);
        toast("New PIN saved");
        router.push("/admin/booth/hours");
      } catch {
        setError("We couldn't save that. Check your connection, then try again.");
      }
    });
  };
  return (
    <>
      <div className="mt-4 space-y-4">
        <p>Choose a new one if you forgot it, or if the laptop is locked. The old PIN stops working.</p>
        {boxes}
      </div>
      <SaveBar busy={busy} error={error} onSave={save} />
    </>
  );
}
