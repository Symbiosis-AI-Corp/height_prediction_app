import { NextResponse } from "next/server";

import { getAuthUserId } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import {
  type ConsumeArgs,
  type CostAlert,
  type RateLimitResult,
  type RateLimitStore,
  MemoryRateLimitStore,
  clientIdentity,
  createSupabaseRateLimitStore,
  rateLimitResponse,
  readPredictionLimits,
  reserveLlmCall,
  reserveMlCall,
} from "@/lib/rate-limit";

let singleton: RateLimitStore | null = null;

/**
 * Shared across requests on this instance. Tests pass their own store into
 * the reserving functions and never touch this.
 */
export function predictionRateLimitStore(): RateLimitStore {
  if (singleton) return singleton;

  const forceMemory = process.env.RATE_LIMIT_STORE === "memory";
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
  );
  if (forceMemory || !configured) {
    if (!configured) {
      console.warn(
        "Prediction rate limits are in-memory because Supabase is not configured.",
      );
    }
    singleton = new MemoryRateLimitStore();
    return singleton;
  }

  singleton = createSupabaseRateLimitStore(async (input) => {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_bucket: input.bucket,
      p_limit: input.limit,
      p_window_seconds: Math.round(input.windowMs / 1000),
      p_cost: input.cost,
    });
    if (error) throw error;
    return parseConsumeResult(data, input);
  });
  return singleton;
}

/** AI estimate and birth explanation share one budget and one per-person cap. */
export async function enforceLlmLimit(
  request: Request,
): Promise<NextResponse | null> {
  const config = readPredictionLimits(process.env).llm;
  const decision = await reserveLlmCall({
    identity: await identityFor(request),
    store: predictionRateLimitStore(),
    config,
    now: Date.now(),
    notify: notifyCostAlert,
  });
  return decision.allowed ? null : deny(decision, "llm");
}

export async function enforceMlLimit(
  request: Request,
): Promise<NextResponse | null> {
  const config = readPredictionLimits(process.env).ml;
  const decision = await reserveMlCall({
    identity: await identityFor(request),
    store: predictionRateLimitStore(),
    config,
    now: Date.now(),
  });
  return decision.allowed ? null : deny(decision, "ml");
}

export async function notifyCostAlert(alert: CostAlert): Promise<void> {
  const spent = alert.spentUsd.toFixed(2);
  const threshold = alert.thresholdUsd.toFixed(2);
  const text = `LLM spend crossed $${threshold} on ${alert.day} (estimated $${spent}).`;
  console.error(JSON.stringify({ alert: "llm_daily_cost", text, ...alert }));

  const url = process.env.COST_ALERT_WEBHOOK_URL;
  if (!url) return;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        alert: "llm_daily_cost",
        threshold_usd: alert.thresholdUsd,
        spent_usd: alert.spentUsd,
        day: alert.day,
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      console.error(`Cost alert webhook returned ${response.status}`);
    }
  } catch (error) {
    console.error("Cost alert webhook failed:", error);
  }
}

async function identityFor(request: Request): Promise<string> {
  try {
    return clientIdentity(await getAuthUserId(), request.headers);
  } catch (error) {
    console.error(
      "Rate limit could not read the session; limiting by IP:",
      error,
    );
    return clientIdentity(null, request.headers);
  }
}

function deny(
  decision: Extract<
    Awaited<ReturnType<typeof reserveLlmCall>>,
    { allowed: false }
  >,
  route: "llm" | "ml",
): NextResponse {
  const now = Date.now();
  const body = rateLimitResponse(decision, now);
  console.warn(
    JSON.stringify({
      event: "prediction_rate_limited",
      route,
      scope: decision.scope,
    }),
  );
  return NextResponse.json(
    { detail: body.detail },
    { status: 429, headers: body.headers },
  );
}

function parseConsumeResult(
  data: unknown,
  input: ConsumeArgs,
): RateLimitResult {
  const row =
    data && typeof data === "object"
      ? (data as Record<string, unknown>)
      : {};
  const resetAt =
    typeof row.reset_at === "string" ? Date.parse(row.reset_at) : NaN;
  const count = Number(row.count);
  const limit = Number(row.limit);
  const remaining = Number(row.remaining);
  if (typeof row.allowed !== "boolean" || !Number.isFinite(count)) {
    throw new Error("consume_rate_limit returned an unexpected payload");
  }
  return {
    allowed: row.allowed,
    limit: Number.isFinite(limit) ? limit : input.limit,
    remaining: Number.isFinite(remaining) ? remaining : 0,
    count,
    resetAt: Number.isFinite(resetAt)
      ? resetAt
      : Math.floor(input.now / input.windowMs) * input.windowMs +
        input.windowMs,
    metered: true,
  };
}
