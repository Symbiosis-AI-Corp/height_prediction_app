import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { PhotoHeightMeasurement } from "@/components/PhotoHeightMeasurement";
import { getOrCreateDbUser } from "@/lib/auth";
import { canUsePremiumFeatures, getSandboxBilling } from "@/lib/billing";
import { getOwnedChild } from "@/lib/owned-child";

export default async function PhotoMeasurementPage({ params }: { params: Promise<{ id: string }> }) {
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
      <Link href={`/history?child=${encodeURIComponent(child.id)}`} className="text-sm underline">
        {chinese ? "返回历史记录" : "Back to History"}
      </Link>
      <h1 className="text-2xl font-semibold">{chinese ? "用照片估算身高" : "Measure height from a photo"}</h1>
      <p className="text-text-secondary">{child.displayName}</p>
      {premium ? <PhotoHeightMeasurement childId={child.id} birth={child.dateOfBirth.slice(0, 10)} /> : (
        <div className="space-y-3 rounded-lg border border-border bg-surface p-5">
          <p>{chinese ? "照片测量是高级版功能。" : "Photo measurement is a Premium feature."}</p>
          {billing && <Link href="/account#premium" className="text-primary-700 underline">
            {chinese ? "查看高级版订阅" : "View Premium subscription"}
          </Link>}
        </div>
      )}
    </div>
  );
}
