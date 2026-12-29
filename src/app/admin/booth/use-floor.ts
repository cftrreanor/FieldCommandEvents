"use client";

import { useCallback, useEffect, useState } from "react";
import type { BoothFloor } from "@/lib/booth-floor";

const POLL_MS = 10_000;

/**
 * The booth as it is now: asked for every 10 seconds, when the page comes back to the front, and right after a tap
 * (`refresh`). `now` runs by the server's clock. With no connection, what's showing stays, and `stale` says so.
 */
export function useFloor(start: BoothFloor) {
  const [floor, setFloor] = useState(start);
  const [ahead, setAhead] = useState(() => new Date(start.now).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(start.now));
  const [stale, setStale] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/admin/booth/floor", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(String(res.status));
      const f = (await res.json()) as BoothFloor;
      setFloor(f);
      setAhead(new Date(f.now).getTime() - Date.now());
      setNow(new Date(f.now));
      setStale(false);
      return f;
    } catch {
      setStale(true);
      return null;
    }
  }, []);
  useEffect(() => {
    const t = setInterval(refresh, POLL_MS);
    const back = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date(Date.now() + ahead)), 1000);
    return () => clearInterval(t);
  }, [ahead]);
  return { floor, now, stale, refresh };
}
