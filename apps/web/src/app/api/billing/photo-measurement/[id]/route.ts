import { ageAtMeasurement, estimatePhotoHeight, isMeasurementDate, isMeasurementHeight } from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { canUsePremiumFeatures, isSameOriginFeatureRequest } from "@/lib/billing";
import { getOwnedChild } from "@/lib/owned-child";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Native uses a Clerk bearer token and has no browser session cookie.
  const nativeBearer = !request.headers.has("cookie") && !request.headers.has("origin") &&
    !request.headers.has("sec-fetch-site") && /^Bearer \S+$/i.test(request.headers.get("authorization") ?? "");
  if (!nativeBearer && !isSameOriginFeatureRequest(request)) return new Response(null, { status: 403 });
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const child = await getOwnedChild(user.id, id);
    if (!child) return new Response(null, { status: 404 });
    if (!await canUsePremiumFeatures(user.id)) return new Response(null, { status: 403 });

    const body = await request.json().catch(() => null);
    const estimatedHeightCm = estimatePhotoHeight(body?.geometry);
    if (estimatedHeightCm === null) return new Response(null, { status: 422 });
    if (body.action === "preview") return Response.json({ estimatedHeightCm });
    if (body.action !== "save") return new Response(null, { status: 400 });

    const { heightCm, measuredOn, recordId } = body;
    const birth = child.dateOfBirth.slice(0, 10);
    const latestDate = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!isMeasurementHeight(heightCm) || !isMeasurementDate(measuredOn) ||
        measuredOn < birth || measuredOn > latestDate ||
        typeof recordId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(recordId)) {
      return new Response(null, { status: 400 });
    }

    const table = getSupabase().from("Prediction");
    const { data, error } = await table.upsert({
      id: recordId, kind: "photo_estimate", userId: user.id, childId: child.id, sex: child.sex,
      heightCm, measuredOn, currentAgeYears: ageAtMeasurement(birth, measuredOn),
    }, { onConflict: "id", ignoreDuplicates: true }).select("id").maybeSingle();
    if (error) throw error;
    if (data) return new Response(null, { status: 201 });
    const existing = await table.select("id").eq("id", recordId).eq("userId", user.id)
      .eq("childId", child.id).eq("kind", "photo_estimate").eq("heightCm", heightCm)
      .eq("measuredOn", measuredOn).maybeSingle();
    if (existing.error) throw existing.error;
    return new Response(null, { status: existing.data ? 204 : 409 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
