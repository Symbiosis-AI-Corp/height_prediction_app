import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MemoryRateLimitStore,
  clientIdentity,
  createSupabaseRateLimitStore,
  rateLimitResponse,
  readPredictionLimits,
  reserveLlmCall,
  reserveMlCall,
  type CostAlert,
  type GuardConfig,
} from "./rate-limit.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function llmConfig(overrides: Partial<GuardConfig> = {}): GuardConfig {
  return {
    identityLimit: 2,
    identityWindowMs: HOUR,
    budgetLimitMilliUsd: 50,
    budgetWindowMs: DAY,
    milliUsdPerRequest: 20,
    alertThresholdsMilliUsd: [20, 40],
    ...overrides,
  };
}

test("a normal call is allowed and the next one past the cap is not", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig();
  const alerts: CostAlert[] = [];
  const base = {
    identity: "user:family",
    store,
    config,
    notify: (alert: CostAlert) => {
      alerts.push(alert);
    },
  };

  const first = await reserveLlmCall({ ...base, now: 0 });
  const second = await reserveLlmCall({ ...base, now: 1_000 });
  const third = await reserveLlmCall({ ...base, now: 2_000 });

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  if (third.allowed) return;
  assert.equal(third.scope, "identity");
  assert.equal(third.remaining, 0);
  assert.equal(store.countOf("llm-budget"), 40);

  const body = rateLimitResponse(third, 2_000);
  assert.match(body.detail, /Too many predictions/);
  assert.equal(body.headers["Retry-After"], String(Math.ceil((HOUR - 2_000) / 1000)));
  assert.equal(body.headers["X-RateLimit-Limit"], "2");
});

test("the identity window opens again after it elapses", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig({
    budgetLimitMilliUsd: 10_000,
    alertThresholdsMilliUsd: [],
  });
  const base = {
    identity: "ip:1.1.1.1",
    store,
    config,
    notify: () => {},
  };

  assert.equal((await reserveLlmCall({ ...base, now: 0 })).allowed, true);
  assert.equal((await reserveLlmCall({ ...base, now: 1_000 })).allowed, true);
  assert.equal((await reserveLlmCall({ ...base, now: HOUR })).allowed, true);
});

test("accounts do not share a cap, and guests are keyed by the platform IP", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig({
    budgetLimitMilliUsd: 10_000,
    alertThresholdsMilliUsd: [],
  });
  const notify = () => {};

  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  const other = await reserveLlmCall({
    identity: "user:b",
    store,
    config,
    now: 0,
    notify,
  });
  assert.equal(other.allowed, true);

  const headers = new Headers({
    "x-real-ip": "203.0.113.9",
    "x-forwarded-for": "198.51.100.4, 203.0.113.9",
  });
  assert.equal(clientIdentity("user_1", headers), "user:user_1");
  assert.equal(clientIdentity(null, headers), "ip:203.0.113.9");
  assert.equal(
    clientIdentity(null, new Headers({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" })),
    "ip:198.51.100.4",
  );
  assert.equal(clientIdentity("  ", new Headers()), "ip:unknown");
});

test("the daily budget stops further AI calls and alerts once per threshold", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig({ identityLimit: 10 });
  const alerts: CostAlert[] = [];
  const base = {
    identity: "user:family",
    store,
    config,
    notify: (alert: CostAlert) => {
      alerts.push(alert);
    },
  };

  const first = await reserveLlmCall({ ...base, now: Date.UTC(2026, 11, 11, 15) });
  const second = await reserveLlmCall({ ...base, now: Date.UTC(2026, 11, 11, 15, 1) });
  const third = await reserveLlmCall({ ...base, now: Date.UTC(2026, 11, 11, 15, 2) });
  const repeat = await reserveLlmCall({
    ...base,
    identity: "user:other",
    now: Date.UTC(2026, 11, 11, 15, 3),
  });

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  assert.equal(repeat.allowed, false);
  if (third.allowed) return;
  assert.equal(third.scope, "budget");
  assert.match(rateLimitResponse(third, Date.UTC(2026, 11, 11, 15, 2)).detail, /today's usage limit/);
  assert.deepEqual(
    alerts.map((alert) => alert.thresholdUsd),
    [0.02, 0.04],
  );
  assert.equal(alerts[0]?.day, "2026-12-11");
  assert.equal(store.countOf("llm-budget"), 40);
});

test("one call can cross two thresholds and a second instance does not repeat them", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig({
    identityLimit: 10,
    budgetLimitMilliUsd: 100,
    milliUsdPerRequest: 50,
    alertThresholdsMilliUsd: [20, 40],
  });
  const alerts: CostAlert[] = [];
  const notify = (alert: CostAlert) => {
    alerts.push(alert);
  };

  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  await reserveLlmCall({ identity: "user:b", store, config, now: 1_000, notify });

  assert.deepEqual(
    alerts.map((alert) => alert.thresholdUsd),
    [0.02, 0.04],
  );
});

test("an over-limit caller does not add to the shared budget", async () => {
  const store = new MemoryRateLimitStore();
  const config = llmConfig({ alertThresholdsMilliUsd: [] });
  const notify = () => {};
  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify });
  assert.equal(store.countOf("llm-budget"), 40);
});

