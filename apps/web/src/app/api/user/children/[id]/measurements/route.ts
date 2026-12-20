import {
  ageAtMeasurement,
  isMeasurementDate,
  isMeasurementHeight,
  isMeasurementWeight,
  MEASUREMENT_SETTINGS,
  MEASUREMENT_TIMES,
} from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { getOwnedChild } from "@/lib/owned-child";
import { getSupabase } from "@/lib/supabase";

type Context = { params: Promise<{ id: string }> };
const columns = "id,childId,kind,heightCm,weightKg,measuredOn,timeOfDay,setting";

async function handle(request: Request, { params }: Context) {
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  const { id: childId } = await params;
  try {
    const child = await getOwnedChild(user.id, childId);
    if (!child) return Response.json({ error: "Child not found" }, { status: 404 });

    const table = getSupabase().from("Prediction");
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    if (request.method === "GET") {
      const kinds = params.get("includePhoto") === "1" ? ["measurement", "photo_estimate"] : ["measurement"];
      const query = table.select(columns).eq("userId", user.id).eq("childId", childId).in("kind", kinds);
      if (id) {
        const { data, error } = await query.eq("id", id).maybeSingle();
        if (error) throw error;
        return data ? Response.json(data) : Response.json({ error: "Measurement not found" }, { status: 404 });
      }
      const { data, error } = await query.order("measuredOn", { ascending: false })
        .order("createdAt", { ascending: false });
      if (error) throw error;
      return Response.json(data);
    }

    if (request.method === "DELETE") {
      if (!id) return Response.json({ error: "Measurement ID required" }, { status: 400 });
      const { error } = await table.delete()
        .eq("userId", user.id).eq("childId", childId).in("kind", ["measurement", "photo_estimate"]).eq("id", id);
      if (error) throw error;
      return new Response(null, { status: 204 });
    }

    const body = await request.json().catch(() => null);
    const { heightCm, weightKg, measuredOn, timeOfDay = null, setting = null } = body ?? {};
    const birth = child.dateOfBirth.slice(0, 10);
    // A calendar date can already be tomorrow in the user's time zone.
    const latestDate = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!isMeasurementHeight(heightCm) || !isMeasurementDate(measuredOn) ||
        measuredOn < birth || measuredOn > latestDate ||
        (weightKg !== undefined && weightKg !== null && !isMeasurementWeight(weightKg)) ||
        (timeOfDay !== null && !MEASUREMENT_TIMES.includes(timeOfDay)) ||
        (setting !== null && !MEASUREMENT_SETTINGS.includes(setting))) {
      return Response.json({ error: "Invalid measurement" }, { status: 400 });
    }

    const currentAgeYears = ageAtMeasurement(birth, measuredOn);
    const values = {
      sex: child.sex, currentAgeYears, heightCm, measuredOn, timeOfDay, setting,
      ...(weightKg === undefined ? {} : { weightKg }),
    };
    const editing = request.method === "PATCH";
    if (editing && !id) return Response.json({ error: "Measurement ID required" }, { status: 400 });
    const query = editing
      ? table.update(values).eq("userId", user.id).eq("childId", childId).eq("kind", "measurement").eq("id", id)
      : table.insert({ ...values, kind: "measurement", userId: user.id, childId });
    const { data, error } = await query.select(columns).maybeSingle();
    if (error) throw error;
    if (!data) return Response.json({ error: "Measurement not found" }, { status: 404 });
    return Response.json(data, { status: editing ? 200 : 201 });
  } catch (error) {
    console.error("Measurement request failed", error);
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    if (code === "42703" || code === "PGRST204") {
      return Response.json({ error: "Measurement storage is unavailable" }, { status: 503 });
    }
    return Response.json({ error: "Measurement request failed" }, { status: 500 });
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
