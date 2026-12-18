import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMeasurementDate, LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { getOrCreateDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium } from "@/lib/billing";
import { getOwnedChild } from "@/lib/owned-child";
import { getSupabase } from "@/lib/supabase";

const COPY = {
  en: {
    back: "Back to History",
    title: "Growth rate analysis",
    locked: "Premium unlocks an analysis of height change between your earliest and latest logged measurements.",
    billing: "Open sandbox billing",
    unavailable: "Premium checkout is currently unavailable.",
    insufficient: "Log heights on at least two different dates to compare growth over time.",
    days: "Elapsed days",
    change: "Height change (cm)",
    rate: "Estimated growth (cm/year)",
    short: "These measurements are less than 90 days apart. The report needs a longer interval to show an annualized estimate.",
    context: "The measurements were taken at different times of day or settings. Compare future readings taken under similar conditions.",
    lower: "The latest recorded height is lower. Check both measurements before interpreting the change.",
    note: "This report summarizes logged heights. If you have concerns about your child’s growth, discuss the measurements with their clinician.",
    source: "Reference on measuring growth over time",
  },
  "zh-CN": {
    back: "返回历史记录",
    title: "生长速度分析",
    locked: "高级版可分析最早和最近两次身高记录之间的变化。",
    billing: "打开测试结账页面",
    unavailable: "高级版暂时无法购买。",
    insufficient: "请至少在两个不同日期记录身高，以比较一段时间内的生长情况。",
    days: "间隔天数",
    change: "身高变化（厘米）",
    rate: "估算生长速度（厘米／年）",
    short: "两次测量间隔不足 90 天。需要更长的间隔才能估算每年的生长速度。",
    context: "两次测量的时段或地点不同。建议在相似条件下测量后再比较。",
    lower: "最近一次记录的身高较低。请先核对两次测量，再解读变化。",
    note: "本报告汇总已记录的身高。如果担心孩子的生长，请带上测量记录咨询医生。",
    source: "长期生长测量参考资料",
  },
} as const;

async function GrowthRateReport({ userId, childId, locale }: {
  userId: string;
  childId: string;
  locale: keyof typeof COPY;
}) {
  const copy = COPY[locale];
  const db = getSupabase();
  const measurement = (ascending: boolean) => db.from("Prediction")
    .select("measuredOn,heightCm,timeOfDay,setting")
    .eq("userId", userId).eq("childId", childId).eq("kind", "measurement")
    .not("measuredOn", "is", null)
    .order("measuredOn", { ascending }).order("createdAt", { ascending: false })
    .order("id").limit(1).maybeSingle();
  const [first, last] = await Promise.all([measurement(true), measurement(false)]);
  if (first.error || last.error) throw new Error("Unable to load growth measurements");
  const start = first.data;
  const end = last.data;
  if (!start || !end || start.measuredOn === end.measuredOn) return <p>{copy.insufficient}</p>;

  const days = (Date.parse(end.measuredOn) - Date.parse(start.measuredOn)) / 86_400_000;
  const change = end.heightCm - start.heightCm;
  const rate = days >= 90 && change >= 0 ? change * 365.2425 / days : null;
  const differentContext =
    (start.timeOfDay && end.timeOfDay && start.timeOfDay !== end.timeOfDay) ||
    (start.setting && end.setting && start.setting !== end.setting);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          [formatMeasurementDate(start.measuredOn, locale), `${number.format(start.heightCm)} cm`],
          [formatMeasurementDate(end.measuredOn, locale), `${number.format(end.heightCm)} cm`],
          [copy.days, number.format(days)],
          [copy.change, number.format(change)],
          ...(rate === null ? [] : [[copy.rate, number.format(rate)]]),
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-text-secondary">{label}</dt>
            <dd className="text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {days < 90 && <p>{copy.short}</p>}
      {change < 0 && <p>{copy.lower}</p>}
      {differentContext && <p>{copy.context}</p>}
      <p className="text-sm text-text-secondary">{copy.note}</p>
      <a href="https://www.aafp.org/afp/2015/0701/p43" className="text-sm underline">{copy.source}</a>
    </>
  );
}

export default async function GrowthRatePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getOrCreateDbUser();
  if (!user) notFound();
  const { id } = await params;
  const child = await getOwnedChild(user.id, id);
  if (!child) notFound();

  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const copy = COPY[locale];
  const billingEnabled = Boolean(getSandboxBilling());
  const premium = billingEnabled && await hasSandboxPremium(user.id);
  return (
    <div className="w-full max-w-2xl space-y-4">
      <Link href="/history" className="text-sm font-medium underline">{copy.back}</Link>
      <section className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h1 className="text-2xl font-semibold">{copy.title}</h1>
        <p className="text-text-secondary">{child.displayName}</p>
        {premium ? (
          <GrowthRateReport userId={user.id} childId={child.id} locale={locale} />
        ) : (
          <>
            <p>{copy.locked}</p>
            {billingEnabled ? (
              <Link href="/account/billing" className="inline-block rounded-md bg-primary-700 px-4 py-2 font-medium text-white">
                {copy.billing}
              </Link>
            ) : <p className="text-sm text-text-secondary">{copy.unavailable}</p>}
          </>
        )}
      </section>
    </div>
  );
}
