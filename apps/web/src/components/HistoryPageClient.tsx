"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  fetchPredictionHistory,
  formatHeight,
  groupGrowthHistory,
  heightUnitLabel,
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
  const [historyList, setHistoryList] = useState<HTMLUListElement | null>(null);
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
  const dateLabel = (row: SavedPredictionSummary) => new Date(row.createdAt).toLocaleString(locale);

  return (
    <div className="w-full max-w-lg space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t.history.title}
        </h1>
        <p className="text-sm text-text-secondary">{t.history.subtitle}</p>
      </header>

      <MeasurementHistory historyList={historyList} />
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

      {!loading && !error && predictions.length === 0 && (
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

      <ul ref={setHistoryList} className="space-y-3 empty:hidden">
        {predictions.map((prediction) => (
          <li
            key={prediction.id}
            className="rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-text-primary">
                  {prediction.childName ? (
                    <span>{prediction.childName} · </span>
                  ) : null}
                  {prediction.sex === 1 ? t.common.male : t.common.female} ·{" "}
                  {t.history.ageTransition(
                    prediction.currentAgeYears,
                    prediction.targetAgeYears,
                  )}
                </p>
                <p className="mt-1 text-lg font-semibold text-text-primary">
                  {formatHeight(prediction.predHeightCm, units, t)}
                  {prediction.llmPredHeightCm != null && (
                    <span className="ml-2 text-sm font-normal text-accent-700">
                      {t.history.llmValue(
                        formatHeight(prediction.llmPredHeightCm, units, t),
                      )}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  {new Date(prediction.createdAt).toLocaleString(locale)}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/results?saved=${prediction.id}`)}
                  className="text-xs font-medium text-primary-700 hover:text-primary-800"
                >
                  {t.common.view}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(prediction.id)}
                  className="text-xs text-text-muted hover:text-danger-600"
                >
                  {t.common.delete}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
