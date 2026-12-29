import type { Metadata } from "next";
import Link from "next/link";
import { OUTLINE } from "../ui";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../parts";
import { PinForm } from "./form";

export const metadata: Metadata = { title: "Booth PIN" };

/** A new PIN for the laptop that's running, from the owner's phone. */
export default async function BoothPinPage() {
  const [b, floor] = [await loadAdminBooth(), await loadFloor(true)];
  return (
    <BoothPageShell title="Booth PIN" sub="To leave booth mode on the laptop" back={{ href: "/admin/booth/hours", label: "Hours and drawing times" }}>
      {floor.laptop ? (
        <PinForm campaign={b.key} />
      ) : (
        <div className="mt-4 space-y-4">
          <p>Booth mode isn&apos;t running on a laptop right now. You choose a PIN each time you start it.</p>
          <Link href="/admin/booth/setup" className={`${OUTLINE} w-full`}>
            Set up the laptop and monitor
          </Link>
        </div>
      )}
    </BoothPageShell>
  );
}
