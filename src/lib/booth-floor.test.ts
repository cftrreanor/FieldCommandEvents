// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { drawStatus, laptopOffline, minutesLeft, pickPrize, readCode, screenView, shortTimes, stillWaiting, wheelNames, type ScreenDraw, type Stock } from "./booth-floor.ts";

const at = (s: string) => new Date(`2027-02-11T${s}-06:00`);
const iso = (s: string) => at(s).toISOString();
const stock: Stock[] = [
  { id: "a", name: "Tote bag", audience: "adults", left: 3 },
  { id: "b", name: "Pen", audience: "both", left: 1 },
  { id: "c", name: "Sticker", audience: "students", left: 5 },
  { id: "d", name: "Lanyard", audience: "adults", left: 0 },
];

test("an offline spin picks from what's left on the right wheel, weighted", () => {
  const n: Record<string, number> = {};
  for (let i = 0; i < 400; i++) n[pickPrize(stock, false, i / 400)!.name] = (n[pickPrize(stock, false, i / 400)!.name] ?? 0) + 1;
  assert.deepEqual(n, { "Tote bag": 300, Pen: 100 });
  assert.equal(pickPrize(stock, true, 0.99)!.name, "Sticker");
  assert.equal(pickPrize(stock.map((p) => ({ ...p, left: 0 })), false, 0.5), null);
  assert.deepEqual(wheelNames(stock, false), ["Tote bag", "Pen"]);
});

test("a timed winner's time runs out on the minute", () => {
  const d = { status: "waiting" as const, until: iso("15:12:00") };
  assert.equal(drawStatus(d, at("15:11:59")), "waiting");
  assert.equal(drawStatus(d, at("15:12:00")), "late");
  assert.equal(drawStatus({ ...d, status: "won" }, at("15:20:00")), "won");
  assert.equal(minutesLeft(d.until, at("15:11:59")), "1 minute left");
  assert.equal(minutesLeft(d.until, at("15:02:00")), "10 minutes left");
});

test("the laptop is offline after 90 quiet seconds, and only while the booth is open", () => {
  const f = { laptop: { started_at: iso("09:00:00"), last_seen_at: iso("14:41:00"), waiting: 0 } };
  assert.equal(laptopOffline(f, at("14:42:00"), true), false);
  assert.equal(laptopOffline(f, at("14:42:31"), true), true);
  assert.equal(laptopOffline(f, at("14:42:31"), false), false);
  assert.equal(laptopOffline({ laptop: null }, at("14:42:31"), true), false);
});

test("codes are read however they're typed, and a link isn't one", () => {
  assert.equal(readCode(" k7m-4qx "), "K7M4QX");
  assert.equal(readCode("https://example.org/K7M4QX"), null);
  assert.equal(readCode("K7M4"), null);
});

const draw = (id: string, o: Partial<ScreenDraw>): ScreenDraw => ({ id, name: `${id} W.`, kind: "now", until: null, status: "waiting", drawn_at: iso("15:00:00"), decided_at: null, reel: [], ...o });

test("the booth screen shows the newest thing", () => {
  const now = at("15:05:00");
  const dana = draw("Dana", { kind: "timed", until: iso("15:12:00"), drawn_at: iso("15:02:00") });
  assert.deepEqual(screenView({ armed: null, draws: [] }, now), { show: "idle" });
  assert.deepEqual(screenView({ armed: "timed", draws: [dana] }, now), { show: "armed", kind: "timed" });
  assert.equal(screenView({ armed: null, draws: [dana] }, now).show, "timed");
  const marcus = draw("Marcus", { drawn_at: iso("15:04:00") });
  assert.deepEqual(screenView({ armed: null, draws: [marcus, dana] }, now), { show: "drawn", draw: marcus });
  assert.deepEqual(stillWaiting({ draws: [marcus, dana] }, now, "Marcus"), [dana]);
  const won = { ...marcus, status: "won" as const, decided_at: iso("15:04:30") };
  assert.equal(screenView({ armed: null, draws: [won, dana] }, now).show, "won");
  // Two minutes later it's back to who's on their way, and after their time runs out, to the next drawing.
  assert.equal(screenView({ armed: null, draws: [won, dana] }, at("15:06:31")).show, "timed");
  assert.equal(screenView({ armed: null, draws: [won, dana] }, at("15:12:00")).show, "idle");
  assert.equal(screenView({ armed: null, draws: [{ ...marcus, status: "not_here" }] }, now).show, "idle");
});

test("the drawing times, short", () => {
  const d = (day: string, drawing: string) => ({ day, opens: "09:00", closes: "17:00", drawing });
  assert.equal(shortTimes([d("2027-02-11", "15:00"), d("2027-02-12", "15:00"), d("2027-02-13", "11:30")]), "Thu and Fri at 3:00 PM, Sat at 11:30 AM");
});
