"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Field, Input } from "@/components/ui";
import { setPaymentSwitch } from "./actions";

type Which = "card" | "monthly" | "tax";

const NAME: Record<Which, string> = { card: "Card payment", monthly: "Monthly payment", tax: "Sales tax" };

/**
 * The payment switches, all off to start: card payment (B2: the order page, Account, Publish, and first sign-in show
 * paying only while it's on), monthly payment (which needs it), and sales tax (#11: Stripe works it out, and the order
 * page asks for a ZIP and a tax exemption).
 */
export function PaymentSwitches({ card, monthly, tax, stripe }: { card: boolean; monthly: boolean; tax: boolean | null; stripe: "off" | "test" | "live" }) {
  const [asking, setAsking] = useState<{ which: Which; on: boolean } | null>(null);
  const value: Record<Which, boolean> = { card, monthly, tax: tax === true };
  return (
    <section aria-labelledby="payments-title" className="max-w-3xl rounded-md border border-border bg-surface">
      <h2 id="payments-title" className="border-b border-border px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
        Payments
      </h2>
      <div className="space-y-3 p-3">
        {(["card", "monthly", ...(tax === null ? [] : ["tax"])] as Which[]).map((which) => {
          // Monthly can't go on while card payment is off.
          const blocked = which === "monthly" && !card;
          return (
            <div key={which} className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p id={`pay-${which}`} className="w-40 text-sm font-semibold">
                {NAME[which]}
              </p>
              <div role="radiogroup" aria-labelledby={`pay-${which}`} className="inline-flex rounded-md border border-field-border p-0.5">
                {[
                  { v: false, label: "Off" },
                  { v: true, label: "On" },
                ].map((o) => {
                  const off = o.v && (blocked || stripe === "off");
                  return (
                    <button
                      key={o.label}
                      type="button"
                      role="radio"
                      aria-checked={value[which] === o.v}
                      disabled={off}
                      onClick={() => value[which] !== o.v && setAsking({ which, on: o.v })}
                      className={`min-h-10 rounded-sm px-4 text-sm font-semibold ${
                        value[which] === o.v ? "bg-brand text-brand-foreground" : off ? "cursor-not-allowed text-disabled" : "text-foreground hover:bg-background"
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
              {blocked && <p className="text-sm">Switch card payment on first.</p>}
            </div>
          );
        })}
        <p className="text-sm">
          {stripe === "off"
            ? "Stripe's keys aren't added to this site yet, so these stay off. The setup guide is docs/STRIPE-SETUP.md."
            : stripe === "test"
              ? "Stripe is in test mode here: no real money moves."
              : "Stripe is set up with live keys."}{" "}
          Accounts see how to pay only while card payment is on.
        </p>
      </div>
      {asking && <Confirm which={asking.which} on={asking.on} cardOn={card} monthlyOn={monthly} onClose={() => setAsking(null)} />}
    </section>
  );
}

function Confirm({ which, on, cardOn, monthlyOn, onClose }: { which: Which; on: boolean; cardOn: boolean; monthlyOn: boolean; onClose: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const save = () =>
    start(async () => {
      setError(null);
      try {
        const r = await setPaymentSwitch(which, on, note);
        if ("error" in r) return setError(r.error);
      } catch {
        return setError("Couldn't save. Check your connection and try again.");
      }
      router.refresh();
      onClose();
    });
  const name = NAME[which].toLowerCase();
  return (
    // The shared window's question shape (src/components/setup-drawer.tsx).
    <SetupDrawer
      open
      shape="center"
      size="lg"
      title={on ? `Switch ${name} on?` : `Switch ${name} off?`}
      onClose={onClose}
      foot={
        <DrawerFoot stack>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold"
          >
            {on ? "Keep it off" : "Keep it on"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground disabled:cursor-wait"
          >
            {saving ? "Saving…" : on ? "Switch it on" : "Switch it off"}
          </button>
        </DrawerFoot>
      }
    >
      <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
        {on ? (
          <li>
            {which === "card"
              ? "Account Hosts can pay for passes and packages right away: on their Account page, at Publish, and at first sign-in for offers that ask."
              : which === "monthly"
                ? "Account Hosts can pay for a package monthly, by card."
                : "Stripe adds sales tax to every new charge. First, add your head office and a Texas registration in Stripe (Settings, Tax). Without them, the order page can't work out an amount."}
          </li>
        ) : (
          <li>
            {which === "card"
              ? "No one can start a new card payment. Payments already made, and monthly payments already running, carry on in Stripe."
              : which === "monthly"
                ? "No one can start monthly. Monthly payments already running carry on until they're canceled."
                : "New charges have no sales tax, and the order page stops asking for a ZIP."}
          </li>
        )}
        {!on && which === "card" && cardOn && monthlyOn && <li>Monthly payment switches off too.</li>}
        <li>You can change it back at any time. It&apos;s in the activity log.</li>
      </ul>
      <Field label="Note for the activity log (optional)" className="mt-3">
        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </SetupDrawer>
  );
}
