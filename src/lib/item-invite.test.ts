// Run with: npm test (node's built-in test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIcs, dateStamp, googleCalendarUrl, sequenceNow } from "./ics.ts";
import { itemInviteDescription, itemInviteSummary, itemInviteUid, toItemIcsEvent, type ItemInvite } from "./item-invite.ts";

const invite: ItemInvite = {
  volunteerId: "11111111-1111-1111-1111-111111111111",
  eventId: "22222222-2222-2222-2222-222222222222",
  eventName: "Winter Carnival",
  timezone: "America/Chicago",
  day: "2027-01-10",
  venueName: "Maple Street School",
  venueAddress: "12 Maple St, Austin, TX",
  volunteerName: "Sam Rivera",
  volunteerEmail: "sam@example.com",
  manageUrl: "https://example.com/pass/abc",
  items: [
    { name: "5 lbs Clementines", station: "Snack table", note: "Peeled", hostNote: "Nut-free, please", dropOff: "Gym door" },
    { name: "Brownies", station: "Bake sale", note: null },
  ],
};

/** The lines of an .ics file, with folded lines put back together. */
const lines = (ics: string) => ics.replace(/\r\n[ \t]/g, "").split("\r\n");

test("summary: one item, two items, more, and long names", () => {
  assert.equal(itemInviteSummary([{ name: "5 lbs Clementines" }], "Winter Carnival"), "Bring: 5 lbs Clementines (Winter Carnival)");
  assert.equal(itemInviteSummary([{ name: "Brownies" }, { name: "Clementines" }], "Winter Carnival"), "Bring: Brownies, Clementines (Winter Carnival)");
  assert.equal(
    itemInviteSummary([{ name: "Brownies" }, { name: "Clementines" }, { name: "Napkins" }, { name: "Cups" }], "Fair"),
    "Bring: Brownies, Clementines, and 2 more (Fair)",
  );
  assert.equal(itemInviteSummary([{ name: "Brownies" }, { name: "Brownies" }], "Fair"), "Bring: Brownies (Fair)", "a name is said once");
  const long = "A".repeat(50);
  assert.equal(itemInviteSummary([{ name: long }, { name: "B".repeat(20) }], "Fair"), "Bring: 2 items (Fair)");
  assert.equal(itemInviteSummary([{ name: "C".repeat(80) }], "Fair"), `Bring: ${"C".repeat(57)}… (Fair)`);
  assert.equal(itemInviteSummary([], "Fair"), "Bring: Your items (Fair)");
});

test("description: each item with its list, drop-off, both notes, then the link", () => {
  assert.equal(
    itemInviteDescription(invite),
    [
      "Bringing: 5 lbs Clementines (Snack table)\nDrop-off: Gym door\nYour note: Peeled\nFrom the organizer: Nut-free, please",
      "Bringing: Brownies (Bake sale)",
      "Change or cancel: https://example.com/pass/abc",
    ].join("\n\n"),
  );
  assert.equal(
    itemInviteDescription({ items: [{ name: "Cups", station: "", note: "  ", dropOff: " ", hostNote: null }], manageUrl: "u" }),
    "Bringing: Cups\n\nChange or cancel: u",
    "blank parts are left out",
  );
});

