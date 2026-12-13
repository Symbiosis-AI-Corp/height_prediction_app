/**
 * Prediction rate limits and the daily LLM spend cap.
 *
 * The AI estimate and the birth explanation each call OpenAI, so they are the
 * routes that can run up a bill. The ML prediction is cheaper but publicly
 * reachable, so it gets its own per-identity ceiling. Counts live in Postgres
 * when `consume_rate_limit` is installed (see supabase/setup.sql) and in this
 * process otherwise — one serverless instance is not a global limit, which is
 * why production has to run that SQL.
 *
 * Identity is checked before the daily budget. A caller who is already over
 * their own limit must not be able to add to the shared spend.
 */

export type ConsumeArgs = {
  bucket: string;
  limit: number;
  windowMs: number;
  cost: number;
  now: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Total recorded in this window after the attempt. Unchanged when denied. */
  count: number;
  resetAt: number;
  /**
   * False when the store could not write. `count` is not a spend total then,
   * and callers must not fire cost alerts from it.
   */
  metered: boolean;
};

export type RateLimitStore = {
  consume(input: ConsumeArgs): Promise<RateLimitResult>;
};

type BucketRow = {
  windowStart: number;
  count: number;
};

export class MemoryRateLimitStore implements RateLimitStore {
  private rows = new Map<string, BucketRow>();

  async consume(input: ConsumeArgs): Promise<RateLimitResult> {
    assertConsumeArgs(input);
    const windowStart = Math.floor(input.now / input.windowMs) * input.windowMs;
    const resetAt = windowStart + input.windowMs;
    const existing = this.rows.get(input.bucket);
    const prior =
      existing && existing.windowStart === windowStart ? existing.count : 0;

    if (prior + input.cost > input.limit) {
      this.rows.set(input.bucket, { windowStart, count: prior });
      return {
        allowed: false,
        limit: input.limit,
        remaining: Math.max(input.limit - prior, 0),
        count: prior,
        resetAt,
        metered: true,
      };
    }

    const count = prior + input.cost;
    this.rows.set(input.bucket, { windowStart, count });
    return {
      allowed: true,
      limit: input.limit,
      remaining: Math.max(input.limit - count, 0),
      count,
      resetAt,
      metered: true,
    };
  }

  countOf(bucket: string): number {
    return this.rows.get(bucket)?.count ?? 0;
  }
}

export type RpcConsume = (input: ConsumeArgs) => Promise<RateLimitResult>;

/**
 * Uses the database function when it exists. A missing function means the SQL
 * has not been applied yet, so the process keeps a local limit rather than
 * refusing every estimate. Any other store failure fails open: a Supabase
 * blip should not take predictions offline, and the error log is the signal.
 */
export function createSupabaseRateLimitStore(rpc: RpcConsume): RateLimitStore {
  const memory = new MemoryRateLimitStore();
  let warnedMissing = false;

  return {
    async consume(input) {
      try {
        const result = await rpc(input);
        return { ...result, metered: true };
      } catch (error) {
        if (isSetupGap(error)) {
          if (!warnedMissing) {
            warnedMissing = true;
            console.error(
              "consume_rate_limit is not usable. Apply the rate-limit section of apps/web/supabase/setup.sql. Limits are in-memory on this instance until then.",
            );
          }
          return memory.consume(input);
        }
        console.error("Rate limit store failed open:", error);
        return {
          allowed: true,
          limit: input.limit,
          remaining: input.limit,
          count: 0,
          resetAt:
            Math.floor(input.now / input.windowMs) * input.windowMs +
            input.windowMs,
          metered: false,
        };
      }
    },
  };
}

export type GuardConfig = {
  identityLimit: number;
  identityWindowMs: number;
  /** Hard stop for estimated LLM spend in this window, in thousandths of a dollar. */
  budgetLimitMilliUsd: number;
  budgetWindowMs: number;
  milliUsdPerRequest: number;
  alertThresholdsMilliUsd: number[];
};

export type MlLimitConfig = {
  identityLimit: number;
  identityWindowMs: number;
};

