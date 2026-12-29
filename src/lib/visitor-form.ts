// What parent registration's bar says is still needed ("your name, your email, your child's name, and the photo ID
// box"), from what's in the form now. Works on the server and in the browser.

/** The photo ID rule, in the form, the confirmation, and every email. */
export const ID_REMINDER =
  "Bring a valid government-issued photo ID (driver's license, state ID, or passport). You won't be let in without it.";

type Name = { first: string; last: string };
export type VisitorForm = {
  you: Name;
  email: string;
  children: { name: string; teacher: string; grade: string }[];
  otherAdults: Name[];
  idAgreed: boolean;
};

const has = (s: string) => s.trim() !== "";
const either = (list: string[]) => list.join(" and ");

function nameNeeded(n: Name, whose: string) {
  if (has(n.first) && has(n.last)) return null;
  if (!has(n.first) && !has(n.last)) return `${whose} name`;
  return `${whose} ${has(n.first) ? "last" : "first"} name`;
}

/**
 * In the form's own order. A child's teacher and grade are named once every child's name is in, so the line starts
 * short. Added adults with an empty box count too (they can be removed instead).
 */
export function stillNeeded(f: VisitorForm): string[] {
  const whose = f.children.length > 1 ? "each child's" : "your child's";
  const missing = [
    f.children.some((c) => !has(c.teacher)) && "teacher",
    f.children.some((c) => !has(c.grade)) && "grade",
  ].filter((x): x is string => Boolean(x));
  return [
    nameNeeded(f.you, "your"),
    !has(f.email) && "your email",
    f.children.some((c) => !has(c.name)) ? `${whose} name` : missing.length > 0 && `${whose} ${either(missing)}`,
    ...f.otherAdults.map((a, i) => nameNeeded(a, `adult ${i + 2}'s`)),
    !f.idAgreed && "the photo ID box",
  ].filter((x): x is string => Boolean(x));
}
