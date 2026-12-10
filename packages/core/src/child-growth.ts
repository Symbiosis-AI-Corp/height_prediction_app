import { formatAgeYears } from "./age";
import type { PredictionInterval } from "./api";
import { heightAlongPath, type ChartPoint } from "./design/chart";
import { growthProjection } from "./design/growth-curve";
import type { Dictionary } from "./i18n/dictionaries";
import { ADULT_PREDICTION_AGE } from "./model-domain";
import { formatHeight, heightInDisplayUnit, type UnitSystem } from "./units";
import type { SavedPredictionSummary } from "./saved-predictions";
import { statureReferenceBand } from "./stature-reference";

/**
 * Everything the per-child growth chart draws, built from the account's saved
 * predictions. Each saved prediction records the height measured at the time,
 * so a child's predictions double as their height history.
 *
 * Shared by the web and the app so both plot the same points. Heights come out
 * already converted by `toDisplay`, like every other chart in the apps.
 */
export type ChildGrowthChartData = {
  /** One point per measurement, oldest age first. */
  observed: ChartPoint[];
  /** The projection endpoint shown on the chart, capped at age 20. */
  predicted: ChartPoint;
  projectionStart: ChartPoint;
  predictionChange: string | null;
  /** Its LLM estimate, when that prediction had one. */
  llmPredicted: ChartPoint | null;
  referenceBand: { upper: ChartPoint[]; lower: ChartPoint[] } | null;
  predictedRange: PredictionInterval | null;
  /** How many measurements the chart is built from. */
  measurementCount: number;
};

/** Null when the child has no saved predictions, so there is nothing to draw. */
export function childGrowthChartData(
  rows: SavedPredictionSummary[],
  child: { id: string; sex: number },
  options: { units: UnitSystem; locale: string; t: Dictionary },
): ChildGrowthChartData | null {
  const own = rows.filter((row) => row.childId === child.id);
  if (own.length === 0) return null;
  return savedGrowthChartData(own, child.sex, options);
}

/** A prediction without a linked child has no reliable link to other visits. */
export function groupGrowthHistory(rows: SavedPredictionSummary[]): Map<string, SavedPredictionSummary[]> {
  const groups = new Map<string, SavedPredictionSummary[]>();
  for (const row of rows) {
    const key = row.childId == null ? `prediction:${row.id}` : `child:${row.childId}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  for (const group of groups.values()) group.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return groups;
}

/** Chart one child's measurements with the latest or a selected saved projection. */
export function savedGrowthChartData(
  rows: SavedPredictionSummary[],
  sex: number,
  { units, t, measurements = [] }: { units: UnitSystem; t: Dictionary; measurements?: ChartPoint[] },
  predictionId?: string,
): ChildGrowthChartData {
  const latest = rows.find((row) => row.id === predictionId)
    ?? rows.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
  const previous = rows.reduce<SavedPredictionSummary | null>((match, row) => {
    if (
      row.targetAgeYears !== latest.targetAgeYears ||
      row.currentAgeYears >= latest.currentAgeYears ||
      row.createdAt >= latest.createdAt
    ) {
      return match;
    }
    return !match || row.createdAt > match.createdAt ? row : match;
  }, null);
  const latestHeight = formatHeight(latest.predHeightCm, units, t);
  const previousHeight = previous ? formatHeight(previous.predHeightCm, units, t) : null;
  const toDisplay = (cm: number) => heightInDisplayUnit(cm, units);

  const observedCm = [...rows]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((row) => ({ ageYears: row.currentAgeYears, heightCm: row.heightCm }))
    .concat(measurements)
    .sort((a, b) => a.ageYears - b.ageYears);
  const projectionStart = { ageYears: latest.currentAgeYears, heightCm: latest.heightCm };
  const chartEndpoint = (heightCm: number): ChartPoint => {
    const target = { ageYears: latest.targetAgeYears, heightCm };
    if (target.ageYears <= ADULT_PREDICTION_AGE) return target;

    const curve = growthProjection(projectionStart, target, sex);
    const heightAtLimit = heightAlongPath(curve, ADULT_PREDICTION_AGE);
    return { ageYears: ADULT_PREDICTION_AGE, heightCm: heightAtLimit ?? projectionStart.heightCm };
  };
  const predicted = chartEndpoint(latest.predHeightCm);
  const interval = predicted.ageYears === latest.targetAgeYears ? latest.heightInterval : null;

  const bandCm = statureReferenceBand(
    sex,
    observedCm[0].ageYears,
    Math.max(predicted.ageYears, observedCm[observedCm.length - 1].ageYears),
  );
  const convert = (p: ChartPoint) => ({ ...p, heightCm: toDisplay(p.heightCm) });

  return {
    observed: observedCm.map(convert),
    projectionStart: convert(projectionStart),
    predictionChange:
      previousHeight && previousHeight !== latestHeight
        ? t.children.predictionChange(
            formatAgeYears(latest.targetAgeYears),
            previousHeight,
            latestHeight,
          )
        : null,
    predicted: convert(predicted),
    predictedRange: interval
      ? { low: toDisplay(interval.low), high: toDisplay(interval.high), confidence: interval.confidence }
      : null,
    llmPredicted:
      latest.llmPredHeightCm != null
        ? convert(chartEndpoint(latest.llmPredHeightCm))
        : null,
    referenceBand: bandCm
      ? { upper: bandCm.upper.map(convert), lower: bandCm.lower.map(convert) }
      : null,
    measurementCount: new Set(observedCm.map((p) => p.ageYears)).size,
  };
}
