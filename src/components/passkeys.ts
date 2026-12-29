"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const never = () => () => {};
/** Whether this browser can use passkeys. True while the page is still loading, so nothing jumps on the phones that can. */
export const usePasskeySupport = () => useSyncExternalStore(never, () => typeof window.PublicKeyCredential === "function", () => true);

/**
 * Setting up a passkey, or signing in with one: the device asks for a face, a fingerprint, or its passcode, and only
 * Supabase hears the answer. `done` runs once it worked, and says true when it's leaving the page (the button stays busy);
 * `failed` covers a cancel too, which browsers don't tell apart. `already`: this device or browser said it has one for them.
 */
export function usePasskey(kind: "add" | "signIn", done: () => Promise<boolean>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [already, setAlready] = useState(false);
  // Loaded with the page, not on the tap: Safari only asks for a passkey right after a tap.
  const client = useRef<Promise<typeof import("@/lib/supabase/client")> | null>(null);
  useEffect(() => {
    client.current ??= import("@/lib/supabase/client");
  }, []);
  const go = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setAlready(false);
    try {
      const { auth } = (await (client.current ??= import("@/lib/supabase/client"))).createClient();
      const { error } = kind === "add" ? await auth.registerPasskey() : await auth.signInWithPasskey();
      if (error) throw error;
    } catch (error) {
      client.current = null;
      setAlready((error as { code?: string }).code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED");
      setFailed(true);
      return setBusy(false);
    }
    // It worked, whatever happens next.
    if (!(await done().catch(() => false))) setBusy(false);
  }, [busy, kind, done]);
  return { go, busy, failed, already };
}
