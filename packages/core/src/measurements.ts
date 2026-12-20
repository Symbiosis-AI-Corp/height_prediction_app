import { apiFetch } from "./http";
import { CHILD_LIMITS } from "./model-domain";
import { GenericRequestError } from "./request-error";

export const MEASUREMENT_TIMES = ["morning", "afternoon", "evening"] as const;
export const MEASUREMENT_SETTINGS = ["home", "clinic", "other"] as const;

export type MeasurementInput = {
  heightCm: number;
  weightKg?: number | null;
  measuredOn: string;
  timeOfDay: typeof MEASUREMENT_TIMES[number] | null;
  setting: typeof MEASUREMENT_SETTINGS[number] | null;
};

export type ChildMeasurement = MeasurementInput & { id: string; childId: string; kind?: "measurement" | "photo_estimate" };

export function measurementDate(date = new Date()): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, "0")).join("-");
}

export function isMeasurementDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isMeasurementHeight(value: unknown): value is number {
  return typeof value === "number" && value >= CHILD_LIMITS.heightCm.min && value <= CHILD_LIMITS.heightCm.max;
}

export function isMeasurementWeight(value: unknown): value is number {
  return typeof value === "number" && value >= CHILD_LIMITS.weightKg.min && value <= CHILD_LIMITS.weightKg.max;
}

export function formatMeasurementDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`));
}

/** Unlike prediction input ages, logged measurements retain day-level precision. */
export function ageAtMeasurement(dateOfBirth: string, measuredOn: string): number {
  return (Date.parse(measuredOn) - Date.parse(dateOfBirth.slice(0, 10))) / (365.2425 * 86_400_000);
}

export async function fetchMeasurements(childId: string, includePhoto = false): Promise<ChildMeasurement[]> {
  const query = includePhoto ? "?includePhoto=1" : "";
  const res = await apiFetch(`/api/user/children/${encodeURIComponent(childId)}/measurements${query}`);
  if (!res.ok) throw new GenericRequestError("GET /measurements failed", res.status);
  return res.json();
}

export async function fetchMeasurement(childId: string, id: string): Promise<ChildMeasurement> {
  const params = new URLSearchParams({ id });
  const res = await apiFetch(`/api/user/children/${encodeURIComponent(childId)}/measurements?${params}`);
  if (!res.ok) throw new GenericRequestError("GET /measurements/:id failed", res.status);
  return res.json();
}

export async function saveMeasurement(childId: string, input: MeasurementInput, id?: string): Promise<ChildMeasurement> {
  const query = id ? `?${new URLSearchParams({ id })}` : "";
  const res = await apiFetch(`/api/user/children/${encodeURIComponent(childId)}/measurements${query}`, {
    method: id ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new GenericRequestError("Saving measurement failed", res.status);
  return res.json();
}

export async function deleteMeasurement(childId: string, id: string): Promise<void> {
  const params = new URLSearchParams({ id });
  const res = await apiFetch(`/api/user/children/${encodeURIComponent(childId)}/measurements?${params}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new GenericRequestError("DELETE /measurements failed", res.status);
}