test("the ML cap is separate from the AI cap", async () => {
  const store = new MemoryRateLimitStore();
  const ml = { identityLimit: 1, identityWindowMs: HOUR };
  assert.equal(
    (await reserveMlCall({ identity: "user:a", store, config: ml, now: 0 })).allowed,
    true,
  );
  const denied = await reserveMlCall({
    identity: "user:a",
    store,
    config: ml,
    now: 1_000,
  });
  assert.equal(denied.allowed, false);
  assert.equal(
    (
      await reserveLlmCall({
        identity: "user:a",
        store,
        config: llmConfig({ alertThresholdsMilliUsd: [] }),
        now: 1_000,
        notify: () => {},
      })
    ).allowed,
    true,
  );
});

test("defaults apply when env is empty or unreadable", () => {
  const config = readPredictionLimits({});
  assert.equal(config.llm.identityLimit, 5);
  assert.equal(config.llm.identityWindowMs, HOUR);
  assert.equal(config.llm.milliUsdPerRequest, 10);
  assert.equal(config.llm.budgetLimitMilliUsd, 25_000);
  assert.equal(config.llm.budgetWindowMs, DAY);
  assert.deepEqual(config.llm.alertThresholdsMilliUsd, [1_000, 5_000, 10_000]);
  assert.equal(config.ml.identityLimit, 10);
  assert.equal(config.ml.identityWindowMs, HOUR);

  const garbage = readPredictionLimits({
    LLM_RATE_LIMIT: "0",
    LLM_USD_PER_REQUEST: "nope",
    LLM_COST_ALERT_USD: "5, 1, 5, 100",
    LLM_DAILY_COST_LIMIT_USD: "20",
    ML_RATE_LIMIT: "15",
  });
  assert.equal(garbage.llm.identityLimit, 5);
  assert.equal(garbage.llm.milliUsdPerRequest, 10);
  assert.deepEqual(garbage.llm.alertThresholdsMilliUsd, [1_000, 5_000]);
  assert.equal(garbage.ml.identityLimit, 15);
});

test("a missing database function keeps limiting in memory", async () => {
  const store = createSupabaseRateLimitStore(async () => {
    throw Object.assign(new Error("Could not find the function consume_rate_limit"), {
      code: "PGRST202",
    });
  });
  const config = llmConfig({ alertThresholdsMilliUsd: [] });
  const notify = () => {};
  assert.equal(
    (await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify })).allowed,
    true,
  );
  assert.equal(
    (await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify })).allowed,
    true,
  );
  assert.equal(
    (await reserveLlmCall({ identity: "user:a", store, config, now: 0, notify })).allowed,
    false,
  );
});

test("a successful database response is treated as metered", async () => {
  const store = createSupabaseRateLimitStore(async () => ({
    allowed: true,
    limit: 2,
    remaining: 1,
    count: 1,
    resetAt: 5_000,
    metered: false,
  }));
  const decision = await reserveMlCall({
    identity: "user:a",
    store,
    config: { identityLimit: 2, identityWindowMs: HOUR },
    now: 0,
  });
  assert.deepEqual(decision, { allowed: true, metered: true });
});

test("a store outage fails open and does not alert", async () => {
  const alerts: CostAlert[] = [];
  const store = createSupabaseRateLimitStore(async () => {
    throw new Error("fetch failed");
  });
  const decision = await reserveLlmCall({
    identity: "user:a",
    store,
    config: llmConfig(),
    now: 0,
    notify: (alert) => {
      alerts.push(alert);
    },
  });
  assert.deepEqual(decision, { allowed: true, metered: false });
  assert.deepEqual(alerts, []);
});
