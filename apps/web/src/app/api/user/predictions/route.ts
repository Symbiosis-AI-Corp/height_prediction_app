import { NextResponse } from "next/server";

import type { PredictionSession } from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { ageYearsFromDateOfBirth, isPredictionInterval, toIsoString } from "@notch/core";
import { getSupabase } from "@/lib/supabase";

type PredictionRow = {
  id: string;
  createdAt: string;
  sex: number;
  currentAgeYears: number;
  targetAgeYears: number;
  heightCm: number;
  predHeightCm: number;
  heightInterval?: unknown;
  llmPredHeightCm: number | null;
  childId: string | null;
  child: { displayName: string } | null;
};

// PostgREST embeds the related row under the alias declared in the select
// string. `child:Child(...)` resolves the Prediction.childId -> Child.id
// foreign key and returns it as `child`, matching Prisma's old `include` shape.
const SUMMARY_SELECT =
  "id, createdAt, sex, currentAgeYears, targetAgeYears, heightCm, predHeightCm, llmPredHeightCm, childId, child:Child(displayName)";
const SUMMARY_WITH_INTERVAL = `${SUMMARY_SELECT}, heightInterval`;

function missingHeightInterval(error: { code: string; message: string } | null) {
  return error && (error.code === "42703" || error.code === "PGRST204") && error.message.includes("heightInterval");
}

function toSummary(prediction: PredictionRow) {
  return {
    id: prediction.id,
    createdAt: toIsoString(prediction.createdAt),
    sex: prediction.sex,
    currentAgeYears: prediction.currentAgeYears,
    targetAgeYears: prediction.targetAgeYears,
    // The measured height that produced this prediction. Included so the growth
    // chart can plot observed points, not just predicted ones.
    heightCm: prediction.heightCm,
    predHeightCm: prediction.predHeightCm,
    heightInterval: isPredictionInterval(prediction.heightInterval) ? prediction.heightInterval : null,
    llmPredHeightCm: prediction.llmPredHeightCm,
    childId: prediction.childId,
    childName: prediction.child?.displayName ?? null,
  };
}

export async function GET(request: Request) {
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const db = getSupabase();
    const all = new URL(request.url).searchParams.get("all") === "1";
    let includeInterval = true;
    const readPage = (afterId: string) => {
      const query = db
        .from("Prediction")
        .select(includeInterval ? SUMMARY_WITH_INTERVAL : SUMMARY_SELECT)
        .eq("userId", user.id)
        .not("predHeightCm", "is", null);
      return all ? query.gt("id", afterId).order("id").limit(500)
        : query.order("createdAt", { ascending: false }).limit(50);
    };

    const rows: PredictionRow[] = [];
    let afterId = "";
    while (true) {
      const page = await readPage(afterId);
      if (includeInterval && missingHeightInterval(page.error)) {
        includeInterval = false;
        continue;
      }
      if (page.error) throw new Error(page.error.message);
      const pageRows = page.data as unknown as PredictionRow[];
      if (!pageRows.length) break;
      rows.push(...pageRows);
      if (!all) break;
      afterId = pageRows[pageRows.length - 1].id;
    }

    return NextResponse.json(rows.map(toSummary));
  } catch (error) {
    console.error("Failed to list predictions:", error);
    return NextResponse.json(
      { error: "Failed to load predictions" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  const body = (await request.json()) as PredictionSession;
  const { inputs, result, llmResult, childId, measurementId, savedPredictionId } = body;

  try {
    const supabase = getSupabase();

    let measurementContext = {};
    if (measurementId && !childId && !savedPredictionId) {
      return NextResponse.json({ error: "Child is required for a saved measurement" }, { status: 400 });
    }
    if (childId && !savedPredictionId) {
      const { data: child, error: childError } = await supabase
        .from("Child")
        .select("id,dateOfBirth,sex")
        .eq("id", childId)
        .eq("userId", user.id)
        .is("deletedAt", null)
        .maybeSingle();

      if (childError) throw new Error(childError.message);
      if (!child) {
        return NextResponse.json({ error: "Child not found" }, { status: 400 });
      }
      if (measurementId) {
        const { data: measurement, error } = await supabase.from("Prediction")
          .select("heightCm,measuredOn,timeOfDay,setting")
          .eq("id", measurementId).eq("childId", childId).eq("userId", user.id)
          .eq("kind", "measurement").maybeSingle();
        if (error) throw new Error(error.message);
        if (!measurement || measurement.heightCm !== inputs.height_cm || child.sex !== inputs.sex ||
            ageYearsFromDateOfBirth(child.dateOfBirth, measurement.measuredOn) !== inputs.current_age_years) {
          return NextResponse.json({ error: "Saved measurement no longer matches the prediction" }, { status: 409 });
        }
        const { measuredOn, timeOfDay, setting } = measurement;
        measurementContext = { measuredOn, timeOfDay, setting };
      }
    }

    const values = {
        sex: inputs.sex,
        heightCm: inputs.height_cm,
        weightKg: inputs.weight_kg,
        currentAgeYears: inputs.current_age_years,
        targetAgeYears: inputs.target_age_years,
        motherHeightCm: inputs.mother_height_cm ?? null,
        fatherHeightCm: inputs.father_height_cm ?? null,
        predHeightCm: result.pred_height_cm,
        predWeightKg: result.pred_weight_kg,
        predBmi: result.pred_bmi,
        modelVersion: result.model_version,
        llmPredHeightCm: llmResult?.pred_height_cm ?? null,
        llmReasoning: llmResult?.reasoning ?? null,
        llmMidParentalHeight: llmResult?.mid_parental_height_cm ?? null,
        llmModel: llmResult?.model ?? null,
        llmStatureBand: llmResult?.stature_band ?? null,
        llmGuidance: llmResult?.guidance ?? null,
    };
    const heightInterval = isPredictionInterval(result.intervals?.height) ? result.intervals.height : null;
    const save = (includeInterval: boolean) => {
      const fields = includeInterval ? { ...values, heightInterval } : values;
      const table = supabase.from("Prediction");
      const query = savedPredictionId
        ? table.update(fields).eq("id", savedPredictionId).eq("userId", user.id).eq("kind", "prediction")
        : table.insert({ ...fields, ...measurementContext, userId: user.id, childId: childId ?? null });
      return query.select(includeInterval ? SUMMARY_WITH_INTERVAL : SUMMARY_SELECT).maybeSingle();
    };
    // A missing column rejects the entire write, so retrying without it cannot duplicate a prediction.
    const saveResult = await save(true);
    const { data, error } = missingHeightInterval(saveResult.error) ? await save(false) : saveResult;

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Prediction not found" }, { status: 404 });

    return NextResponse.json(
      toSummary(data as unknown as PredictionRow),
      { status: savedPredictionId ? 200 : 201 },
    );
  } catch (error) {
    console.error("Failed to save prediction:", error);
    return NextResponse.json(
      { error: "Failed to save prediction" },
      { status: 500 },
    );
  }
}
