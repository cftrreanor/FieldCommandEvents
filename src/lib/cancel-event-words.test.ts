import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelEventWords, eventCanceledWords, type CancelPreview } from "./cancel-event-words.ts";

const no = { people: 0, reached: 0 };
const carnival: CancelPreview = {
  id: "c", name: "Spring Carnival", type: "volunteer", starts_on: "2028-04-15", ends_on: "2028-04-15", no: null,
  volunteers: { people: 14, reached: 12, invited: 12, no_email: ["Riley Evans", "Jo Park"] }, bands: no, families: no, bookings: no, booths: 0,
  team: [{ name: "Marcus Lee", role: "co_host" }],
};

test("3a: the email is on to start", () => {
  const w = cancelEventWords(carnival, true, { target: "package", says: "Event Command", total: 13531, others: [] });
  assert.equal(`${w.signed} ${w.rest}`, "14 volunteers signed up. Riley Evans and Jo Park have no email address, so let them know yourself. We tell your Co-host, Marcus Lee.");
  assert.deepEqual(w.check, { label: "Email the other 12 that it's canceled", sub: "The calendar invites we sent come off too." });
  assert.deepEqual([w.go, w.stay, w.refund], ["Cancel event and email 12 people", "Keep Spring Carnival", "This doesn't refund you yet. Next, cancel Event Command to get $135.31 back."]);
});

test("3b: off, calendars still come off", () => {
  const w = cancelEventWords(carnival, false, null);
  assert.match(w.rest, /^Riley Evans and Jo Park have no email address\. We tell/);
  assert.equal(w.check?.sub, "Let all 14 know yourself. Those 12 still get a short calendar email that takes it off their calendars.");
  assert.deepEqual([w.go, w.refund], ["Cancel event", null]);
});

test("3c: a contest, and its pass", () => {
  const p: CancelPreview = { ...carnival, name: "Hill Country Classic", type: "band_contest", bands: { people: 18, reached: 18 }, volunteers: { people: 9, reached: 9, invited: 9, no_email: [] }, team: [] };
  const w = cancelEventWords(p, true, { target: "pass", says: "your band contest pass", total: 16238, others: [] });
  assert.equal(w.signed, "18 bands registered, and 9 volunteers signed up.");
  assert.deepEqual(w.check, { label: "Email 18 directors and 9 volunteers", sub: "Volunteers' calendar invites come off too. Directors who added it to their own calendar need to take it off." });
  assert.deepEqual([w.go, w.refund], ["Cancel event and email 27 people", "This doesn't refund you yet. Next, you can get $162.38 back for your band contest pass."]);
});

test("nobody signed up: no email question", () => {
  const w = cancelEventWords({ ...carnival, volunteers: { people: 0, reached: 0, invited: 0, no_email: [] }, team: [] }, true, { target: "package", says: "Event Command", total: 13531, others: ["Teacher Lunch"] });
  assert.deepEqual([w.signed, w.check, w.go], ["Nobody has signed up yet.", null, "Cancel event"]);
  assert.equal(w.refund, "This doesn't refund you yet. To get $135.31 back, cancel Teacher Lunch next.");
});

test("booths aren't emailed, a mixed team is named once, and one person isn't 'all 1'", () => {
  const w = cancelEventWords({ ...carnival, booths: 6, volunteers: { people: 1, reached: 1, invited: 1, no_email: [] }, team: [{ name: "Marcus Lee", role: "co_host" }, { name: "Casey Kim", role: "lead" }] }, true, null);
  assert.match(w.rest, /We don't email your 6 booths and partners, so let them know yourself\. We tell Marcus Lee and Casey Kim on your team\./);
  assert.equal(w.check?.label, "Email them that it's canceled");
  assert.equal(w.go, "Cancel event and email 1 person");
});

test("4a: who's hearing from us, and who isn't", () => {
  assert.deepEqual(eventCanceledWords(carnival, true), { title: "Spring Carnival is canceled", text: "We're emailing 12 volunteers. Let Riley Evans and Jo Park know yourself." });
  assert.equal(eventCanceledWords(carnival, false).text, "Let the people who signed up know yourself.");
});
