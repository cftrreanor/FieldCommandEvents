import assert from "node:assert/strict";
import test from "node:test";
import {
  boothShows,
  checkCampaignRequest,
  cleanSchool,
  dayRangeWords,
  freeIncludes,
  licenseWords,
  matchingAccounts,
  momentOf,
  NOT_SURE,
  offerOpen,
  offerWords,
  saveWords,
  sameSchool,
  savingPercent,
  yearlySavingLine,
  type CampaignPage,
} from "./campaign.ts";
import { BOOTH_SOURCE, sourceOf } from "./site-metrics.ts";

const c = {
  short_name: "TMEA 2027",
  offer_ends_on: "2027-02-20",
  free_through: "2027-07-31",
  convention_starts_on: "2027-02-11",
  convention_ends_on: "2027-02-13",
  booth: "1234",
  free: {
    code: "free",
    name: "Free",
    event_types: ["conference"],
    one_at_a_time: ["conference"],
    weekly_hours: false,
    max_team: 2,
    event_staff: false,
    volunteer_history: false,
  },
} satisfies Partial<CampaignPage>;

test("savings are worked out from each package's own prices, and only when both exist", () => {
  const ev = { price_month_cents: 5900, price_year_cents: 49500 };
  assert.equal(saveWords(ev), "Save $213 a year");
  assert.equal(savingPercent(ev), 30, "rounded down, never more than true");
  assert.equal(saveWords({ price_month_cents: null, price_year_cents: 49500 }), null, "no monthly price, no saving");
  assert.equal(saveWords({ price_month_cents: 4000, price_year_cents: 48000 }), null, "no saving, no badge");
});

test("'Pay yearly and save X%' only when it's true for every card", () => {
  const a = { price_month_cents: 2500, price_year_cents: 21000 }; // 30%
  const b = { price_month_cents: 5900, price_year_cents: 49500 }; // 30%
  const d = { price_month_cents: 11900, price_year_cents: 99900 }; // 30%
  assert.equal(yearlySavingLine([a, b, d]), "Pay yearly and save 30%");
  assert.equal(yearlySavingLine([a, { price_month_cents: 5000, price_year_cents: 50000 }]), null, "different percents: each card's dollars only");
  assert.equal(yearlySavingLine([a, { price_month_cents: null, price_year_cents: 50000 }]), null, "a card without both prices");
  assert.equal(yearlySavingLine([]), null);
});

test("licenses", () => {
  assert.equal(licenseWords(null), "Unlimited licenses");
  assert.equal(licenseWords(1), "1 license");
  assert.equal(licenseWords(15), "15 licenses");
});

test("the offer counts through the last day, Central, and the booth line ends with the convention", () => {
  assert.equal(offerOpen(c, "2027-02-20"), true);
  assert.equal(offerOpen(c, "2027-02-21"), false);
  assert.equal(boothShows(c, "2027-02-13"), true);
  assert.equal(boothShows(c, "2027-02-14"), false, "Feb 14–20: the offer is open, the booth is gone");
  assert.equal(boothShows({ ...c, booth: null }, "2027-02-12"), false, "no booth number, no line");
  assert.equal(momentOf(c, "2027-02-02"), "before");
  assert.equal(momentOf(c, "2027-02-12"), "during");
  assert.equal(momentOf(c, "2027-02-15"), "between");
  assert.equal(momentOf(c, "2027-02-21"), "after");
});

test("dates in words", () => {
  assert.equal(dayRangeWords("2027-02-11", "2027-02-13"), "February 11–13, 2027");
  assert.equal(dayRangeWords("2027-02-27", "2027-03-01"), "February 27–March 1, 2027");
  assert.equal(dayRangeWords("2027-02-11", "2027-02-11"), "February 11, 2027");
});

test("the offer's words say what Free includes, from Free's data", () => {
  assert.equal(freeIncludes(c.free), "parent-teacher conferences, one at a time, with 2 licenses");
  const w = offerWords(c);
  assert.equal(w.offer, "Request your account by February 20, 2027, and use your package free through July 31, 2027.");
  assert.match(w.packagesIntro, /or move to the Free package, which includes parent-teacher conferences, one at a time, with 2 licenses\.$/);
  assert.doesNotMatch(w.conditions, /Free package/, "the hero's fine print stays short (Content F7)");
  assert.equal(w.existing, "Already have an account? Ask anyway, and it's free through July 31, 2027 too.");
  assert.doesNotMatch(Object.values(w).join(" "), /!/, "no exclamation points");
});

test("the request form's checks", () => {
  const form = (o: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
    return f;
  };
  const empty = checkCampaignRequest(form({}));
  assert.deepEqual(Object.keys(empty.fieldErrors).sort(), ["email", "name", "programs", "role", "school"]);
  assert.equal(empty.fieldErrors.email, "Enter an email like name@school.org");
  const ok = checkCampaignRequest(
    form({ name: "Ana  Reyes", email: "AReyes@Cedar.org", school: "Cedar Ridge HS", programs: ["band", "nope"], role: "director", package: NOT_SURE }),
  );
  assert.equal(ok.request?.plan, null, "Not sure yet is no package");
  assert.deepEqual(ok.request?.programs, ["band"]);
  assert.equal(ok.request?.email, "areyes@cedar.org");
  assert.equal(ok.request?.name, "Ana Reyes");
});

test("'Possible same school': cleaned names, booster leads match every program, the same email isn't listed", () => {
  assert.equal(cleanSchool("Cedar Ridge High School"), "cedar ridge");
  assert.equal(cleanSchool("CEDAR RIDGE HS"), "cedar ridge");
  assert.equal(cleanSchool("Round Rock ISD"), "round rock");
  const r = (id: string, email: string, organization: string, programs: string[], program_role: string) => ({
    id,
    email,
    organization,
    programs,
    program_role,
    campaign: "tmea-2027",
  });
  const ana = r("1", "ana@x.org", "Cedar Ridge High School", ["band"], "director");
  const marcus = r("2", "marcus@x.org", "Cedar Ridge HS", ["choir"], "booster");
  const priya = r("3", "priya@x.org", "Cedar Ridge High School", ["orchestra"], "director");
  const again = r("4", "ANA@x.org", "Cedar Ridge High School", ["band"], "director");
  const all = [ana, marcus, priya, again];
  assert.deepEqual(sameSchool(ana, all).map((x) => x.id), ["2"], "a booster lead matches every program; another program doesn't; the same email isn't listed");
  assert.deepEqual(sameSchool({ ...ana, campaign: null }, all), [], "only requests from a campaign");
  const accounts = [
    { id: "a", name: "Cedar Ridge Band Boosters", school: "Cedar Ridge High School", emails: [] },
    { id: "b", name: "Westlake Choir", school: null, emails: ["ana@x.org"] },
  ];
  assert.deepEqual(matchingAccounts(ana, accounts).map((a) => a.id), ["a", "b"], "the school's account, and the one they're on");
});

test("the booth QR code's source", () => {
  assert.equal(sourceOf("", "?source=booth", "example.com"), BOOTH_SOURCE);
  assert.equal(sourceOf("", "?utm_source=flyer", "example.com"), "Campaign: flyer");
});
