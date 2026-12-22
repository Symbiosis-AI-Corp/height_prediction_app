-- Full schema setup for the Supabase project.
--
-- Paste this into the Supabase dashboard -> SQL Editor -> New query -> Run.
-- It is idempotent, so it is safe to run more than once and safe to run against
-- a database that already has some of these tables.
--
-- Why the SQL Editor and not `prisma db push`: the direct database host is
-- IPv6-only and the shared connection pooler is not provisioned for this
-- project, so no Postgres TCP client can reach it. The SQL Editor goes over
-- HTTPS, which is the same path the application now uses.

-- ---------------------------------------------------------------------------
-- 1. Tables (generated from prisma/schema.prisma via `prisma migrate diff`)
-- ---------------------------------------------------------------------------

-- Parent height and weight live on the account, not the child: they describe the
-- parents, they are the same for every child of one family, and they barely
-- change. "Child" keeps its own parent columns as an optional per-child
-- override, for blended families where the account default does not apply.
CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL,
    "clerkId" TEXT NOT NULL,
    "email" TEXT,
    "motherHeightCm" DOUBLE PRECISION,
    "fatherHeightCm" DOUBLE PRECISION,
    "motherWeightKg" DOUBLE PRECISION,
    "fatherWeightKg" DOUBLE PRECISION,
    "ethnicities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Child" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "sex" INTEGER NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "motherHeightCm" DOUBLE PRECISION,
    "fatherHeightCm" DOUBLE PRECISION,
    "ethnicities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "Child_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Prediction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "childId" TEXT,
    "sex" INTEGER NOT NULL,
    "heightCm" DOUBLE PRECISION NOT NULL,
    "weightKg" DOUBLE PRECISION NOT NULL,
    "currentAgeYears" DOUBLE PRECISION NOT NULL,
    "targetAgeYears" DOUBLE PRECISION NOT NULL,
    "motherHeightCm" DOUBLE PRECISION,
    "fatherHeightCm" DOUBLE PRECISION,
    "predHeightCm" DOUBLE PRECISION NOT NULL,
    "predWeightKg" DOUBLE PRECISION NOT NULL,
    "predBmi" DOUBLE PRECISION NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "llmPredHeightCm" DOUBLE PRECISION,
    "llmReasoning" TEXT,
    "llmMidParentalHeight" DOUBLE PRECISION,
    "llmModel" TEXT,
    "llmStatureBand" TEXT,
    "llmGuidance" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Prediction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GuestPrediction" (
    "id" TEXT NOT NULL,
    "sex" INTEGER NOT NULL,
    "heightCm" DOUBLE PRECISION NOT NULL,
    "weightKg" DOUBLE PRECISION NOT NULL,
    "currentAgeYears" DOUBLE PRECISION NOT NULL,
    "targetAgeYears" DOUBLE PRECISION NOT NULL,
    "motherHeightCm" DOUBLE PRECISION,
    "fatherHeightCm" DOUBLE PRECISION,
    "ethnicities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "predHeightCm" DOUBLE PRECISION NOT NULL,
    "predWeightKg" DOUBLE PRECISION NOT NULL,
    "predBmi" DOUBLE PRECISION NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "llmPredHeightCm" DOUBLE PRECISION,
    "llmModel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestPrediction_pkey" PRIMARY KEY ("id")
);

-- No userId, no foreign key, no IP or user-agent column. Predictions collected
-- without an account must not be linkable to a person. See docs/guest-data.md.

-- Columns added after the tables first shipped.
ALTER TABLE "Child" ADD COLUMN IF NOT EXISTS "ethnicities" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Child" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "Prediction" ADD COLUMN IF NOT EXISTS "childId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "motherHeightCm" DOUBLE PRECISION;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "fatherHeightCm" DOUBLE PRECISION;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "motherWeightKg" DOUBLE PRECISION;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "fatherWeightKg" DOUBLE PRECISION;
-- The family's ethnicities, so predictions don't ask for them every time.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ethnicities" TEXT[] DEFAULT ARRAY[]::TEXT[];
-- How the child's height compared with peers at the time of the prediction, and
-- the suggestions shown with it. Both are LLM output and both are nullable:
-- rows saved before this shipped have neither, and an average child has no
-- guidance by design.
ALTER TABLE "Prediction" ADD COLUMN IF NOT EXISTS "llmStatureBand" TEXT;
ALTER TABLE "Prediction" ADD COLUMN IF NOT EXISTS "llmGuidance" TEXT;

