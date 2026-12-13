import { NextResponse } from "next/server";

import { enforceMlLimit } from "@/lib/prediction-limits";
import {
  assertWithinModelDomain,
  predict,
  UpstreamError,
  ValidationError,
  validateInputs,
} from "@/lib/prediction-api";

/**
 * SVR prediction, served by the Google Cloud backend.
 *
 * Deliberately unauthenticated, matching the Python function it replaces —
 * guest predictions are a product feature. The per-identity limit is the
 * boundary in front of that public backend.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body" }, { status: 400 });
  }

  try {
    // Validated here rather than upstream: the survey backend collapses all
    // internal failures into a generic 500, so specific messages must originate
    // on this side to reach the user.
    const inputs = validateInputs((body ?? {}) as Record<string, unknown>);
    // Applied here rather than in validateInputs, which the LLM route shares.
    assertWithinModelDomain(inputs);
    const limited = await enforceMlLimit(request);
    if (limited) return limited;
    const result = await predict(inputs);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ detail: error.message }, { status: 400 });
    }
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { detail: error.message },
        { status: error.status },
      );
    }
    console.error("Unexpected error in prediction route:", error);
    return NextResponse.json({ detail: "Prediction failed" }, { status: 500 });
  }
}
