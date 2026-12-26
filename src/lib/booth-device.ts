import "server-only";
import { cookies } from "next/headers";
import { LAPTOP_COOKIE, SCREEN_COOKIE } from "@/lib/booth-floor";
import { newSecret, tokenHash } from "@/lib/kiosk";
import { parseKioskCookie } from "@/lib/kiosk-rules";

// The booth laptop's and monitor's passes: the volunteer kiosk's pattern (src/lib/kiosk.ts). Each device keeps a
// secret in its own httpOnly cookie, and the database keeps only its hash (20270313000000_tmea_booth.sql).

const NAME = { laptop: LAPTOP_COOKIE, screen: SCREEN_COOKIE };
type Kind = keyof typeof NAME;

/** This device's pass, as the database checks it, or null. */
export async function boothDevice(kind: Kind): Promise<{ p_device: string; p_token_hash: string } | null> {
  const c = parseKioskCookie((await cookies()).get(NAME[kind])?.value);
  return c && { p_device: c.run, p_token_hash: tokenHash(c.secret) };
}

/** Makes a pass with admin_start_booth_device(), run by the signed-in admin, and puts it on this device. */
export async function startBoothDevice(kind: Kind, start: (hash: string) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>) {
  const secret = newSecret();
  const { data, error } = await start(tokenHash(secret));
  if (error) return error;
  (await cookies()).set(NAME[kind], `${data}.${secret}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14 });
  return null;
}

export async function clearBoothDevice(kind: Kind) {
  (await cookies()).delete(NAME[kind]);
}
