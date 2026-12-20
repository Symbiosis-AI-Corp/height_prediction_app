import { cookies } from "next/headers";
import { LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium } from "@/lib/billing";
import { explainWeightReport } from "@/lib/llm-predictor";
import { getOwnedChild } from "@/lib/owned-child";
import { enforceLlmLimit } from "@/lib/prediction-limits";
import { readWeightReport } from "@/lib/weight-report";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const billing = getSandboxBilling();
  if (!billing) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== billing.origin) return new Response(null, { status: 403 });
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const child = await getOwnedChild(user.id, id);
    if (!child) return new Response(null, { status: 404 });
    if (!await hasSandboxPremium(user.id)) return new Response(null, { status: 403 });
    const report = await readWeightReport(child, true);
    if (!report?.trend) return new Response(null, { status: 422 });
    if (!process.env.OPENAI_API_KEY) return new Response(null, { status: 503 });
    const limited = await enforceLlmLimit(request);
    if (limited) return limited;

    const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
    const { bmi, band, trend } = report;
    const explanation = await explainWeightReport({
      bmi: Number(bmi.toFixed(1)),
      band,
      days: trend.days,
      changeKg: Number(trend.changeKg.toFixed(1)),
    }, locale);
    return Response.json({ explanation }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
