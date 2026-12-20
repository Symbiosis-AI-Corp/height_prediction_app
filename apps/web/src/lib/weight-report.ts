import { ageAtMeasurement, type ChildRow } from "@notch/core";
import { cdcBmiCutoffs } from "@/lib/cdc-bmi-cutoffs";
import { getSupabase } from "@/lib/supabase";

export type BmiBand = "below5" | "5to85" | "85to95" | "95plus";

export function bmiScreening(sex: number, birth: string, date: string, bmi: number): BmiBand | null {
  if ((sex !== 1 && sex !== 2) || !Number.isFinite(bmi) || bmi <= 0) return null;
  const age = ageAtMeasurement(birth, date) * 12;
  const secondBirthday = `${Number(birth.slice(0, 4)) + 2}${birth.slice(4, 10)}`;
  const twentiethBirthday = `${Number(birth.slice(0, 4)) + 20}${birth.slice(4, 10)}`;
  if (date < secondBirthday || date >= twentiethBirthday) return null;
  const rows = cdcBmiCutoffs[sex];
  const upper = Math.max(1, rows.findIndex(row => row[0] >= age));
  const before = rows[upper - 1];
  const after = rows[upper];
  const fraction = Math.max(0, (age - before[0]) / (after[0] - before[0]));
  const cutoff = (column: 1 | 2 | 3) => before[column] + fraction * (after[column] - before[column]);
  if (bmi < cutoff(1)) return "below5";
  if (bmi < cutoff(2)) return "5to85";
  return bmi < cutoff(3) ? "85to95" : "95plus";
}

export async function readWeightReport(child: ChildRow, premium: boolean) {
  const db = getSupabase();
  // A logged measurement records height and optional weight on the same date.
  // Predictions can use a weight from around that date, so exclude those rows.
  const weight = (ascending: boolean) => db.from("Prediction")
    .select("measuredOn,heightCm,weightKg")
    .eq("userId", child.userId).eq("childId", child.id).eq("kind", "measurement")
    .not("weightKg", "is", null).not("measuredOn", "is", null)
    .order("measuredOn", { ascending }).order("createdAt", { ascending: false })
    .order("id").limit(1).maybeSingle();
  const [latest, earliest] = await Promise.all([weight(false), premium ? weight(true) : null]);
  if (latest.error || earliest?.error) throw new Error("Unable to load weight measurements");
  const end = latest.data;
  if (!end) return null;
  const bmi = end.weightKg / (end.heightCm / 100) ** 2;
  const band = bmiScreening(child.sex, child.dateOfBirth, end.measuredOn, bmi);
  const start = earliest?.data;
  const trend = start && start.measuredOn !== end.measuredOn ? {
    start,
    days: (Date.parse(end.measuredOn) - Date.parse(start.measuredOn)) / 86_400_000,
    changeKg: end.weightKg - start.weightKg,
  } : null;
  return { end, bmi, band, trend };
}
