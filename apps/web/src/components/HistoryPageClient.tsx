"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ageAtMeasurement,
  fetchPredictionHistory,
  formatHeight,
  formatMeasurementDate,
  formatWeight,
  heightInDisplayUnit,
  heightUnitLabel,
  measurementDate,
  savedGrowthChartData,
  statureReferenceBand,
  type SavedPredictionSummary,
} from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";
import { displayError } from "@notch/core";
import { Card, GrowthChart } from "@/components/ui";
import { MeasurementHistory } from "@/components/MeasurementHistory";

export function HistoryPageClient({ measurementChildId, openMeasurement, paywallEnabled }: {
  measurementChildId?: string;
  openMeasurement?: boolean;
  paywallEnabled: boolean;
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const [predictions, setPredictions] = useState<SavedPredictionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPredictionHistory(true)
      .then(setPredictions)
      .catch((err) => setError(displayError(err, t.history.failedToLoad)))
      .finally(() => setLoading(false));
    // Runs once on mount; t is only used for a fallback message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/user/predictions/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    setPredictions((prev) => prev.filter((p) => p.id !== id));
  }

  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const dateLabel = (row: SavedPredictionSummary) => dateTime.format(new Date(row.createdAt));

  const actionClass = "text-xs font-medium text-primary-700 hover:text-primary-800";
  const deleteClass = "text-xs text-text-muted hover:text-danger-600 disabled:opacity-50";

  return <MeasurementHistory measurementChildId={measurementChildId} openMeasurement={openMeasurement} renderHistory={(measurementForm, selection) => {
    const measurements = selection === "guest" ? undefined : selection;
    const child = measurements?.child;
    const selectedPredictions = child
      ? predictions.filter(row => row.childId === child.id)
      : selection === "guest" ? predictions.filter(row => row.childId == null) : [];
    const measured = measurements?.records.filter(row => row.kind !== "photo_estimate").toReversed().map(row => ({
      ageYears: ageAtMeasurement(measurements.child.dateOfBirth, row.measuredOn),
      heightCm: row.heightCm,
    })) ?? [];
    const growth = child && selectedPredictions.length
      ? savedGrowthChartData(selectedPredictions, child.sex, { units, t, measurements: measured })
      : null;
    const convertHeight = (point: (typeof measured)[number]) => ({
      ...point, heightCm: heightInDisplayUnit(point.heightCm, units),
    });
    const observed = growth?.observed ?? measured.map(convertHeight);
    const measuredBand = !growth && child && measured.length
      ? statureReferenceBand(child.sex, Math.min(...measured.map(p => p.ageYears)), Math.max(...measured.map(p => p.ageYears)))
      : null;
    const referenceBand = growth?.referenceBand ?? (measuredBand
      ? { upper: measuredBand.upper.map(convertHeight), lower: measuredBand.lower.map(convertHeight) }
      : null);
    const entries = [
      ...selectedPredictions.map(prediction => ({
        key: `prediction-${prediction.id}`,
        day: measurementDate(new Date(prediction.createdAt)),
        timestamp: Date.parse(prediction.createdAt),
        title: [
          prediction.childName,
          prediction.sex === 1 ? t.common.male : t.common.female,
          t.common.years(prediction.currentAgeYears),
        ].filter(Boolean).join(" · "),
        heightCm: prediction.heightCm,
        photoEstimate: false,
        predicted: prediction.predHeightCm == null ? null
          : t.history.predictedHeight(formatHeight(prediction.predHeightCm, units, t)),
        llm: prediction.llmPredHeightCm == null ? null
          : t.history.llmValue(formatHeight(prediction.llmPredHeightCm, units, t)),
        date: dateLabel(prediction),
        dateTime: prediction.createdAt,
        details: [],
        action: (
          <button type="button" className={actionClass}
            onClick={() => router.push(`/results?saved=${prediction.id}`)}>
            {t.common.view}
          </button>
        ),
        deleteAction: (
          <button type="button" className={deleteClass} onClick={() => handleDelete(prediction.id)}>
            {t.common.delete}
          </button>
        ),
      })),
      ...(measurements?.records.map(row => ({
        key: `measurement-${row.id}`,
        day: row.measuredOn,
        timestamp: 0,
        title: `${measurements.child.displayName} · ${row.kind === "photo_estimate"
          ? (locale === "zh-CN" ? "照片估算" : "Photo estimate") : t.measurements.title}`,
        heightCm: row.heightCm,
        photoEstimate: row.kind === "photo_estimate",
        predicted: null,
        llm: null,
        date: formatMeasurementDate(row.measuredOn, locale),
        dateTime: row.measuredOn,
        details: [
          row.weightKg == null ? null : formatWeight(row.weightKg, units, t),
          row.timeOfDay && t.measurements.times[row.timeOfDay],
          row.setting && t.measurements.settings[row.setting],
        ].filter(Boolean),
        action: row.kind === "photo_estimate" ? null : (
          <>
            <Link className={actionClass}
              href={`/assessment?${new URLSearchParams({ child: measurements.child.id, measurement: row.id })}`}>
              {t.measurements.predict}
            </Link>
            {row.editAction}
          </>
        ),
        deleteAction: row.deleteAction,
      })) ?? []),
    ].sort((a, b) => b.day.localeCompare(a.day) || b.timestamp - a.timestamp);

    return (
      <div className="w-full max-w-lg space-y-6">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-text-primary">
            {t.history.title}
          </h1>
          <p className="text-sm text-text-secondary">{t.history.subtitle}</p>
          {child && (
            <a href={`/api/user/export?${new URLSearchParams({ child: child.id })}`}
              className="inline-block text-sm font-medium text-primary-700 hover:text-primary-800">
              {t.history.exportCsv}
            </a>
          )}
        </header>

        {measurementForm}
        {child && (
          <div className="flex flex-wrap gap-4">
            <Link href={`/history/growth-rate/${encodeURIComponent(child.id)}`}
              className="text-sm font-medium text-primary-700 underline underline-offset-2">
              {locale === "zh-CN" ? "生长速度与 BMI" : "Growth rate and BMI"}
            </Link>
            <Link href={`/history/photo-measurement/${encodeURIComponent(child.id)}`}
              className="text-sm font-medium text-primary-700 underline underline-offset-2">
              {locale === "zh-CN" ? `照片测量${paywallEnabled ? "（高级版）" : ""}`
                : `Measure from photo${paywallEnabled ? " · Premium" : ""}`}
            </Link>
          </div>
        )}
        {loading && <p className="text-sm text-text-secondary">{t.history.loading}</p>}
        {error && <p className="text-sm text-danger-700">{error}</p>}

        {child && observed.length > 0 && (
          <Card>
            <GrowthChart
              key={child.id}
              observed={observed}
              preserveObservedDates
              projectionStart={growth?.projectionStart}
              predicted={growth?.predicted}
              predictedRange={growth?.predictedRange}
              referenceBand={referenceBand}
              llmPredicted={growth?.llmPredicted}
              sex={child.sex}
              labels={{
                ...t.results.chart,
                heightAxis: t.results.chart.heightAxis(heightUnitLabel(units, t)),
                range: growth?.predictedRange
                  ? t.results.predictedRangeLabel(growth.predictedRange.confidence)
                  : undefined,
              }}
            />
          </Card>
        )}

        {selection && !loading && !error && entries.length === 0 && (
          <div className="rounded-lg border border-border bg-surface p-6 text-center">
            <p className="text-sm text-text-secondary">{t.history.empty}</p>
            <Link
              href={child ? `/assessment?${new URLSearchParams({ child: child.id })}` : "/assessment"}
              className="mt-3 inline-block text-sm font-medium text-primary-700 hover:text-primary-800"
            >
              {t.history.runPrediction}
            </Link>
          </div>
        )}

        {entries.length > 0 && (
          <ul className="space-y-3">
            {entries.map(entry => (
              <HistoryRecord key={entry.key} title={entry.title} action={entry.action} deleteAction={entry.deleteAction}>
                <p className="mt-1 text-lg font-semibold text-text-primary">
                  {entry.photoEstimate ? formatHeight(entry.heightCm, units, t)
                    : t.history.measuredHeight(formatHeight(entry.heightCm, units, t))}
                </p>
                {entry.predicted && <p className="text-sm text-text-secondary">{entry.predicted}</p>}
                {entry.llm && <p className="text-sm text-accent-700">{entry.llm}</p>}
                <p className="mt-1 text-xs text-text-muted">
                  <time dateTime={entry.dateTime}>{entry.date}</time>
                  {entry.details.map(detail => <span key={detail}> · {detail}</span>)}
                </p>
              </HistoryRecord>
            ))}
          </ul>
        )}
      </div>
    );
  }} />;
}

function HistoryRecord({ title, children, action, deleteAction }: {
  title: string;
  children: ReactNode;
  action: ReactNode;
  deleteAction: ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="min-w-0">
        <p className="break-words text-sm font-medium text-text-primary">{title}</p>
        {children}
      </div>
      <div className="flex max-w-[45%] shrink-0 flex-col items-end gap-2 text-right">
        {action}
        {deleteAction}
      </div>
    </li>
  );
}