export type PredictionLimitConfig = {
  llm: GuardConfig;
  ml: MlLimitConfig;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const LLM_LIMIT_DEFAULTS = {
  identityLimit: 5,
  identityWindowSeconds: 60 * 60,
  usdPerRequest: 0.01,
  dailyBudgetUsd: 25,
  alertThresholdsUsd: [1, 5, 10],
} as const;

export const ML_LIMIT_DEFAULTS = {
  identityLimit: 10,
  identityWindowSeconds: 60 * 60,
} as const;

export function readPredictionLimits(
  env: Record<string, string | undefined>,
): PredictionLimitConfig {
  const identityWindowMs =
    positiveInt(
      env.LLM_RATE_WINDOW_SECONDS,
      LLM_LIMIT_DEFAULTS.identityWindowSeconds,
      7 * 24 * 60 * 60,
    ) * 1000;
  const budgetLimitMilliUsd = usdToMilli(
    env.LLM_DAILY_COST_LIMIT_USD,
    LLM_LIMIT_DEFAULTS.dailyBudgetUsd,
  );
  const defaultsMilli = LLM_LIMIT_DEFAULTS.alertThresholdsUsd.map(
    (usd) => usd * 1000,
  );

  return {
    llm: {
      identityLimit: positiveInt(
        env.LLM_RATE_LIMIT,
        LLM_LIMIT_DEFAULTS.identityLimit,
        10_000,
      ),
      identityWindowMs,
      budgetLimitMilliUsd,
      budgetWindowMs: DAY_MS,
      milliUsdPerRequest: usdToMilli(
        env.LLM_USD_PER_REQUEST,
        LLM_LIMIT_DEFAULTS.usdPerRequest,
      ),
      alertThresholdsMilliUsd: thresholds(
        env.LLM_COST_ALERT_USD,
        defaultsMilli,
        budgetLimitMilliUsd,
      ),
    },
    ml: {
      identityLimit: positiveInt(
        env.ML_RATE_LIMIT,
        ML_LIMIT_DEFAULTS.identityLimit,
        10_000,
      ),
      identityWindowMs:
        positiveInt(
          env.ML_RATE_WINDOW_SECONDS,
          ML_LIMIT_DEFAULTS.identityWindowSeconds,
          7 * 24 * 60 * 60,
        ) * 1000,
    },
  };
}

export function clientIdentity(
  userId: string | null,
  headers: Headers,
): string {
  const signedIn = userId?.trim();
  if (signedIn) return `user:${sanitize(signedIn)}`;

  // Vercel sets x-real-ip and overwrites the client-supplied x-forwarded-for.
  // Prefer the platform header so a guest cannot pick their own bucket.
  const realIp = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `ip:${sanitize(realIp || forwarded || "unknown")}`;
}

function sanitize(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9_.:-]/g, "_").slice(0, 120);
  return cleaned.length > 0 ? cleaned : "unknown";
}

export type CostAlert = {
  thresholdUsd: number;
  spentUsd: number;
  day: string;
};

export type Reservation =
  | { allowed: true; metered: boolean }
  | {
      allowed: false;
      scope: "identity" | "budget";
      limit: number;
      remaining: number;
      resetAt: number;
    };

export async function reserveLlmCall(input: {
  identity: string;
  store: RateLimitStore;
  config: GuardConfig;
  now: number;
  notify: (alert: CostAlert) => Promise<void> | void;
}): Promise<Reservation> {
  const identityResult = await input.store.consume({
    bucket: `llm:${input.identity}`,
    limit: input.config.identityLimit,
    windowMs: input.config.identityWindowMs,
    cost: 1,
    now: input.now,
  });
  if (!identityResult.metered) return { allowed: true, metered: false };
  if (!identityResult.allowed) return denial("identity", identityResult);

  const budget = await input.store.consume({
    bucket: "llm-budget",
    limit: input.config.budgetLimitMilliUsd,
    windowMs: input.config.budgetWindowMs,
    cost: input.config.milliUsdPerRequest,
    now: input.now,
  });
  if (!budget.metered) return { allowed: true, metered: false };
  if (!budget.allowed) return denial("budget", budget);

  const previous = budget.count - input.config.milliUsdPerRequest;
  const day = utcDay(input.now, input.config.budgetWindowMs);
  for (const threshold of input.config.alertThresholdsMilliUsd) {
    if (previous >= threshold || budget.count < threshold) continue;
    const claimed = await input.store.consume({
      bucket: `llm-alert:${threshold}`,
      limit: 1,
      windowMs: input.config.budgetWindowMs,
      cost: 1,
      now: input.now,
    });
    if (!claimed.allowed && claimed.metered) continue;
    try {
      await input.notify({
        thresholdUsd: threshold / 1000,
        spentUsd: budget.count / 1000,
        day,
      });
    } catch (error) {
      console.error("Cost alert failed:", error);
    }
  }

  return { allowed: true, metered: true };
}

