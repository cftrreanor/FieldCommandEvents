import type { Metadata } from "next";
import { clock, shortDay, type AdminPrize } from "@/lib/booth";
import { BoothPageShell, BOX, loadAdminBooth, RowLink } from "./parts";

export const metadata: Metadata = { title: "Booth" };

/** "60 for adults, 77 for students, 12 for both" */
function leftWords(prizes: AdminPrize[]) {
  const n = (a: AdminPrize["audience"]) => prizes.filter((p) => p.audience === a).reduce((t, p) => t + p.left, 0);
  return [`${n("adults")} for adults`, `${n("students")} for students`, ...(prizes.some((p) => p.audience === "both") ? [`${n("both")} for both`] : [])].join(", ");
}

/** The booth at a glance: today's counts, and the way to its prizes, hours, and poll answers. */
export default async function BoothPage() {
  const b = await loadAdminBooth();
  const { today, day, state } = b.moment;
  const nth = b.days.findIndex((d) => d.day === today);
  const isToday = day === today;
  const set = b.days.filter((d) => d.opens).length;
  const opens = b.days.find((d) => d.day === day)?.opens;
  return (
    <BoothPageShell
      title="Booth"
      sub={
        nth >= 0
          ? `${shortDay(today)} · Day ${nth + 1} of ${b.days.length}`
          : state === "over"
            ? `${b.short_name} is over`
            : day && opens
              ? `${b.short_name} · The wheel opens ${shortDay(day)} at ${clock(opens)}`
              : b.short_name
      }
    >
      <div className="mt-4 space-y-4">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {(
            [
              [b.adults, "Adults"],
              [b.students, "Students"],
              [b.prizes_out, "Prizes out"],
            ] as const
          ).map(([n, label]) => (
            <div key={label} className="flex flex-col rounded-lg border border-border bg-surface py-3">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
        {day && !isToday && <p className="text-sm text-muted">These count {shortDay(day)}.</p>}
        <div className={BOX}>
          <RowLink
            href="/admin/booth/prizes"
            title="Prizes"
            sub={b.prizes.length ? `Left ${isToday || !day ? "today" : shortDay(day)}: ${leftWords(b.prizes)}` : "None yet. Add them before the wheel opens"}
          />
        </div>
        <div className={BOX}>
          <RowLink href="/admin/booth/poll" file title="Download poll answers" sub="Opens as a spreadsheet, no names or emails" />
          <RowLink
            href="/admin/booth/hours"
            title="Hours and drawing times"
            sub={`${set === b.days.length ? `Set for all ${set} days` : `Set for ${set} of ${b.days.length} days`}${b.booth ? "" : " · No booth number yet"}`}
          />
          <RowLink href="/tmea/spin/preview" title="Preview the visitor pages" sub="Try the wheel and the prize page. Nothing is saved" />
        </div>
      </div>
    </BoothPageShell>
  );
}
