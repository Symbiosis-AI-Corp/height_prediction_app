import { AccountPageClient } from "@/components/AccountPageClient";
import { getOrCreateDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium, isPremiumPaywallEnabled } from "@/lib/billing";

export default async function AccountPage({ searchParams }: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const paywallEnabled = isPremiumPaywallEnabled();
  let premiumStatus: "free" | "active" | "inactive" | "disabled" | "unavailable" = paywallEnabled ? "disabled" : "free";
  if (paywallEnabled && getSandboxBilling()) {
    premiumStatus = "unavailable";
    try {
      const user = await getOrCreateDbUser();
      if (user) premiumStatus = await hasSandboxPremium(user.id) ? "active" : "inactive";
    } catch {
      console.error("Unable to load sandbox Premium status");
    }
  }
  const { checkout } = await searchParams;
  return <AccountPageClient premiumStatus={premiumStatus} checkoutReturned={checkout === "complete"} />;
}
