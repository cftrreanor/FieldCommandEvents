import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelInvite, cancelLines, cancelRows, cancelVars, type CancelEmailRow, type CanceledEvent } from "./event-cancel-email-words.ts";
import { checkSystemText, SYSTEM_EMAILS, systemEmailWords } from "./system-emails.ts";

const ev: CanceledEvent = { name: "Spring Carnival", timezone: "America/Chicago", starts_on: "2028-04-15", ends_on: "2028-04-15", meeting: false, emailed: true, note: "The gym flooded." };
const row: CancelEmailRow = {
  id: "1", event_id: "e", kind: "volunteer", to_email: "val@example.com", greet_name: "Val",
  details: [{ who: "Val One", shifts: [{ name: "Ticket booth: Early", starts: "2028-04-15T14:00:00Z", ends: "2028-04-15T16:00:00Z" }], items: ["Brownies"] }],
  invite: { uid: "a1@fieldcommandevents.com", sequence: 3, title: "Volunteer: Ticket booth (Spring Carnival)", name: "Val One", starts: "2028-04-15T14:00:00Z", ends: "2028-04-15T16:00:00Z" },
};

test("the invite comes off: the same event, a higher number, canceled", () => {
  const i = cancelInvite(row, ev)!;
  assert.equal(i.method, "CANCEL");
  for (const has of ["METHOD:CANCEL", "UID:a1@fieldcommandevents.com", "SEQUENCE:3", "STATUS:CANCELLED", "DTSTART;TZID=America/Chicago:20280415T090000"]) assert.ok(i.content.includes(has), has);
  const day = cancelInvite({ to_email: "val@example.com", invite: { uid: "items-v-e@fieldcommandevents.com", sequence: 9, title: null, items: ["Brownies"], name: "Val One", day: "2028-04-15" } }, ev)!;
  assert.ok(day.content.includes("DTSTART;VALUE=DATE:20280415") && day.content.includes("SUMMARY:Bring: Brownies (Spring Carnival)"));
  assert.equal(cancelInvite({ to_email: "x@example.com", invite: null }, ev), null);
});

test("what they had, and named when it's for several people", () => {
  assert.deepEqual(cancelRows(row, ev.timezone).map((r) => r.title), ["Ticket booth: Early", "You were bringing"]);
  assert.equal(cancelRows(row, ev.timezone)[0].detail, "Sat, Apr 15, 9:00 AM – 11:00 AM CDT");
  const two = { ...row, details: [...row.details, { who: "Kid O.", shifts: row.details[0].shifts, items: [] }] };
  assert.deepEqual(cancelRows(two, ev.timezone).map((r) => r.title), ["Val One: Ticket booth: Early", "Val One was bringing", "Kid O.: Ticket booth: Early"]);
});

test("the note goes in worded emails only, and the team hears whether people were emailed", () => {
  assert.equal(cancelLines(row, ev, "Dana")[0], "A note from the organizer: The gym flooded.");
  assert.deepEqual(cancelLines({ ...row, kind: "calendar" }, ev, null), []);
  assert.match(cancelLines({ ...row, kind: "team", invite: null }, { ...ev, note: null, emailed: false }, null)[0], /weren't emailed/);
});

test("every email's starting words fill in, with nothing left over", () => {
  const all = SYSTEM_EMAILS.filter((e) => e.group === "Canceled events");
  assert.deepEqual(all.map((e) => e.key).sort(), ["booking", "calendar", "director", "family", "team", "volunteer"].map((k) => `event_canceled_${k}`));
  for (const e of all) {
    assert.equal(checkSystemText(e, e.starting), null, e.key);
    const kind = e.key.replace("event_canceled_", "") as CancelEmailRow["kind"];
    const w = systemEmailWords(e, e.starting, cancelVars({ ...row, kind }, ev, "Westfield PTO"));
    assert.doesNotMatch([w.subject, w.heading, ...w.paragraphs].join(" "), /\{\{|undefined|!/);
  }
});
