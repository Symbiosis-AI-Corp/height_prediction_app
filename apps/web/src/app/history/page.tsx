import { HistoryPageClient } from "@/components/HistoryPageClient";

export default async function HistoryPage({ searchParams }: {
  searchParams: Promise<{ child?: string; log?: string }>;
}) {
  const { child, log } = await searchParams;
  const measurementChildId = log === "1" && typeof child === "string" ? child : undefined;
  return <HistoryPageClient key={measurementChildId} measurementChildId={measurementChildId} />;
}
