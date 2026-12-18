-- Apply in the Supabase project used for sandbox checkout.
CREATE TABLE IF NOT EXISTS stripe_sandbox_subscriptions (
  subscription_id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  status text NOT NULL,
  access_until timestamptz NOT NULL,
  revision uuid NOT NULL
);

CREATE INDEX IF NOT EXISTS stripe_sandbox_subscriptions_user_id_idx
  ON stripe_sandbox_subscriptions (user_id);

ALTER TABLE stripe_sandbox_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE stripe_sandbox_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE stripe_sandbox_subscriptions TO service_role;
