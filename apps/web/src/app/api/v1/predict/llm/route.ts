import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { LlmError, predictHeightLlm } from "@/lib/llm-predictor";
import { enforceLlmLimit } from "@/lib/prediction-limits";
import {
  isLocale,
  isValidParentHeight,
  isValidParentWeight,
  LOCALE_COOKIE,
  PARENT_LIMITS,
  resolveLocale,
} from "@notch/core";
import { ValidationError, validateInputs } from "@/lib/prediction-api";

/**
 * LLM height estimate.
 *
 * Runs in this app rather than on the Google Cloud backend, which serves the ML
 * model only. This is the endpoint with a real per-request cost, so the
 * per-account limit and the daily spend cap run after validation and before
 * the OpenAI call. Premium gating can use the same spot later.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body" }, { status: 400 });
  }

  const raw = (body ?? {}) as Record<string, unknown>;

  try {
    // Shares the ML path's validation so both endpoints reject the same inputs
    // with the same messages.
    const base = validateInputs(raw);

    const motherHeight = Number(raw.mother_height_cm);
    const fatherHeight = Number(raw.father_height_cm);
    for (const [label, value] of [
      ["mother_height_cm", motherHeight],
      ["father_height_cm", fatherHeight],
    ] as const) {
      if (!isValidParentHeight(value)) {
        throw new ValidationError(
          `${label} must be between ${PARENT_LIMITS.heightCm.min} and ${PARENT_LIMITS.heightCm.max}`,
        );
      }
    }

    // Weights are genuinely optional, so absent is fine but present-and-nonsense
    // is not: a value out of range is a unit mistake worth rejecting rather than
    // quietly feeding to the model.
    const parentWeight = (key: "mother_weight_kg" | "father_weight_kg") => {
      const value = raw[key];
      if (value === undefined || value === null || value === "") return undefined;
      const parsed = Number(value);
      if (!isValidParentWeight(parsed)) {
        throw new ValidationError(
          `${key} must be between ${PARENT_LIMITS.weightKg.min} and ${PARENT_LIMITS.weightKg.max}`,
        );
      }
      return parsed;
    };

    // Native clients send their language preference in the body.
    const locale = isLocale(raw.locale)
      ? raw.locale
      : resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);

    const limited = await enforceLlmLimit(request);
    if (limited) return limited;

    const result = await predictHeightLlm({
      ...base,
      mother_height_cm: motherHeight,
      father_height_cm: fatherHeight,
      mother_weight_kg: parentWeight("mother_weight_kg"),
      father_weight_kg: parentWeight("father_weight_kg"),
      ethnicities: raw.ethnicities,
      locale,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ detail: error.message }, { status: 400 });
    }
    if (error instanceof LlmError) {
      return NextResponse.json(
        { detail: error.message },
        { status: error.status },
      );
    }
    console.error("Unexpected error in LLM prediction route:", error);
    return NextResponse.json(
      { detail: "LLM prediction failed" },
      { status: 500 },
    );
  }
}
