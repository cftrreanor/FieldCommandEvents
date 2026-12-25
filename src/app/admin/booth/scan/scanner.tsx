"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { Field, Input } from "@/components/ui";
import { prizeWord } from "@/lib/booth";
import { readCode, type SpinCard } from "@/lib/booth-floor";
import { findCode, pickUp } from "../floor-actions";
import { Warn } from "../notes";

/** The camera looks for a code this often. */
const LOOK_MS = 150;
/** Pictures are read at this size: plenty for a code on a phone, and quick. */
const LOOK_PX = 640;

/**
 * The code the camera saw last, kept between this page and the code's own. The phone is usually still in front of the
 * camera after a prize is handed over, so the same code isn't opened again until it's been out of sight for a bit.
 */
const seen = { code: "", at: 0 };
const OUT_OF_SIGHT_MS = 4000;
const same = (text: string) => readCode(text) ?? text;

type Camera = "starting" | "on" | "blocked" | "none";

/** Reads claim codes with the phone's camera. Only the code leaves the phone, never a picture. */
export function Scanner({ campaign, handed }: { campaign: string; handed: SpinCard | null }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<Camera>("starting");
  const [round, setRound] = useState(0);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ title: string; more: string } | null>(null);
  const [done, setDone] = useState(handed);
  const [undone, setUndone] = useState<SpinCard | null>(null);
  const looking = useRef(false);
  const look = useCallback(
    async (text: string) => {
      if (looking.current) return;
      looking.current = true;
      setBusy(true);
      setProblem(null);
      const res = await findCode(campaign, text).catch(() => ({ error: "We couldn't reach our server. Check your connection, then try again." }));
      setBusy(false);
      seen.code = same(text);
      seen.at = Date.now();
      if ("code" in res && res.code) return router.push(`/admin/booth/scan/${res.code}`);
      looking.current = false;
      setDone(null);
      setUndone(null);
      setProblem(
        "error" in res
          ? { title: "We couldn't look up that code", more: res.error }
          : { title: "We don't know this code", more: "Ask them to open their prize page, or find them by name or email." },
      );
    },
    [campaign, router],
  );

  useEffect(() => {
    let over = false;
    let stream: MediaStream | null = null;
    let t: ReturnType<typeof setTimeout>;
    if (handed) seen.code = handed.code;
    const stop = () => stream?.getTracks().forEach((x) => x.stop());
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setCamera("none");
      try {
        const [got, { default: jsQR }] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }), import("jsqr")]);
        stream = got;
        if (over) return stop();
        const v = video.current!;
        v.srcObject = stream;
        await v.play().catch(() => {});
        setCamera("on");
        // Its few seconds start once the camera can see.
        if (seen.code) seen.at = Date.now();
        const canvas = document.createElement("canvas");
        const paint = canvas.getContext("2d", { willReadFrequently: true })!;
        const read = () => {
          if (over) return;
          if (!looking.current && v.videoWidth && document.visibilityState === "visible") {
            const k = Math.min(1, LOOK_PX / Math.max(v.videoWidth, v.videoHeight));
            canvas.width = Math.round(v.videoWidth * k);
            canvas.height = Math.round(v.videoHeight * k);
            paint.drawImage(v, 0, 0, canvas.width, canvas.height);
            const text = jsQR(paint.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })?.data;
            if (text && same(text) === seen.code && Date.now() - seen.at < OUT_OF_SIGHT_MS) seen.at = Date.now();
            else if (text) void look(text);
          }
          t = setTimeout(read, LOOK_MS);
        };
        read();
      } catch (e) {
        stop();
        const name = (e as { name?: string }).name;
        if (!over) setCamera(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : "none");
      }
    })();
    return () => {
      over = true;
      clearTimeout(t);
      stop();
    };
  }, [look, round, handed]);

  const find = (e: FormEvent) => {
    e.preventDefault();
    if (!readCode(typed)) return setProblem({ title: "Check the code", more: "It has 6 letters and numbers, like K7M-4QX." });
    void look(typed);
  };
  const undo = async () => {
    if (!done || busy) return;
    setBusy(true);
    const res = await pickUp(done.spin, true).catch(() => ({ error: "Check your connection, then try again." }));
    setBusy(false);
    if ("error" in res) return setProblem({ title: "We couldn't undo that", more: res.error });
    seen.code = "";
    setProblem(null);
    setUndone(done);
    setDone(null);
  };
  const ok = "flex items-start gap-2 rounded-lg bg-success-soft px-4 py-3 text-sm";

  return (
    <div className="mt-4 space-y-4">
      <div role="status">
        {done && (
          <div className={ok}>
            <span aria-hidden className="font-semibold text-success">
              ✓
            </span>
            <div>
              <p>
                <span className="font-semibold">{done.name}</span> picked up their {prizeWord(done.prize)}
              </p>
              <button type="button" onClick={undo} className={`${LINK} min-h-11`}>
                Undo<span className="sr-only"> marking {done.name}&apos;s prize as picked up</span>
              </button>
            </div>
          </div>
        )}
        {undone && (
          <p className={ok}>
            <span>
              <span className="font-semibold">{undone.name}</span> can still pick up their {prizeWord(undone.prize)}
            </span>
          </p>
        )}
      </div>
      <div role="alert">
        {problem && (
          <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm">
            <p className="font-semibold text-danger">{problem.title}</p>
            <p>{problem.more}</p>
          </div>
        )}
      </div>
      {camera === "blocked" || camera === "none" ? (
        <>
          <Warn>
            <p className="font-semibold">{camera === "blocked" ? "Your camera is turned off for this site" : "We can't find a camera"}</p>
            <p>{camera === "blocked" ? "To turn it on, allow the camera for this site in your phone's browser settings, then try again." : "Type the code, or find them by name or email."}</p>
          </Warn>
          <button
            type="button"
            onClick={() => {
              setCamera("starting");
              setRound(round + 1);
            }}
            className={`${OUTLINE} w-full`}
          >
            Try the camera again
          </button>
        </>
      ) : (
        <>
          <div className="relative h-[300px] w-full overflow-hidden rounded-lg bg-[#071a31]">
            <video ref={video} muted playsInline aria-label="Your camera" className="size-full object-cover" />
            <div aria-hidden className="absolute left-1/2 top-1/2 size-[200px] -translate-x-1/2 -translate-y-1/2 rounded-lg border-4 border-white" />
            {(camera === "starting" || busy) && <p className="absolute inset-x-0 bottom-4 text-center text-sm font-semibold text-white">{busy ? "Looking it up…" : "Starting your camera…"}</p>}
          </div>
          <p className="text-center text-sm">Point your camera at the QR code on their screen</p>
        </>
      )}
      <form onSubmit={find} className="flex items-end gap-2">
        <Field label="Or type the code" className="min-w-0 flex-1">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="go" maxLength={12} className="font-mono uppercase" />
        </Field>
        {typed.trim() && (
          <button type="submit" className={FILLED}>
            Check
          </button>
        )}
      </form>
      <Link href="/admin/booth/scan/find" className={`${OUTLINE} w-full`}>
        Find by name or email
      </Link>
    </div>
  );
}
