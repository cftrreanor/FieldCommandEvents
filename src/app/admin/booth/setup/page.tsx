import type { Metadata } from "next";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../parts";
import { SetupSteps } from "./steps";

export const metadata: Metadata = { title: "Set up the laptop and monitor" };

/** The morning's setup, done on the booth laptop itself. */
export default async function BoothSetupPage() {
  const [b, floor] = [await loadAdminBooth(), await loadFloor(true)];
  return (
    <BoothPageShell title="Set up the laptop and monitor" back={{ href: "/admin/booth", label: "Booth" }}>
      <SetupSteps campaign={b.key} running={Boolean(floor.laptop)} />
    </BoothPageShell>
  );
}
