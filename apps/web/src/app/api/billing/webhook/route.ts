import { randomUUID } from "node:crypto";
import { getSandboxBilling } from "@/lib/billing";
import { getSupabase } from "@/lib/supabase";
import type Stripe from "stripe";

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

export async function POST(request: Request) {
  const billing = getSandboxBilling();
  if (!billing) return new Response(null, { status: 404 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response(null, { status: 400 });

  let event: Stripe.Event;
  try {
    event = billing.stripe.webhooks.constructEvent(
      await request.text(), signature, billing.webhookSecret,
    );
  } catch {
    return new Response(null, { status: 400 });
  }
  if (event.livemode || !subscriptionEvents.has(event.type)) return new Response(null, { status: 204 });

  try {
    const { id } = event.data.object as Stripe.Subscription;
    const db = getSupabase();
    const table = db.from("stripe_sandbox_subscriptions");
    const { data: previous, error: readError } = await table
      .select("revision").eq("subscription_id", id).maybeSingle();
    if (readError) throw readError;

    // Stripe can deliver events out of order. Read current state and use a
    // revision check so concurrent handlers cannot overwrite a newer snapshot.
    const subscription = await billing.stripe.subscriptions.retrieve(id);
    const userId = subscription.metadata.app_user_id;
    if (!userId) return new Response(null, { status: 204 });
    const item = subscription.items.data.find(({ price }) => price.id === billing.priceId);
    if (!item && !previous) return new Response(null, { status: 204 });

    const { data: user, error: userError } = await db.from("User")
      .select("id").eq("id", userId).maybeSingle();
    if (userError) throw userError;
    if (!user) return new Response(null, { status: 204 });

    const snapshot = {
      subscription_id: id,
      user_id: userId,
      status: item ? subscription.status : "inactive",
      access_until: new Date((item?.current_period_end ?? 0) * 1000).toISOString(),
      revision: randomUUID(),
    };
    const { data, error } = previous
      ? await table.update(snapshot).eq("subscription_id", id).eq("revision", previous.revision)
        .select("revision").maybeSingle()
      : await table.insert(snapshot).select("revision").single();
    if (error || !data) return new Response(null, { status: 503 });
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Sandbox subscription sync failed:", error instanceof Error ? error.message : "database error");
    return new Response(null, { status: 503 });
  }
}
