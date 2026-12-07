/**
 * The organizer header on one line at every width (owner, 2026-12-06, decisions 7 and 8; spec section 2a). Links
 * show in order of how often they're needed, as the width allows; whatever doesn't fit goes in ☰. The header never
 * wraps to a second row. Each link shows only when it applies to the person.
 *
 * Pure (no React), so `npm test` can check the one-row rule at every width (header-nav.test.ts).
 */

export type NavKey = "events" | "tracking" | "org" | "team" | "volunteering" | "account" | "signout";

/** Most needed first. */
export const NAV_ORDER: NavKey[] = ["events", "tracking", "org", "team", "volunteering", "account", "signout"];

export const NAV_LABEL: Record<NavKey, string> = {
  events: "My events",
  tracking: "Volunteer tracking",
  org: "Organization page",
  team: "My team",
  volunteering: "My volunteering",
  account: "Account",
  signout: "Sign out",
};

/** The width (px) from which each link sits in the bar: under 640 only My events; 640 adds Volunteer tracking; 768 the Organization page; 1024 the rest, with no ☰. */
export const BAR_FROM: Record<NavKey, number> = { events: 0, tracking: 640, org: 768, team: 1024, volunteering: 1024, account: 1024, signout: 1024 };

/** A count of three digits or more ("100 events to review") won't fit at 1024: Sign out moves into ☰ until 1280 then. */
export const tightReview = (review: number) => review >= 100;

/** "1 event to review", the words on the Organization page link and its menu item (built check). */
export const reviewWords = (n: number) => `${n} ${n === 1 ? "event" : "events"} to review`;

/** The ☰ button's name: why the dot is there, while the Organization page item is inside the menu. */
export const menuName = (review: number, orgInMenu: boolean) => (review > 0 && orgInMenu ? `Menu, ${reviewWords(review)}` : "Menu");

/** Which of the person's links sit in the bar at a width (the rest are in ☰). */
export function barLinks(links: NavKey[], width: number, review = 0): NavKey[] {
  return NAV_ORDER.filter((k) => links.includes(k)).filter((k) => {
    if (k === "signout" && tightReview(review) && width >= 1024 && width < 1280) return false;
    return width >= BAR_FROM[k];
  });
}

/** Whether ☰ shows at a width (anything left over; Send feedback always lives in it, so it shows below 1024). */
export function menuShows(links: NavKey[], width: number, review = 0) {
  return width < 1024 || barLinks(links, width, review).length < links.length;
}

// ---- Measuring (the automatic test's model of the header, matched to the built header with Playwright) ----

/** Inter at 14 px: average advance per character for these labels (checked against the built header with Playwright). */
const CHAR_PX = 7.0;
const LOGO_PX = 78;
const MENU_PX = 44;

/** The header's inside width: max-w-5xl (1024 px) less its side padding (16 px under 640, 24 px from 640). */
export const headerInner = (width: number) => Math.min(width, 1024) - (width >= 640 ? 48 : 32);

/** How wide the bar's contents are at a width, for these links and this review count. */
export function barWidth(links: NavKey[], width: number, review = 0): number {
  const inBar = barLinks(links, width, review);
  const pad = width >= 1024 ? 16 : width >= 640 ? 24 : 16; // lg:px-2, sm:px-3, px-2
  const gap = width >= 640 ? 8 : 4; // sm:gap-2, gap-1
  const items = inBar.map((k) => {
    let w = NAV_LABEL[k].length * CHAR_PX + pad;
    if (k === "org" && review > 0) w += 8 + reviewWords(review).length * 6.6 + 16; // the white "1 event to review" pill (12 px text)
    return w;
  });
  if (menuShows(links, width, review)) items.push(MENU_PX);
  return LOGO_PX + 12 + items.reduce((n, w) => n + w, 0) + gap * Math.max(0, items.length - 1);
}