export async function reserveMlCall(input: {
  identity: string;
  store: RateLimitStore;
  config: MlLimitConfig;
  now: number;
}): Promise<Reservation> {
  const result = await input.store.consume({
    bucket: `ml:${input.identity}`,
    limit: input.config.identityLimit,
    windowMs: input.config.identityWindowMs,
    cost: 1,
    now: input.now,
  });
  if (!result.metered) return { allowed: true, metered: false };
  if (!result.allowed) return denial("identity", result);
  return { allowed: true, metered: true };
}

export function rateLimitResponse(
  denial: Extract<Reservation, { allowed: false }>,
  now: number,
): { detail: string; headers: Record<string, string> } {
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((denial.resetAt - now) / 1000),
  );
  const wait = waitPhrase(retryAfterSeconds);
  const detail =
    denial.scope === "budget"
      ? `The AI estimate is temporarily unavailable because today's usage limit was reached. ${wait}`
      : `Too many predictions. ${wait}`;
  const headers: Record<string, string> = {
    "Retry-After": String(retryAfterSeconds),
  };
  if (denial.scope === "identity") {
    headers["X-RateLimit-Limit"] = String(denial.limit);
    headers["X-RateLimit-Remaining"] = String(denial.remaining);
  }
  return { detail, headers };
}

function denial(
  scope: "identity" | "budget",
  result: RateLimitResult,
): Extract<Reservation, { allowed: false }> {
  return {
    allowed: false,
    scope,
    limit: result.limit,
    remaining: result.remaining,
    resetAt: result.resetAt,
  };
}

function waitPhrase(retryAfterSeconds: number): string {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  if (minutes <= 1) return "Please try again in a minute.";
  if (minutes < 60) return `Please try again in ${minutes} minutes.`;
  const hours = Math.ceil(minutes / 60);
  if (hours === 1) return "Please try again in an hour.";
  return `Please try again in ${hours} hours.`;
}

function utcDay(now: number, windowMs: number): string {
  const start = Math.floor(now / windowMs) * windowMs;
  return new Date(start).toISOString().slice(0, 10);
}

function assertConsumeArgs(input: ConsumeArgs): void {
  if (
    !input.bucket ||
    input.limit < 1 ||
    input.windowMs < 1000 ||
    input.windowMs % 1000 !== 0 ||
    input.cost < 1
  ) {
    throw new Error("Invalid rate limit request");
  }
}

function positiveInt(
  raw: string | undefined,
  fallback: number,
  max: number,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1 || value > max) return fallback;
  return Math.round(value);
}

function usdToMilli(raw: string | undefined, fallbackUsd: number): number {
  const usd =
    raw === undefined || raw.trim() === "" ? fallbackUsd : Number(raw);
  if (!Number.isFinite(usd) || usd <= 0 || usd > 100_000) {
    return Math.round(fallbackUsd * 1000);
  }
  return Math.max(1, Math.round(usd * 1000));
}

function thresholds(
  raw: string | undefined,
  fallbackMilli: number[],
  capMilli: number,
): number[] {
  const parsed =
    raw === undefined || raw.trim() === ""
      ? fallbackMilli
      : raw.split(",").map((part) => Math.round(Number(part.trim()) * 1000));
  const clean = [...new Set(parsed)]
    .filter((value) => Number.isFinite(value) && value > 0 && value <= capMilli)
    .sort((a, b) => a - b);
  if (clean.length > 0) return clean;
  return fallbackMilli.filter((value) => value <= capMilli);
}

function isSetupGap(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code =
    "code" in error && typeof error.code === "string" ? error.code : "";
  const message =
    "message" in error && typeof error.message === "string"
      ? error.message
      : "";
  return (
    code === "PGRST202" ||
    code === "42883" ||
    code === "42501" ||
    /consume_rate_limit|schema cache/i.test(message)
  );
}
