import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

import { AppPromoPageClient } from "@/components/AppPromoPageClient";
import { DisplayAd } from "@/components/DisplayAd";
import { adsensePublisher, adsenseSlot } from "@/lib/adsense";

/** App Store Connect app ID for ai.heightmaxxing.app. */
const APP_STORE_ID = "6832359535";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.heightmaxxing_ai.app";

const TITLE = "Heightmaxxing AI — Child height predictor";
const DESCRIPTION =
  "Estimate your child's adult height on the web, iPhone, or Android. See a likely range, growth curve, CDC percentiles, and an estimate for babies based on parents' heights.";

const LEGACY_ASSESSMENT_FIELDS = [
  "child", "sex", "current_age_years", "height_cm", "weight_kg", "target_age_years",
  "mother_height_cm", "father_height_cm", "mother_weight_kg", "father_weight_kg",
];

export const metadata: Metadata = {
  metadataBase: new URL("https://www.heightmaxxing-ai.app"),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  // Safari shows its native "Open in App Store" banner from this.
  itunes: { appId: APP_STORE_ID },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/app/og.jpg", width: 1200, height: 675 }],
  },
  twitter: { card: "summary_large_image", images: ["/app/og.jpg"] },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const assessmentParams = new URLSearchParams();
  for (const key of LEGACY_ASSESSMENT_FIELDS) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === "string") assessmentParams.set(key, value);
  }
  if (assessmentParams.size) permanentRedirect(`/assessment?${assessmentParams}`);

  return (
    <AppPromoPageClient
      appStoreUrl={`https://apps.apple.com/app/id${APP_STORE_ID}`}
      playStoreUrl={PLAY_STORE_URL}
    >
      {adsensePublisher && adsenseSlot && (
        <DisplayAd publisher={adsensePublisher} slot={adsenseSlot} />
      )}
    </AppPromoPageClient>
  );
}