test("an all-day invite on the event's first day", () => {
  const ics = buildIcs("REQUEST", toItemIcsEvent(invite, 42));
  const l = lines(ics);
  assert.ok(ics.endsWith("\r\n"));
  assert.ok(l.includes("METHOD:REQUEST"));
  assert.ok(l.includes(`UID:${itemInviteUid(invite.volunteerId, invite.eventId)}`));
  assert.equal(itemInviteUid(invite.volunteerId, invite.eventId), `items-${invite.volunteerId}-${invite.eventId}@fieldcommandevents.com`);
  assert.ok(l.includes("SEQUENCE:42"));
  assert.ok(l.includes("DTSTART;VALUE=DATE:20270110"));
  assert.ok(l.includes("DTEND;VALUE=DATE:20270111"), "ends the next day (not included)");
  assert.ok(!l.some((x) => x.startsWith("DTSTART;TZID") || x === "BEGIN:VTIMEZONE"), "a date, not a time");
  assert.ok(l.includes("SUMMARY:Bring: 5 lbs Clementines\\, Brownies (Winter Carnival)"));
  assert.ok(l.includes("LOCATION:Maple Street School\\, 12 Maple St\\, Austin\\, TX"));
  assert.ok(l.some((x) => x.startsWith("DESCRIPTION:Bringing: 5 lbs Clementines (Snack table)\\nDrop-off: Gym door")));
  assert.ok(l.includes("URL:https://example.com/pass/abc"));
  assert.ok(l.includes("TRANSP:TRANSPARENT"), "doesn't mark the whole day busy");
  assert.ok(l.includes("TRIGGER:-PT6H"), "reminder the evening before");
  assert.ok(l.some((x) => x.startsWith("ATTENDEE;CN=\"Sam Rivera\"") && x.endsWith("mailto:sam@example.com")));
  assert.ok(ics.split("\r\n").every((x) => new TextEncoder().encode(x).length <= 75), "long lines folded");
});

test("canceling: METHOD:CANCEL, no reminder", () => {
  const l = lines(buildIcs("CANCEL", toItemIcsEvent({ ...invite, items: [{ name: "Brownies", station: "", note: null }] }, 43)));
  assert.ok(l.includes("METHOD:CANCEL"));
  assert.ok(l.includes("STATUS:CANCELLED"));
  assert.ok(l.includes("SEQUENCE:43"));
  assert.ok(!l.includes("BEGIN:VALARM"));
});

test("a timed shift's invite is unchanged", () => {
  const l = lines(
    buildIcs("REQUEST", {
      uid: "a@fieldcommandevents.com",
      timezone: "America/Chicago",
      sequence: 1,
      start: new Date("2027-01-10T15:00:00Z"),
      end: new Date("2027-01-10T17:00:00Z"),
      summary: "Volunteer: Cashier (Winter Carnival)",
    }),
  );
  assert.ok(l.includes("DTSTART;TZID=America/Chicago:20270110T090000"));
  assert.ok(l.includes("BEGIN:VTIMEZONE"));
  assert.ok(l.includes("TRANSP:OPAQUE"));
  assert.ok(l.includes("TRIGGER:-PT1H"));
});

test("Google link: an all-day event uses YYYYMMDD/YYYYMMDD", () => {
  const url = new URL(googleCalendarUrl(toItemIcsEvent(invite)));
  assert.equal(url.searchParams.get("dates"), "20270110/20270111");
  assert.equal(url.searchParams.get("ctz"), null);
  assert.equal(url.searchParams.get("text"), "Bring: 5 lbs Clementines, Brownies (Winter Carnival)");
  const timed = new URL(
    googleCalendarUrl({ start: new Date("2027-01-10T15:00:00Z"), end: new Date("2027-01-10T17:00:00Z"), summary: "x", timezone: "America/Chicago" }),
  );
  assert.equal(timed.searchParams.get("dates"), "20270110T090000/20270110T110000");
  assert.equal(timed.searchParams.get("ctz"), "America/Chicago");
});

test("dates and sequence", () => {
  assert.equal(dateStamp("2027-12-31", 1), "20280101");
  assert.equal(dateStamp("2028-02-28", 1), "20280229");
  assert.equal(sequenceNow(Date.UTC(2026, 11, 1)), 0);
  assert.equal(sequenceNow(Date.UTC(2026, 11, 1, 0, 1)), 60);
  assert.ok(sequenceNow(Date.UTC(2094, 0, 1)) < 2 ** 31, "fits a 32-bit number");
  assert.ok(sequenceNow() < sequenceNow(Date.now() + 1000), "goes up");
});
