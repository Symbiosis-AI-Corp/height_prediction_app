import { isMeasurementHeight } from "./measurements";

export type PhotoPoint = { x: number; y: number };

export function estimatePhotoHeight(input: unknown): number | null {
  if (!input || typeof input !== "object") return null;
  const { referenceCm, aspect, points } = input as Record<string, unknown>;
  if (typeof referenceCm !== "number" || !Number.isFinite(referenceCm) ||
      referenceCm < 30 || referenceCm > 220 ||
      typeof aspect !== "number" || !Number.isFinite(aspect) || aspect < 0.25 || aspect > 4 ||
      !Array.isArray(points) || points.length !== 4 || !points.every(isPoint)) return null;

  const [head, feet, referenceTop, referenceBottom] = points;
  const childSpan = feet.y - head.y;
  const referenceSpan = referenceBottom.y - referenceTop.y;
  if (childSpan < 0.15 || referenceSpan < 0.15 ||
      Math.abs(feet.y - referenceBottom.y) > 0.06 ||
      Math.abs(feet.x - head.x) * aspect > childSpan * 0.16 ||
      Math.abs(referenceBottom.x - referenceTop.x) * aspect > referenceSpan * 0.12) return null;

  const height = Math.round(referenceCm * childSpan / referenceSpan * 10) / 10;
  return isMeasurementHeight(height) ? height : null;
}

function isPoint(value: unknown): value is PhotoPoint {
  if (!value || typeof value !== "object") return false;
  const { x, y } = value as Record<string, unknown>;
  return [x, y].every(coordinate => typeof coordinate === "number" && coordinate > 0.005 && coordinate < 0.995);
}
