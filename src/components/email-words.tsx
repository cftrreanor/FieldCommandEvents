import { brand } from "@/lib/brand";
import { EMAIL_SLOT } from "@/lib/team-words";

/** Words with our address in them: the address is a mailto link with a subject, and always shows as text (L10). */
export function EmailWords({ text, subject }: { text: string; subject: string }) {
  const [before, after] = text.split(EMAIL_SLOT);
  if (after === undefined) return <>{text}</>;
  return (
    <>
      {before}
      <EmailLink subject={subject} />
      {after}
    </>
  );
}

export function EmailLink({ subject }: { subject: string }) {
  return (
    <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}`} className="font-medium text-brand underline underline-offset-4 [overflow-wrap:anywhere]">
      {brand.supportEmail}
    </a>
  );
}
