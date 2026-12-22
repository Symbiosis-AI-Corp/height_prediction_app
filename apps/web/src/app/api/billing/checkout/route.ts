import { requireDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium, isPremiumPaywallEnabled } from "@/lib/billing";

export async function POST(request: Request) {
  if (!isPremiumPaywallEnabled()) return Response.json({ error: "Subscriptions are paused" }, { status: 404 });
  const billing = getSandboxBilling();
  if (!billing) return Response.json({ error: "Sandbox billing is disabled" }, { status: 404 });
  if (request.headers.get("origin") !== billing.origin) {
    return Response.json({ error: "Invalid checkout origin" }, { status: 403 });
  }

  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const returnUrl = `${billing.origin}/account#premium`;
    if (await hasSandboxPremium(user.id)) return Response.redirect(returnUrl, 303);

    // Reuse the same session when a user double-clicks or retries shortly after.
    const checkoutWindow = Math.floor(Date.now() / (30 * 60 * 1000));
    const session = await billing.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: billing.priceId, quantity: 1 }],
      subscription_data: { metadata: { app_user_id: user.id } },
      success_url: `${billing.origin}/account?checkout=complete#premium`,
      cancel_url: returnUrl,
    }, { idempotencyKey: `heightmaxxing:account:${user.id}:${billing.priceId}:${checkoutWindow}` });

    if (session.livemode || !session.url) throw new Error("Missing sandbox Checkout URL");
    return Response.redirect(session.url, 303);
  } catch (error) {
    console.error("Sandbox checkout failed:", error instanceof Error ? error.message : "database error");
    return Response.json({ error: "Unable to start sandbox checkout" }, { status: 502 });
  }
}
