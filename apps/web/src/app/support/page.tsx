import type { Metadata } from "next";

import { DisplayAd } from "@/components/DisplayAd";
import { SupportPageClient } from "@/components/SupportPageClient";
import { adsensePublisher, adsenseSlot } from "@/lib/adsense";

export const metadata: Metadata = {
  title: "Support — Heightmaxxing AI",
  description:
    "Help with Heightmaxxing AI: how predictions work, accounts and sign-in, deleting your data, and how to contact us.",
};

export default function SupportPage() {
  return (
    <div className="px-4 py-10">
      <main className="mx-auto flex flex-col items-center gap-10">
        <SupportPageClient />
        {adsensePublisher && adsenseSlot && (
          <div className="w-full max-w-2xl">
            <DisplayAd publisher={adsensePublisher} slot={adsenseSlot} />
          </div>
        )}
      </main>
    </div>
  );
}
