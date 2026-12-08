// Run with: npm test. Every link to a job's settings (More options spec 2026-12-08, section 13, B26, E4): a volunteer
// event's never reach the old page; a band contest's (and every other kind's) are today's links. And the one rule for
// where volunteers see a job's place (B4, P3), and the job page's More options row (B7).
import assert from "node:assert/strict";
import { test } from "node:test";
import { jobHref, oldStationRedirect, type JobTarget } from "./volunteer-links.ts";
import { adultsKeptLine, moreOptionsLine, reportTo } from "./report-to.ts";

const TARGETS: JobTarget[] = ["job", "more", "duties", "list", "new-date-location", "new-date-instructions", "shift", "coordinators", "import", "add-shifts"];

test("a volunteer event's links never reach the old page", () => {
  const ev = { id: "e1", event_type: "volunteer" };
  for (const t of TARGETS) {
    for (const st of [{ id: "j1" }, { id: "l1", signup_kind: "items" }]) {
      const href = jobHref(ev, st, t);
      assert.ok(!href.includes("?station=") && !href.includes("more=1"), `${t}: ${href}`);
    }
  }
  assert.equal(jobHref(ev, { id: "j1" }, "more"), "/dashboard/events/e1/volunteering/more?job=j1");
  assert.equal(jobHref(ev, { id: "j1" }, "new-date-location"), "/dashboard/events/e1/volunteering/more?job=j1#new-date-location");
  assert.equal(jobHref(ev, { id: "j1" }, "new-date-instructions"), "/dashboard/events/e1/volunteering?job=j1#new-date-instructions");
  assert.equal(jobHref(ev, { id: "l1", items: true }, "job"), "/dashboard/events/e1/things#list-l1");
  assert.equal(jobHref(ev, { id: "l1", items: true }, "new-date-instructions"), "/dashboard/events/e1/things#new-date-instructions-l1");
  assert.equal(jobHref(ev, { id: "j1" }, "coordinators"), "/dashboard/events/e1/coordinators?job=j1");
  assert.equal(jobHref(ev, null, "import"), "/dashboard/events/e1/volunteering/import");
});

test("a band contest keeps today's links", () => {
  for (const type of ["band_contest", "fair", "group_event"]) {
    const ev = { id: "e2", event_type: type };
    assert.equal(jobHref(ev, { id: "s1" }, "job"), "/dashboard/events/e2/volunteering?station=s1");
    assert.equal(jobHref(ev, { id: "s1" }, "more"), "/dashboard/events/e2/volunteering?station=s1&more=1");
    assert.equal(jobHref(ev, { id: "s1" }, "new-date-location"), "/dashboard/events/e2/volunteering?station=s1#new-date-location");
    assert.equal(jobHref(ev, null, "import"), "/dashboard/events/e2/volunteering?station=import");
  }
});

test("old ?station= links for a volunteer event go to the new pages", () => {
  assert.equal(oldStationRedirect("e1", "j1", false), "/dashboard/events/e1/volunteering?job=j1");
  assert.equal(oldStationRedirect("e1", "l1", true), "/dashboard/events/e1/things#list-l1");
  assert.equal(oldStationRedirect("e1", "new", null), "/dashboard/events/e1/volunteering?add=1");
  assert.equal(oldStationRedirect("e1", "import", null), "/dashboard/events/e1/volunteering/import");
  assert.equal(oldStationRedirect("e1", "gone", null), "/dashboard/events/e1/volunteering");
});

test("a volunteer job's place shows only once checked; lists and other kinds always", () => {
  assert.equal(reportTo({ location: "Old tent", location_checked_at: null }, "volunteer"), null);
  assert.deepEqual(reportTo({ location: "Craft tent", location_checked_at: "2026-12-08" }, "volunteer"), { label: "Report to", text: "Craft tent" });
  assert.deepEqual(reportTo({ location: "Bake sale table", signup_kind: "items" }, "volunteer"), { label: "Drop-off", text: "Bake sale table" });
  assert.deepEqual(reportTo({ location: "North gate" }, "band_contest"), { label: "Report to", text: "North gate" });
  assert.equal(reportTo({ location: "  " }, "band_contest"), null);
});

test("the More options row says what's set", () => {
  const j = { location: null, locationChecked: false, adultsOnly: false, minAdults: null };
  assert.equal(moreOptionsLine(j).text, "where volunteers report and age rules");
  assert.equal(moreOptionsLine({ ...j, location: "Craft tent", locationChecked: true, minAdults: 1 }).text, "Craft tent · 1 adult per shift");
  assert.equal(moreOptionsLine({ ...j, adultsOnly: true, minAdults: 2 }).text, "adults only (18+)");
  assert.deepEqual(moreOptionsLine({ ...j, location: "Tent on [new date]", locationChecked: true }), { text: "add the new date in Where volunteers report", warn: true });
  assert.deepEqual(moreOptionsLine({ ...j, location: "Old tent" }), { text: "check where volunteers report", warn: true });
  assert.equal(adultsKeptLine(1), "1 spot per shift kept for an adult (18+)");
});
