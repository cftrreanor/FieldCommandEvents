// Run with: npm test (node's built-in test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";
import { caseForPart, checkSystemText, partText, previewEmail, SYSTEM_EMAILS, systemEmail, systemPartWords } from "./system-emails.ts";

const volunteers = SYSTEM_EMAILS.filter((e) => e.group === "Volunteers");

test("every Volunteers email has a real preview, and every sentence shows in one of its cases (owner EE1)", () => {
  assert.equal(volunteers.length, 11);
  for (const email of volunteers) {
    assert.ok(email.cases?.length, `${email.key} has preview cases`);
    for (const p of email.parts ?? []) assert.ok(caseForPart(email, p.key), `${email.key}: “${p.label}” shows in a case`);
    for (const c of email.cases ?? []) assert.ok(previewEmail(email, email.starting, c.key, "Field Command Events").heading, `${email.key}/${c.key}`);
  }
});

test("the starting words pass the editor's checks, with no fields left unfilled", () => {
  for (const email of volunteers) {
    assert.equal(checkSystemText(email, email.starting), null, email.key);
    for (const c of email.cases ?? []) {
      const pv = previewEmail(email, email.starting, c.key, "Field Command Events");
      const all = [pv.subject, pv.heading, ...pv.pieces.map((x) => ("text" in x ? x.text : ""))].join(" ");
      assert.doesNotMatch(all, /\{\{/, `${email.key}/${c.key}: ${all}`);
    }
  }
});

test("a required calendar note can't be left blank; a sentence about other people can (owner EE2)", () => {
  const email = systemEmail("volunteer_signup")!;
  assert.match(checkSystemText(email, { ...email.starting, parts: { cal_several: " " } }) ?? "", /Calendar note: Several shifts/);
  assert.equal(checkSystemText(email, { ...email.starting, parts: { others: "" } }), null);
  assert.match(checkSystemText(email, { ...email.starting, parts: { others: "Also here: {{nope}}" } }) ?? "", /\{\{nope\}\}/);
});

test("a saved sentence is used; a missing one falls back to the starting words; a blank one is left out", () => {
  const email = systemEmail("volunteer_signup")!;
  const saved = { ...email.starting, parts: { others: "", cal_one: "Your invite for {{event_name}} is attached." } };
  assert.equal(systemPartWords(email, saved, "cal_one", { event_name: "Fall Fair" }), "Your invite for Fall Fair is attached.");
  assert.equal(systemPartWords(email, saved, "others", { others: "Jo" }), "");
  assert.equal(partText(email, saved, "cal_several"), email.parts!.find((p) => p.key === "cal_several")!.starting);
  assert.equal(systemPartWords(email, null, "others", { this_shift: "this shift", others: "Jordan Lee" }), "Also signed up for this shift: Jordan Lee.");
});

test("the one-shift-and-things case uses its own calendar note and says sign-up (light check)", () => {
  const email = systemEmail("volunteer_signup")!;
  const pv = previewEmail(email, email.starting, "one_shift_and_things_to_bring", "Field Command Events");
  const text = pv.pieces.flatMap((x) => (x.kind === "text" ? [x.text] : []));
  assert.ok(text.some((t) => t.startsWith("The calendar invite in this email is for your shift.")));
  assert.ok(text.some((t) => t.includes("is your sign-up")));
  assert.ok(pv.pieces.some((x) => x.kind === "button" && x.label === "View or cancel my sign-up"));
});
