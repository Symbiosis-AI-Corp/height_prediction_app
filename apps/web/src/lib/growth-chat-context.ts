import { ageAtMeasurement, type ChildRow } from "@notch/core";
import { getSupabase } from "@/lib/supabase";
import { readWeightReport } from "@/lib/weight-report";

export async function readGrowthChatContext(child: ChildRow) {
  const db = getSupabase();
  const height = (ascending: boolean) => db.from("Prediction")
    .select("measuredOn,heightCm,timeOfDay,setting")
    .eq("userId", child.userId).eq("childId", child.id).eq("kind", "measurement")
    .not("measuredOn", "is", null)
    .order("measuredOn", { ascending }).order("createdAt", { ascending: false })
    .order("id").limit(1).maybeSingle();
  const [first, last, predictions, weight] = await Promise.all([
    height(true),
    height(false),
    db.from("Prediction").select("currentAgeYears,targetAgeYears,predHeightCm")
      .eq("userId", child.userId).eq("childId", child.id).eq("kind", "prediction")
      .not("predHeightCm", "is", null)
      .order("createdAt", { ascending: false }).order("id").limit(2),
    readWeightReport(child, true),
  ]);
  if (first.error || last.error || predictions.error) throw new Error("Unable to load growth chat context");
  const round = (value: number) => Number(value.toFixed(1));
  const age = (day: string) => round(ageAtMeasurement(child.dateOfBirth, day));
  const start = first.data;
  const end = last.data;
  const days = start && end ? (Date.parse(end.measuredOn) - Date.parse(start.measuredOn)) / 86_400_000 : 0;
  const heightChange = start && end ? end.heightCm - start.heightCm : null;
  const measurement = (row: NonNullable<typeof end>) => ({
    ageYears: age(row.measuredOn), heightCm: round(row.heightCm), timeOfDay: row.timeOfDay, setting: row.setting,
  });
  return {
    approximateCurrentAgeYears: age(new Date().toISOString().slice(0, 10)),
    observedHeight: {
      latest: end ? measurement(end) : null,
      earliest: start && days > 0 ? measurement(start) : null,
      elapsedDays: days || null,
      changeCm: days > 0 && heightChange !== null ? round(heightChange) : null,
      annualizedCm: days >= 90 && heightChange !== null && heightChange >= 0
        ? round(heightChange * 365.2425 / days) : null,
    },
    weight: weight ? {
      latestAgeYears: age(weight.end.measuredOn),
      latestKg: round(weight.end.weightKg),
      bmi: round(weight.bmi),
      bmiBand: weight.band,
      changeKg: weight.trend ? round(weight.trend.changeKg) : null,
      elapsedDays: weight.trend?.days ?? null,
    } : null,
    modelProjectionsNewestFirst: predictions.data.map(row => ({
      inputAgeYears: round(row.currentAgeYears), targetAgeYears: row.targetAgeYears, estimatedHeightCm: round(row.predHeightCm),
    })),
  };
}
