"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { SetupDrawer } from "@/components/setup-drawer";
import { Icon } from "@/components/event-day-nav";
import { moreNote, notHereIn } from "@/lib/volunteer-day";

/** One job a Coordinator leads, with its status ("2 not here", "✓ All here", "Next 8:00 PM"). */
export type JobTab = { id: string; label: string; note: string; needs: boolean; href: string; icon: "station" | "checkin" };

const Status = ({ t, className = "" }: { t: { note: string; needs: boolean }; className?: string }) => (
  <span className={`${className} tabular-nums ${t.needs ? "font-semibold text-warning" : "font-medium text-muted"}`}>
    {t.needs && <span aria-hidden>◆ </span>}
    {t.note}
  </span>
);

/** The job list in the shared drawer: every job with its status, "✓ Showing" on the one on screen. */
function JobList({ jobs, current, onPick }: { jobs: JobTab[]; current: string; onPick: () => void }) {
  const router = useRouter();
  // M7: closing the drawer takes its Back entry off the history (history.back()), which used to land after the
  // tap's navigation and undo it, so the old job came back. Close first, wait for that step back, then go: the new
  // job shows, and Back returns to the page before.
  const pick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const go = () => router.push(href, { scroll: false });
    const drawerEntry = Boolean((history.state as { setupDrawer?: string } | null)?.setupDrawer);
    onPick();
    if (!drawerEntry) return go();
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      window.removeEventListener("popstate", once);
      go();
    };
    window.addEventListener("popstate", once);
    setTimeout(once, 400);
  };
  return (
    <ul className="-mx-1 divide-y divide-border">
      {jobs.map((t) => {
        const here = t.id === current;
        return (
          <li key={t.id}>
            <Link
              href={t.href}
              scroll={false}
              onClick={(e) => pick(e, t.href)}
              aria-current={here ? "page" : undefined}
              className={`flex min-h-14 items-center justify-between gap-3 rounded-md px-3 py-2 text-foreground no-underline ${here ? "bg-brand-soft dark:bg-[#1b3a57]" : "hover:bg-background"}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon name={t.icon} className="size-5 shrink-0 text-brand dark:text-foreground" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">{t.label}</span>
                  <Status t={t} className="block text-[13px]" />
                </span>
              </span>
              {here && <span className="shrink-0 text-sm font-semibold">✓ Showing</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Phones (under 768 px): the bottom bar picks the job (EV9). Each tab is the job's name and status; five or more jobs
 * get three tabs and More, which names the job behind it that needs you. Hidden with one job, and from 768 px up
 * (the page's job switch takes over). It steps aside while the keyboard is up (data-day-tabs).
 */
export function JobBar({ title, jobs, current }: { title: string; jobs: JobTab[]; current: string }) {
  const [more, setMore] = useState(false);
  const many = jobs.length > 1;
  const overflow = jobs.length > 4;
  const tabs = overflow ? jobs.slice(0, 3) : jobs;
  const behind = moreNote(jobs.slice(3));
  // The space kept under the page for the bar (the feedback line's margin, pinned bars): 5rem only while this bar
  // shows (two or more jobs, under 768 px), none otherwise, since the DayBar is hidden on this page (N2). What was
  // there before comes back when the page goes.
  useEffect(() => {
    const root = document.documentElement.style;
    const before = root.getPropertyValue("--day-bar");
    const wide = window.matchMedia("(min-width: 768px)");
    const set = () => root.setProperty("--day-bar", many && !wide.matches ? "5rem" : "0px");
    set();
    wide.addEventListener("change", set);
    return () => {
      wide.removeEventListener("change", set);
      if (before) root.setProperty("--day-bar", before);
      else root.removeProperty("--day-bar");
    };
  }, [many]);
  if (!many) return null;
  return (
    <>
      <nav
        data-day-tabs
        data-job-bar
        aria-label={`${title}: your jobs`}
        className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-brand bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((t) => {
            const here = t.id === current;
            return (
              <li key={t.id} className="min-w-0 flex-1">
                <Link
                  href={t.href}
                  scroll={false}
                  aria-current={here ? "page" : undefined}
                  className={`flex min-h-[4.75rem] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center leading-tight no-underline ${here ? "text-brand" : "text-foreground"}`}
                >
                  <span className={`flex h-7 w-12 items-center justify-center rounded-full ${here ? "bg-brand-soft dark:bg-[#1b3a57]" : ""}`}>
                    <Icon name={t.icon} className="size-5" />
                  </span>
                  <span className={`max-w-full text-[13px] [overflow-wrap:anywhere] ${here ? "font-bold" : "font-semibold"}`}>{t.label}</span>
                  <Status t={t} className="text-xs" />
                </Link>
              </li>
            );
          })}
          {overflow && (
            <li className="min-w-0 flex-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={more}
                onClick={() => setMore(true)}
                className="flex min-h-[4.75rem] w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center leading-tight"
              >
                <span className="flex h-7 w-12 items-center justify-center">
                  <Icon name="more" className="size-5" />
                </span>
                <span className="text-[13px] font-semibold">More</span>
                <Status t={behind} className="max-w-full text-xs [overflow-wrap:anywhere]" />
              </button>
            </li>
          )}
        </ul>
      </nav>
      {overflow && (
        <SetupDrawer open={more} title="Your jobs" onClose={() => setMore(false)}>
          <JobList jobs={jobs} current={current} onPick={() => setMore(false)} />
        </SetupDrawer>
      )}
      <div aria-hidden data-job-bar-spacer className="h-20 md:hidden print:hidden" />
    </>
  );
}

/**
 * Tablet and computer (768 px and up): the job switch on top (option A, EV8, EV24). Two or three jobs: a segmented
 * switch, the picked job filled. Four or more: one button naming the job on screen and the others' status ("Your
 * jobs (5) · ◆ 3 not here in other jobs") that opens the list in the shared drawer. Nothing with one job.
 */
export function JobSwitch({ jobs, current, className = "" }: { jobs: JobTab[]; current: string; className?: string }) {
  const [open, setOpen] = useState(false);
  if (jobs.length < 2) return null;
  const now = jobs.find((j) => j.id === current) ?? jobs[0];
  if (jobs.length >= 4) {
    const others = notHereIn(jobs.filter((j) => j.id !== now.id));
    return (
      <div className={`max-md:hidden ${className}`}>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-brand bg-brand px-4 py-2 text-left text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <span className="min-w-0">
            <span className="block text-[15px] leading-tight font-semibold">{now.label}</span>
            <span className="block text-[13px] leading-tight font-medium tabular-nums">
              {now.needs && <span aria-hidden>◆ </span>}
              {now.note}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold">
            Your jobs ({jobs.length})
            {others > 0 && (
              <span className="tabular-nums">
                {" "}
                · <span aria-hidden>◆ </span>
                {others} not here in other jobs
              </span>
            )}
            <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
        <SetupDrawer open={open} title="Your jobs" onClose={() => setOpen(false)}>
          <JobList jobs={jobs} current={now.id} onPick={() => setOpen(false)} />
        </SetupDrawer>
      </div>
    );
  }
  return (
    <nav aria-label="Your jobs" className={`max-md:hidden ${className}`}>
      <ul className="grid gap-1 rounded-xl border border-field-border bg-surface p-1" style={{ gridTemplateColumns: `repeat(${jobs.length}, minmax(0, 1fr))` }}>
        {jobs.map((s) => {
          const on = s.id === now.id;
          return (
            <li key={s.id}>
              <Link
                href={s.href}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  on ? "bg-brand text-brand-foreground shadow-sm" : "text-foreground hover:bg-background"
                }`}
              >
                <span className="text-[15px] leading-tight font-semibold [overflow-wrap:anywhere]">{s.label}</span>
                <span className={`block text-[13px] leading-tight tabular-nums ${on ? "font-medium text-brand-foreground" : s.needs ? "font-medium text-warning" : "text-muted"}`}>
                  {s.needs && <span aria-hidden>◆ </span>}
                  {s.note}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
