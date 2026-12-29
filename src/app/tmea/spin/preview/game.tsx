"use client";

import type { ReactNode } from "react";
import type { BoothPage } from "@/lib/booth";
import { SpinGame, type SpinActions } from "../game";

/** The real wheel page with made-up answers: every spin wins the first prize, and nothing leaves this page. */
export function PreviewGame({ page, start, banner }: { page: BoothPage; start?: "out" | "again"; banner: ReactNode }) {
  const actions: SpinActions = {
    adult: async () => ({ status: "won", prize: page.adults[0], token: null, code: "K7M4QX", day: page.days[0].day }),
    student: async () => ({ status: "won", prize: page.students[0] }),
  };
  return <SpinGame page={page} actions={actions} offerOpen preview={{ prizeHref: "/tmea/spin/preview?show=prize", start }} banner={banner} />;
}
