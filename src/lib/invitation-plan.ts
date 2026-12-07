// What a host invitation can start someone on (20261224000000_invitation_plan.sql). Competition Command (stored as
// district) and Free with no free period were added for sign-up offers (20270214000000_tmea_campaign.sql).

import { packageLabel } from "@/lib/plan";

export const INVITE_PACKAGES = [
  { value: "free_teacher", label: "Free Teacher" },
  { value: "free", label: "Free" },
  { value: "schedule", label: "Schedule Command" },
  { value: "volunteer", label: "Volunteer Command" },
  { value: "event", label: "Event Command" },
  { value: "district", label: "Competition Command" },
] as const;

export const INVITE_STATUSES = [
  { value: "comped", label: "Free period" },
  { value: "trialing", label: "Trial" },
  // Free with nothing to end: no last free day (a request that doesn't get an offer starts here).
  { value: "none", label: "No free period" },
] as const;

/** A status with a last free day. */
export const hasFreeDay = (status: string) => status === "comped" || status === "trialing";

export const isInvitePackage = (v: unknown): v is (typeof INVITE_PACKAGES)[number]["value"] => INVITE_PACKAGES.some((p) => p.value === v);
export const isInviteStatus = (v: unknown): v is (typeof INVITE_STATUSES)[number]["value"] => INVITE_STATUSES.some((s) => s.value === v);

export const invitePackageLabel = (code: string, names?: Record<string, string>) => names?.[code] ?? INVITE_PACKAGES.find((p) => p.value === code)?.label ?? packageLabel(code);
export const inviteStatusLabel = (code: string) => INVITE_STATUSES.find((s) => s.value === code)?.label ?? code;
