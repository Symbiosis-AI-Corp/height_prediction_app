import { auth } from "@clerk/nextjs/server";
import { getDictionary, LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { cookies } from "next/headers";

import { DisplayAd } from "@/components/DisplayAd";
import { adsensePublisher, adsenseSlot } from "@/lib/adsense";

export async function GuestAssessmentEntry({
  path,
  searchParams,
  children,
}: {
  path: "/" | "/birth";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  children: React.ReactNode;
}) {
  if (!adsensePublisher || !adsenseSlot || Object.keys(await searchParams).length) {
    return children;
  }

  const { userId } = await auth();
  if (userId) return children;

  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const dictionary = getDictionary(locale);
  const assessment = path === "/birth" ? dictionary.birth : dictionary.form;

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
      <h1 className="mb-5 text-3xl font-bold text-text-primary">
        {assessment.title}
      </h1>
      <p className="mb-5 text-text-secondary">{assessment.subtitle}</p>
      {/* A document navigation unloads AdSense before the form opens. */}
      <a className="inline-block font-semibold text-primary-700 underline" href={`${path}?start=1`}>
        {locale === "zh-CN" ? "开始评估" : "Start assessment"}
      </a>
      <div className="mt-12">
        <DisplayAd publisher={adsensePublisher} slot={adsenseSlot} />
      </div>
    </section>
  );
}
