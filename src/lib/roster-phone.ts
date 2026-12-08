// The one rule for the phone number a roster row shows (owner P2, built check B1 and B2, E14): never an under-18's own
// number; for an under-18, the adult who signed them up (or the parent or guardian from a spreadsheet), labeled whose
// it is. Every page that shows a volunteer's phone (the check-in desk, a Coordinator's station panel, the old job
// page, Who's signed up) reads it through here, from station_roster. Pure, so the browser and the tests can use it.

import { formatPhone, normalizePhone } from "./phone.ts";

/** A station_roster row's phone fields (older databases have no adult_* columns: an under-18 then shows no number). */
export type RosterPhoneRow = {
  minor?: boolean | null;
  phone: string | null;
  adult_name?: string | null;
  adult_phone?: string | null;
  signed_up_by?: string | null;
};

export type RosterPhone = {
  /** The number to dial (+15555550100), or null when there's none to show. */
  tel: string | null;
  /** (555) 555-0100 */
  display: string | null;
  /** Whose number it is, for an under-18 ("Grace Lin, parent or guardian"); null for an adult's own. */
  whose: string | null;
  /** The adult's name alone, for "Call Grace Lin". */
  adult: string | null;
};

export function rosterPhone(r: RosterPhoneRow): RosterPhone {
  if (r.minor) {
    const raw = r.adult_phone?.trim() || null;
    const adult = r.adult_name?.trim() || r.signed_up_by?.trim() || null;
    if (!raw) return { tel: null, display: null, whose: null, adult };
    const tel = normalizePhone(raw) ?? raw;
    return { tel, display: formatPhone(tel) || raw, whose: adult ? `${adult}, parent or guardian` : "Parent or guardian", adult };
  }
  const raw = r.phone?.trim() || null;
  if (!raw) return { tel: null, display: null, whose: null, adult: null };
  const tel = normalizePhone(raw) ?? raw;
  return { tel, display: formatPhone(tel) || raw, whose: null, adult: null };
}
