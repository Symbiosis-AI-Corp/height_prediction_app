"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  fetchPredictionHistory,
  formatHeight,
  formatMeasurementDate,
  groupGrowthHistory,
  heightUnitLabel,
  measurementDate,
  savedGrowthChartData,
  type SavedPredictionSummary,
} from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";
import { displayError } from "@notch/core";
import { Card, Field, GrowthChart, Select } from "@/components/ui";
import { MeasurementHistory } from "@/components/MeasurementHistory";

export function HistoryPageClient() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const [predictions, setPredictions] = useState<SavedPredictionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartGroup, setChartGroup] = useState("");
  const [chartPrediction, setChartPrediction] = useState("");

  useEffect(() => {
    fetchPredictionHistory()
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

  const groups = groupGrowthHistory(predictions);
  const groupKey = groups.has(chartGroup) ? chartGroup : groups.keys().next().value;
  const group = groupKey ? groups.get(groupKey) : undefined;
  const forecast = group?.find((row) => row.id === chartPrediction) ?? group?.[0];
  const growth = group && forecast
    ? savedGrowthChartData(group, forecast.sex, { units, t }, forecast.id)
    : null;
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const dateLabel = (row: SavedPredictionSummary) => dateTime.format(new Date(row.createdAt));

  const actionClass = "text-xs font-medium text-primary-700 hover:text-primary-800";
  const deleteClass = "text-xs text-text-muted hover:text-danger-600 disabled:opacity-50";

  return <MeasurementHistory renderHistory={(measurementForm, measurements) => {
    const entries = [
      ...predictions.map(prediction => ({
        key: `prediction-${prediction.id}`,
        day: measurementDate(new Date(prediction.createdAt)),
        timestamp: Date.parse(prediction.createdAt),
        title: [
          prediction.childName,
          prediction.sex === 1 ? t.common.male : t.common.female,
          t.history.ageTransition(prediction.currentAgeYears, prediction.targetAgeYears),
        ].filter(Boolean).join(" · "),
        heightCm: prediction.heightCm,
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
        title: `${measurements.child.displayName} · ${t.measurements.title}`,
        heightCm: row.heightCm,
        predicted: null,
        llm: null,
        date: formatMeasurementDate(row.measuredOn, locale),
        dateTime: row.measuredOn,
        details: [
          row.timeOfDay && t.measurements.times[row.timeOfDay],
          row.setting && t.measurements.settings[row.setting],
        ].filter(Boolean),
        action: (
          <Link className={actionClass}
            href={`/assessment?${new URLSearchParams({ child: measurements.child.id, measurement: row.id })}`}>
            {t.measurements.predict}
          </Link>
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
          <a href="/api/user/export" className="inline-block text-sm font-medium text-primary-700 hover:text-primary-800">
            {t.history.exportCsv}
          </a>
        </header>

        {measurementForm}
        {loading && <p className="text-sm text-text-secondary">{t.history.loading}</p>}
        {error && <p className="text-sm text-danger-700">{error}</p>}

        {growth && group && forecast && (
          <Card>
            <div className="space-y-4">
              <Field label={t.history.chartSubject}>
                {({ id }) => (
                  <Select id={id} value={groupKey} onChange={(event) => {
                    setChartGroup(event.target.value);
                    setChartPrediction("");
                  }}>
                    {[...groups].map(([key, rows]) => (
                      <option key={key} value={key}>
                        {rows[0].childName ?? t.history.chartUnlinked(dateLabel(rows[0]))}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {group.length > 1 && (
                <Field label={t.history.chartPredictionDate}>
                  {({ id }) => (
                    <Select id={id} value={forecast.id} onChange={(event) => setChartPrediction(event.target.value)}>
                      {group.map((row) => <option key={row.id} value={row.id}>{dateLabel(row)}</option>)}
                    </Select>
                  )}
                </Field>
              )}
              <GrowthChart
                key={forecast.id}
                observed={growth.observed}
                projectionStart={growth.projectionStart}
                predicted={growth.predicted}
                llmPredicted={growth.llmPredicted}
                referenceBand={growth.referenceBand}
                sex={forecast.sex}
                labels={{
                  ...t.results.chart,
                  heightAxis: t.results.chart.heightAxis(heightUnitLabel(units, t)),
                }}
              />
              {growth.predictionChange && <p className="text-sm text-text-secondary">{growth.predictionChange}</p>}
            </div>
          </Card>
        )}

        {!loading && !error && entries.length === 0 && (
          <div className="rounded-lg border border-border bg-surface p-6 text-center">
            <p className="text-sm text-text-secondary">{t.history.empty}</p>
            <Link
              href="/assessment"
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
                  {t.history.measuredHeight(formatHeight(entry.heightCm, units, t))}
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
