import { HistoryPageClient } from "@/components/HistoryPageClient";
import { isPremiumPaywallEnabled } from "@/lib/billing";

export default async function HistoryPage({ searchParams }: {
  searchParams: Promise<{ child?: string; log?: string }>;
}) {
  const { child, log } = await searchParams;
  const measurementChildId = typeof child === "string" ? child : undefined;
  return <HistoryPageClient key={`${measurementChildId}:${log}`} measurementChildId={measurementChildId}
    openMeasurement={log === "1"} paywallEnabled={isPremiumPaywallEnabled()} />;
}
