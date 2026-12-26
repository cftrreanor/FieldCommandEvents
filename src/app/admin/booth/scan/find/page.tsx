import type { Metadata } from "next";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../../parts";
import { FindPeople } from "./find";

export const metadata: Metadata = { title: "Find someone" };

export default async function BoothFindPage() {
  const b = await loadAdminBooth();
  await loadFloor(true);
  return (
    <BoothPageShell title="Find someone" sub="For anyone who can't open their prize page" back={{ href: "/admin/booth/scan", label: "Scan a claim code" }}>
      <FindPeople campaign={b.key} />
    </BoothPageShell>
  );
}
