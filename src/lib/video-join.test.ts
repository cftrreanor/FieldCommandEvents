// Run with: npm test. A meeting made for each booking needs its Zoom or Google account connected, and no pasted link
// or waiting-room check; one link for everyone needs both, as before (spec 2026-12-20 video links; the database's
// conference_not_ready says the same, tested in security_test.sql).
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS, notReady, placeMissing, type ConferenceSettings } from "./conferences.ts";

const video: ConferenceSettings = { ...DEFAULT_SETTINGS, meeting_modes: ["video"], times_saved_at: "2027-01-01T00:00:00Z" };

test("a Zoom meeting for each family needs Zoom connected, not a link", () => {
  const zoom = { ...video, video_join: "zoom" as const };
  assert.equal(placeMissing(zoom, null, "conference", false), "Connect Zoom.");
  assert.equal(placeMissing(zoom, null, "conference", true), null);
  assert.equal(notReady(zoom, null, "conference", true), null);
  assert.equal(placeMissing({ ...video, video_join: "google" }, null, "meeting", false), "Connect Google.");
});

test("one link for everyone still needs the link and the waiting room", () => {
  assert.equal(placeMissing({ ...video, video_join: "one_link" }, null, "conference", true), "Add your meeting link.");
  assert.equal(placeMissing(video, null, "conference"), "Add your meeting link.");
  assert.equal(
    placeMissing({ ...video, video_link: "https://zoom.us/j/1", waiting_room_confirmed: true }, null, "conference"),
    null,
  );
});
