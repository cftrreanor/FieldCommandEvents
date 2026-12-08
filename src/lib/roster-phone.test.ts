// Run with: npm test. The phone a roster row shows (owner P2, built check B1, B2, E14): never an under-18's own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { rosterPhone } from "./roster-phone.ts";

test("an adult's own number, unlabeled", () => {
  assert.deepEqual(rosterPhone({ minor: false, phone: "+15552017720" }), { tel: "+15552017720", display: "(555) 201-7720", whose: null, adult: null });
});

test("an under-18 shows the adult who signed them up, labeled, never their own number", () => {
  const p = rosterPhone({ minor: true, phone: "+15552019999", adult_name: "Grace Lin", adult_phone: "+15552010457", signed_up_by: "Grace Lin" });
  assert.equal(p.tel, "+15552010457");
  assert.equal(p.display, "(555) 201-0457");
  assert.equal(p.whose, "Grace Lin, parent or guardian");
});

test("a teen on their own, or an old roster without the adult's columns: no number at all", () => {
  assert.equal(rosterPhone({ minor: true, phone: "+15552019999" }).tel, null);
  assert.equal(rosterPhone({ minor: true, phone: "+15552019999", adult_name: null, adult_phone: null }).tel, null);
});

test("an imported parent or guardian's number, typed any way, dials and reads cleanly", () => {
  const p = rosterPhone({ minor: true, phone: null, adult_name: "Kim Park", adult_phone: "(555) 201-8888" });
  assert.equal(p.tel, "+15552018888");
  assert.equal(p.whose, "Kim Park, parent or guardian");
  assert.equal(rosterPhone({ minor: true, phone: null, adult_phone: "(555) 201-8888" }).whose, "Parent or guardian");
});
