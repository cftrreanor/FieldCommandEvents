"use client";

import { createContext, useContext, type ReactNode } from "react";

/** What a public sign-up form needs for its trust words (trust signals, 2026-12-17): set once by the page. */
export type Trust = {
  /** The group running the event. */
  organizer: string;
  /** The event's last day (YYYY-MM-DD), for the deletion date. */
  lastDay: string;
  slug: string;
  /** Volunteers: the account keeps a 2-year history. */
  keepsHistory?: boolean;
};

const TrustContext = createContext<Trust | null>(null);

export function TrustProvider({ value, children }: { value: Trust; children: ReactNode }) {
  return <TrustContext.Provider value={value}>{children}</TrustContext.Provider>;
}

/** The page's trust words' facts, or a neutral stand-in (a form shown outside a sign-up page). */
export function useTrust(): Trust {
  return useContext(TrustContext) ?? { organizer: "The organizer", lastDay: "", slug: "" };
}
