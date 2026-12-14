"use client";

import type { ReactNode } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button } from "@/components/ui";

/**
 * One window for every Sponsors window, on the shared window (src/components/setup-drawer.tsx): the question or name
 * as its title, the way out an outline button, the action filled (red only for Remove). Shown while mounted; Escape,
 * the phone's Back, and a tap outside are the way out too. From the bottom on phones; from 820 px a form slides in
 * from the side (the default) and a question (`shape="center"`) is a box in the middle. The body scrolls on short
 * screens; the buttons stay at its foot.
 */
export function Window({
  title,
  children,
  actions,
  onClose,
  wide = false,
  row = false,
  shape = "side",
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
  wide?: boolean;
  /** The buttons side by side on phones too (each half the width), instead of stacked. */
  row?: boolean;
  shape?: "side" | "center";
}) {
  return (
    <SetupDrawer open title={title} onClose={onClose} shape={shape} size={wide ? "lg" : "md"} foot={<DrawerFoot stack={!row}>{actions}</DrawerFoot>}>
      <div className="space-y-4 pb-1 text-sm leading-6">{children}</div>
    </SetupDrawer>
  );
}

/** A question before a step that takes something away: an outline way out naming what's kept, a red action. */
export function ConfirmWindow({
  title,
  children,
  keepLabel,
  actionLabel,
  onKeep,
  onConfirm,
  disabled = false,
  disabledReason,
}: {
  title: string;
  children: ReactNode;
  keepLabel: string;
  actionLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
  disabled?: boolean;
  disabledReason?: string;
}) {
  return (
    <Window
      shape="center"
      title={title}
      onClose={onKeep}
      actions={
        <>
          {disabled && disabledReason && <p className="self-center text-sm text-muted min-[820px]:mr-auto">{disabledReason}</p>}
          <Button type="button" variant="secondary" data-autofocus onClick={onKeep}>
            {keepLabel}
          </Button>
          <Button type="button" variant="warn" onClick={onConfirm} disabled={disabled}>
            {actionLabel}
          </Button>
        </>
      }
    >
      {children}
    </Window>
  );
}
