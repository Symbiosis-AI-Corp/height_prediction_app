import { toIsoString } from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

const PAGE_SIZE = 500;
const headers = [
  "record_type", "record_id", "child_id", "child_name", "sex", "date_of_birth",
  "created_at_utc", "measured_on", "time_of_day", "measurement_setting",
  "measured_height_cm", "measured_weight_kg", "age_years", "target_age_years",
  "predicted_height_cm", "llm_predicted_height_cm", "predicted_weight_kg", "predicted_bmi",
  "mother_height_cm", "father_height_cm", "ethnicities", "model_version",
] as const;

type Cell = string | number | null;
type CsvRow = Partial<Record<(typeof headers)[number], Cell>>;

function csvCell(value: Cell | undefined): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  // Quoting alone doesn't stop a spreadsheet from evaluating a formula.
  const safe = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

async function readAll<T extends { id: string }>(
  readPage: (afterId: string) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  let afterId = "";
  while (true) {
    const { data, error } = await readPage(afterId);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
    afterId = data[data.length - 1].id;
  }
}

export async function GET() {
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const db = getSupabase();
    const [children, history] = await Promise.all([
      readAll(afterId => db.from("Child")
        .select("id,displayName,sex,dateOfBirth,createdAt,motherHeightCm,fatherHeightCm,ethnicities")
        .eq("userId", user.id).is("deletedAt", null)
        .gt("id", afterId).order("id").limit(PAGE_SIZE)),
      readAll(afterId => db.from("Prediction")
        .select("id,childId,kind,sex,createdAt,measuredOn,timeOfDay,setting,heightCm,weightKg,currentAgeYears,targetAgeYears,predHeightCm,llmPredHeightCm,predWeightKg,predBmi,motherHeightCm,fatherHeightCm,modelVersion")
        .eq("userId", user.id)
        .gt("id", afterId).order("id").limit(PAGE_SIZE)),
    ]);

    const childNames = new Map(children.map(child => [child.id, child.displayName]));
    const rows: CsvRow[] = children.map(child => ({
      record_type: "child",
      record_id: child.id,
      child_id: child.id,
      child_name: child.displayName,
      sex: child.sex,
      date_of_birth: child.dateOfBirth.slice(0, 10),
      created_at_utc: toIsoString(child.createdAt),
      mother_height_cm: child.motherHeightCm,
      father_height_cm: child.fatherHeightCm,
      ethnicities: child.ethnicities?.join("; "),
    }));

    for (const row of history) {
      rows.push({
        record_type: row.kind,
        record_id: row.id,
        child_id: row.childId,
        child_name: row.childId ? childNames.get(row.childId) : undefined,
        sex: row.sex,
        created_at_utc: toIsoString(row.createdAt),
        measured_on: row.measuredOn?.slice(0, 10),
        time_of_day: row.timeOfDay,
        measurement_setting: row.setting,
        measured_height_cm: row.heightCm,
        measured_weight_kg: row.weightKg,
        age_years: row.currentAgeYears,
        target_age_years: row.targetAgeYears,
        predicted_height_cm: row.predHeightCm,
        llm_predicted_height_cm: row.llmPredHeightCm,
        predicted_weight_kg: row.predWeightKg,
        predicted_bmi: row.predBmi,
        mother_height_cm: row.motherHeightCm,
        father_height_cm: row.fatherHeightCm,
        model_version: row.modelVersion,
      });
    }

    const lines = [headers.join(","), ...rows.map(row => headers.map(header => csvCell(row[header])).join(","))];
    return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="heightmaxxing-history.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Failed to export child and prediction history:", error);
    return Response.json({ error: "Failed to export history" }, { status: 500 });
  }
}
