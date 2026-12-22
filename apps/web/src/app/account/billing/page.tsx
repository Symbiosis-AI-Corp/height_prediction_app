import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getOrCreateDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium, isPremiumPaywallEnabled } from "@/lib/billing";

export const metadata: Metadata = {
  title: "Sandbox billing | Heightmaxxing AI",
  robots: { index: false, follow: false },
};

export default async function SandboxBillingPage() {
  if (!isPremiumPaywallEnabled()) redirect("/account#premium");
  if (!getSandboxBilling()) notFound();
  const user = await getOrCreateDbUser();
  if (!user) notFound();
  const premium = await hasSandboxPremium(user.id);

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <h1 className="text-2xl font-semibold">Sandbox billing</h1>
      <p>Use Stripe test payment details to verify Premium access.</p>
      <p>Sandbox Premium is {premium ? "active" : "inactive"}. After checkout, refresh here to check the subscription status.</p>
      {!premium && (
        <form action="/api/billing/checkout" method="post">
          <button className="rounded-md bg-primary-700 px-4 py-2 font-medium text-white" type="submit">
            Open Stripe test checkout
          </button>
        </form>
      )}
    </main>
  );
}
