"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState, useTransition } from "react";
import { Callout } from "@/components/callout";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows } from "@/components/setup-parts";
import { Button } from "@/components/ui";
import { choosePackage } from "./actions";
import { ROW, RowWords } from "./payment-actions";

export type PackageOption = {
  code: string;
  name: string;
  price: string;
  line: string;
  current: boolean;
  /** The pilot's last day on it, when it's another day than now. */
  day: string | null;
  /** More people sign in to help than it includes. */
  overTeam: { using: number; included: number } | null;
};

/** "Change package" (a pilot: it changes at once) or "Choose a package" (after it: a request to us), and what happened. */
export function ChoosePackage({ mode, options, now, filled, openAtFirst, label, row = false }: { mode: "switch" | "ask" | "order"; options: PackageOption[]; now: string; filled: boolean; openAtFirst: boolean; /** The button's words, when choosing is the first step of something else ("Set up payment"). */ label?: string; /** A row of the card's list, when the card has another main button. */ row?: boolean }) {
  const [open, setOpen] = useState(openAtFirst);
  const [pick, setPick] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string; name: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const picked = options.find((o) => o.code === pick) ?? null;
  const router = useRouter();
  /** Card payment is on: the package they pick opens its order page. */
  const order = mode === "order";
  const change = mode === "switch";
  const show = () => {
    setPick(null);
    setError(null);
    setOpen(true);
  };
  function save() {
    if (saving) return;
    if (!picked || picked.current) return setError(picked ? `You're on ${picked.name} now. Choose another package.` : "Choose a package");
    setError(null);
    if (order) return startSaving(() => router.push(`/dashboard/order?package=${picked.code}`));
    startSaving(async () => {
      try {
        const res = await choosePackage(picked.code);
        // Shown together with the card's new package, not before it.
        startTransition(() => {
          if (res.ok) {
            setDone({ status: res.status, name: picked.name });
            setOpen(false);
          } else setError(res.error);
        });
      } catch {
        startTransition(() => setError("You lost your internet connection. Try again when you're back online."));
      }
    });
  }
  return (
    <>
      {done && (
        <div role="status" className="mt-3">
          <Callout tone="success">
            {done.status === "asked" ? (
              <>
                <strong className="font-semibold">We got your request for {done.name}.</strong> A real person replies within a day. Nothing is charged now.
              </>
            ) : done.status === "already" ? (
              <>
                <strong className="font-semibold">We already have your request for {done.name}.</strong> A real person replies within a day.
              </>
            ) : (
              <>
                <strong className="font-semibold">You&apos;re on {done.name} now.</strong> Everything you made is still here.
              </>
            )}
          </Callout>
        </div>
      )}
      {row ? (
        <button type="button" className={ROW} onClick={show}>
          <RowWords label={change || options.some((o) => o.current) ? "Change package" : "See packages"} />
        </button>
      ) : (
        <Button type="button" variant={filled ? "primary" : "secondary"} className="mt-4 w-full" onClick={show}>
          {label ?? (change || (order && options.some((o) => o.current)) ? "Change package" : "Choose a package")}
        </Button>
      )}
      <SetupDrawer
        open={open}
        title={change ? "Change your package" : "Choose a package"}
        sub={change ? `You're on ${now} now` : order ? "You see every amount and date before you pay" : "We'll help you set up payment. Nothing is charged now."}
        onClose={() => setOpen(false)}
        guard={false}
        onEnter={save}
        foot={
          <DrawerFoot>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={save}>
              {saving ? (order ? "Opening…" : "Saving…") : change ? "Change package" : order ? "Continue" : "Ask for it"}
            </Button>
          </DrawerFoot>
        }
      >
        <ChoiceRows
          name="account-package"
          legend="Packages"
          hint="A license is for each person who helps you run events. Volunteers and families never need one."
          items={options.map((o) => ({
            value: o.code,
            label: o.current ? `${o.name} (yours now)` : o.name,
            sub: (
              <>
                <span className="block text-foreground">{o.price}</span>
                {o.line}
                {o.day && <span className="block text-foreground">Your pilot would run through {o.day}</span>}
              </>
            ),
          }))}
          value={pick}
          onChange={(code) => {
            setPick(code);
            setError(null);
          }}
          error={error}
        />
        {change && picked && !picked.current && (
          <Callout tone="success" className="mt-4">
            It changes right away, and you can change it again during your pilot. Events you&apos;ve published stay live.
            {!options.some((o) => o.current) && ` ${now} isn't on this list, so write to us if you want it back.`}
            {picked.overTeam &&
              ` You're using ${picked.overTeam.using} licenses, and ${picked.name} includes ${picked.overTeam.included}. Everyone keeps their access, but nobody new can be added.`}
          </Callout>
        )}
      </SetupDrawer>
    </>
  );
}
