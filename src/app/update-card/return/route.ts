import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { orderWho } from "@/lib/order-server";
import { cardReturned } from "@/lib/self-serve";

export const maxDuration = 60;

/** Back from Stripe's page with a new card: use it, charge what's unpaid, and say what happened (#26). */
export async function GET(request: NextRequest) {
  const origin = await getOrigin();
  let org: string | null = null;
  let result = "wait";
  try {
    const done = await cardReturned(request.nextUrl.searchParams.get("session_id") ?? "");
    org = done?.org ?? null;
    // Still open: they came back without saving one.
    result = done?.result === "open" ? "left" : (done?.result ?? "trouble");
  } catch (e) {
    // Stripe's event finishes it too.
    console.error("Taking over a new card failed; the webhook tries too", e);
  }
  const user = await getUser();
  const who = user && (await orderWho(user));
  const mine = who?.isHost && (org === null || who.org.id === org);
  const to = mine ? `/dashboard/account${result === "left" || result === "trouble" ? "" : `?card=${result}`}` : `/update-card?card=${result}`;
  return NextResponse.redirect(new URL(to, origin), { status: 303, headers: { "Cache-Control": "no-store" } });
}