-- ---------------------------------------------------------------------------
-- 2. Indexes and foreign keys
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS "User_clerkId_key" ON "User"("clerkId");
CREATE INDEX IF NOT EXISTS "Child_userId_idx" ON "Child"("userId");
CREATE INDEX IF NOT EXISTS "Prediction_userId_createdAt_idx" ON "Prediction"("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Prediction_childId_idx" ON "Prediction"("childId");
CREATE INDEX IF NOT EXISTS "GuestPrediction_createdAt_idx" ON "GuestPrediction"("createdAt" DESC);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Child_userId_fkey') THEN
        ALTER TABLE "Child" ADD CONSTRAINT "Child_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Prediction_userId_fkey') THEN
        ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Prediction_childId_fkey') THEN
        ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_childId_fkey"
            FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Database-side defaults
--
-- Prisma generated `id` (cuid) and maintained `updatedAt` in the client, so the
-- columns have no database defaults. PostgREST inserts send neither, so without
-- these every INSERT fails on a null primary key and `updatedAt` never changes.
-- ---------------------------------------------------------------------------

-- gen_random_uuid() is in Postgres core as of 13, so no extension is required.
ALTER TABLE "User"       ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;
ALTER TABLE "Child"      ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;
ALTER TABLE "Prediction" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;
ALTER TABLE "GuestPrediction" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;

ALTER TABLE "User"  ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Child" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW."updatedAt" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "User_set_updated_at" ON "User";
CREATE TRIGGER "User_set_updated_at" BEFORE UPDATE ON "User"
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS "Child_set_updated_at" ON "Child";
CREATE TRIGGER "Child_set_updated_at" BEFORE UPDATE ON "Child"
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Access control
--
-- The application connects with the SECRET key, which acts as `service_role`
-- and bypasses row-level security. Ownership is enforced in the route handlers,
-- which scope every query by userId.
--
-- RLS is enabled and NO policies are created, so the publishable/anon key --
-- which is public and ships to browsers -- can read nothing, even if someone
-- later grants it table privileges. This is the important half: without it, a
-- public key could read every family's data.
-- ---------------------------------------------------------------------------

ALTER TABLE "User"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Child"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Prediction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GuestPrediction" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "User", "Child", "Prediction", "GuestPrediction" FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE "User", "Child", "Prediction", "GuestPrediction" TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Make PostgREST notice the new tables
--
-- Without this the API keeps returning PGRST205 ("Could not find the table in
-- the schema cache") until its cache happens to refresh on its own.
-- ---------------------------------------------------------------------------

BEGIN;

-- Existing rows and inserts without an explicit kind remain predictions.
ALTER TABLE "Prediction"
    ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'prediction',
    ADD COLUMN IF NOT EXISTS "measuredOn" DATE,
    ADD COLUMN IF NOT EXISTS "timeOfDay" TEXT CHECK ("timeOfDay" IN ('morning', 'afternoon', 'evening')),
    ADD COLUMN IF NOT EXISTS "setting" TEXT CHECK ("setting" IN ('home', 'clinic', 'other')),
    ADD COLUMN IF NOT EXISTS "heightInterval" JSONB,
    ALTER COLUMN "weightKg" DROP NOT NULL,
    ALTER COLUMN "targetAgeYears" DROP NOT NULL,
    ALTER COLUMN "predHeightCm" DROP NOT NULL,
    ALTER COLUMN "predWeightKg" DROP NOT NULL,
    ALTER COLUMN "predBmi" DROP NOT NULL,
    ALTER COLUMN "modelVersion" DROP NOT NULL;

-- Optional measurement weights and photo estimates. Apply before deploying photo measurement.
DO $$ BEGIN
    ALTER TABLE "Prediction" DROP CONSTRAINT IF EXISTS "Prediction_kind_fields_check";
    ALTER TABLE "Prediction" DROP CONSTRAINT IF EXISTS "Prediction_kind_fields_v2_check";
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"Prediction"'::regclass AND conname = 'Prediction_kind_fields_v3_check') THEN
        ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_kind_fields_v3_check" CHECK (
            ("kind" = 'prediction' AND "weightKg" IS NOT NULL AND "targetAgeYears" IS NOT NULL
                AND "predHeightCm" IS NOT NULL AND "predWeightKg" IS NOT NULL
                AND "predBmi" IS NOT NULL AND "modelVersion" IS NOT NULL)
            OR
            ("kind" IN ('measurement', 'photo_estimate') AND "measuredOn" IS NOT NULL AND "heightCm" BETWEEN 40 AND 220
                AND ("weightKg" IS NULL OR ("kind" = 'measurement' AND "weightKg" BETWEEN 2 AND 150))
                AND "targetAgeYears" IS NULL AND "predHeightCm" IS NULL
                AND "predWeightKg" IS NULL AND "predBmi" IS NULL AND "modelVersion" IS NULL)
        );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Prediction_childId_kind_measuredOn_idx"
    ON "Prediction"("childId", "kind", "measuredOn" DESC);

NOTIFY pgrst, 'reload schema';
COMMIT;

-- ---------------------------------------------------------------------------
-- 6. Prediction rate limits
--
-- Not a Prisma model. These rows are counters, not family data: one row per
-- bucket, updated in place. `count` is a request count for per-person limits
-- and thousandths of a dollar for the shared LLM budget. The app calls
-- consume_rate_limit; it does not read the table.
--
-- The function is the only writer. It locks the bucket row so two estimates
-- at the same moment cannot both sneak under the cap. A denied call does not
-- increment the counter.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS api_rate_limits (
    bucket text PRIMARY KEY,
    window_start timestamptz NOT NULL,
    count integer NOT NULL
);

ALTER TABLE api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE api_rate_limits FROM anon, authenticated;
GRANT ALL ON TABLE api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION consume_rate_limit(
    p_bucket text,
    p_limit integer,
    p_window_seconds integer,
    p_cost integer DEFAULT 1
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    now_ts timestamptz := clock_timestamp();
    target_window timestamptz;
    prior integer;
    next_count integer;
    allowed boolean;
    current_window timestamptz;
BEGIN
    IF p_bucket IS NULL OR char_length(p_bucket) < 1 OR char_length(p_bucket) > 200 THEN
        RAISE EXCEPTION 'invalid bucket';
    END IF;
    IF p_limit < 1 OR p_limit > 1000000000
       OR p_window_seconds < 1 OR p_window_seconds > 3456000
       OR p_cost < 1 OR p_cost > 1000000000 THEN
        RAISE EXCEPTION 'invalid rate limit';
    END IF;

    target_window := to_timestamp(
        floor(extract(epoch FROM now_ts) / p_window_seconds) * p_window_seconds
    );

    INSERT INTO api_rate_limits (bucket, window_start, count)
    VALUES (p_bucket, target_window, 0)
    ON CONFLICT (bucket) DO NOTHING;

    SELECT "count", api_rate_limits.window_start
      INTO prior, current_window
    FROM api_rate_limits
    WHERE bucket = p_bucket
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'rate limit bucket disappeared';
    END IF;

    IF current_window IS DISTINCT FROM target_window THEN
        prior := 0;
    END IF;

    IF prior + p_cost > p_limit THEN
        allowed := false;
        next_count := prior;
        IF current_window IS DISTINCT FROM target_window THEN
            UPDATE api_rate_limits
               SET window_start = target_window, count = 0
             WHERE bucket = p_bucket;
        END IF;
    ELSE
        allowed := true;
        next_count := prior + p_cost;
        UPDATE api_rate_limits
           SET window_start = target_window, count = next_count
         WHERE bucket = p_bucket;
    END IF;

    RETURN jsonb_build_object(
        'allowed', allowed,
        'limit', p_limit,
        'remaining', GREATEST(p_limit - next_count, 0),
        'count', next_count,
        'reset_at', target_window + make_interval(secs => p_window_seconds)
    );
END;
$$;

REVOKE ALL ON FUNCTION consume_rate_limit(text, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION consume_rate_limit(text, integer, integer, integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION consume_rate_limit(text, integer, integer, integer) TO service_role;

NOTIFY pgrst, 'reload schema';
