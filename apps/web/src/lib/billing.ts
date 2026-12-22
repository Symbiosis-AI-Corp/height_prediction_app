import Stripe from "stripe";
import { getSupabase } from "@/lib/supabase";

export function isPremiumPaywallEnabled(): boolean {
  return process.env.PREMIUM_PAYWALL_ENABLED === "true";
}

export async function canUsePremiumFeatures(userId: string): Promise<boolean> {
  return !isPremiumPaywallEnabled() || await hasSandboxPremium(userId);
}

export function isSameOriginFeatureRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin";
  return request.headers.get("origin") === new URL(request.url).origin;
}

export function getSandboxBilling() {
  const key = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env.STRIPE_PRICE_ID;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const configuredUrl = process.env.STRIPE_APP_URL;
  if (!key?.startsWith("sk_test_") || !priceId?.startsWith("price_") ||
      !webhookSecret?.startsWith("whsec_") || !configuredUrl) return null;

  const url = URL.parse(configuredUrl);
  if (!url || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "localhost"))) return null;

  return { stripe: new Stripe(key), priceId, webhookSecret, origin: url.origin };
}

// Sandbox purchases are intentionally isolated from future live entitlements.
export async function hasSandboxPremium(userId: string): Promise<boolean> {
  const { data, error } = await getSupabase().from("stripe_sandbox_subscriptions")
    .select("subscription_id")
    .eq("user_id", userId)
    .in("status", ["active", "trialing"])
    .gt("access_until", new Date().toISOString())
    .limit(1);
  if (error) throw error;
  return data.length > 0;
}
