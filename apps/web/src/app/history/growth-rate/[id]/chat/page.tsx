import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { GrowthChat } from "@/components/GrowthChat";
import { getOrCreateDbUser } from "@/lib/auth";
import { canUsePremiumFeatures, getSandboxBilling } from "@/lib/billing";
import { getOwnedChild } from "@/lib/owned-child";

export default async function GrowthChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getOrCreateDbUser();
  if (!user) notFound();
  const { id } = await params;
  const child = await getOwnedChild(user.id, id);
  if (!child) notFound();
  const chinese = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value) === "zh-CN";
  const billing = getSandboxBilling();
  const premium = await canUsePremiumFeatures(user.id);

  return (
    <div className="w-full max-w-2xl space-y-4">
      <Link href={`/history/growth-rate/${encodeURIComponent(child.id)}`} className="text-sm underline">
        {chinese ? "返回生长报告" : "Back to growth report"}
      </Link>
      <h1 className="text-2xl font-semibold">{chinese ? "生长问答" : "Growth Chat"}</h1>
      <p className="text-text-secondary">{child.displayName}</p>
      {premium ? <GrowthChat key={child.id} childId={child.id} /> : (
        <div className="space-y-3 rounded-lg border border-border bg-surface p-5">
          <p>{chinese ? "生长问答是高级版功能。" : "Growth Chat is a Premium feature."}</p>
          {billing && <Link href="/account#premium" className="text-primary-700 underline">
            {chinese ? "查看高级版订阅" : "View Premium subscription"}
          </Link>}
        </div>
      )}
    </div>
  );
}
