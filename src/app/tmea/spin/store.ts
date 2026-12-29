// What a visitor's own phone remembers about the wheel, and nothing a student typed. Storage can be blocked: the page
// still works, it just doesn't remember.

/** Their spin today: opens their prize page from this phone, and shows a student's prize again. */
export type Mine =
  | { who: "adult"; day: string | null; token: string | null; prize?: string; code?: string }
  | { who: "student"; day: string; prize: string; at: string };

const mineKey = (campaign: string) => `booth-mine:${campaign}`;
const draftKey = (campaign: string) => `booth-draft:${campaign}`;
const spinKey = (campaign: string, who: "adult" | "student") => `booth-spin-${who}:${campaign}`;

const remindedKey = (campaign: string) => `booth-reminded:${campaign}`;

function read<T>(store: () => Storage, key: string): T | null {
  try {
    return JSON.parse(store().getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function write(store: () => Storage, key: string, value: unknown) {
  try {
    if (value === null) store().removeItem(key);
    else store().setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked.
  }
}
const local = () => window.localStorage;
const tab = () => window.sessionStorage;

export const readMine = (campaign: string) => read<Mine>(local, mineKey(campaign));
export const saveMine = (campaign: string, mine: Mine | null) => write(local, mineKey(campaign), mine);
/** The last day this phone closed the "drawing starts in 15 minutes" window. */
export const readReminded = (campaign: string) => read<string>(local, remindedKey(campaign));
export const saveReminded = (campaign: string, day: string) => write(local, remindedKey(campaign), day);
/** An adult's answers, kept in this tab until they spin. */
export const readDraft = <T>(campaign: string) => read<T>(tab, draftKey(campaign));
export const saveDraft = (campaign: string, draft: unknown) => write(tab, draftKey(campaign), draft);

/**
 * This spin's random id: the same one until there's an answer, so a retry (even after a reload) is the same spin.
 * A new day or another email makes a new one, so nobody gets someone else's prize. Students' ids are kept apart from
 * adults', so a student's spin never shares one with a name.
 */
export function spinId(campaign: string, who: "adult" | "student", day: string, email = ""): string {
  const key = spinKey(campaign, who);
  const had = read<{ id: string; day: string; email: string }>(local, key);
  if (had?.id && had.day === day && had.email === email) return had.id;
  const id = crypto.randomUUID();
  write(local, key, { id, day, email });
  return id;
}
export const spinAnswered = (campaign: string, who: "adult" | "student") => write(local, spinKey(campaign, who), null);
