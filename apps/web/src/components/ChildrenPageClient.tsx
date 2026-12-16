"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  ageBreakdownFromDateOfBirth,
  childGrowthChartData,
  formatDateOfBirth,
  formatHeight,
  heightUnitLabel,
} from "@notch/core";
import {
  deleteChild,
  fetchChildren,
  fetchPredictionHistory,
  type ChildProfile,
  type SavedPredictionSummary,
} from "@notch/core";
import { GrowthChart } from "@/components/ui";
import { formatEthnicities } from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";
import { displayError } from "@notch/core";

export function ChildrenPageClient() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const [children, setChildren] = useState<ChildProfile[]>([]);
  // Saved predictions double as each child's height history for the charts.
  const [history, setHistory] = useState<SavedPredictionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchChildren()
      .then(setChildren)
      .catch((err) => setError(displayError(err, t.children.failedToLoad)))
      .finally(() => setLoading(false));
    // Best-effort: without it the cards just show no chart.
    fetchPredictionHistory().then(setHistory).catch(() => {});
    // Runs once on mount; t is only used for a fallback message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDelete(id: string) {
    if (!confirm(t.children.confirmDelete)) {
      return;
    }
    try {
      await deleteChild(id);
      setChildren((prev) => prev.filter((child) => child.id !== id));
    } catch (err) {
      setError(displayError(err, t.children.failedToDelete));
    }
  }

  if (loading) {
    return <p className="text-sm text-text-secondary">{t.common.loading}</p>;
  }

  if (error) {
    return <p className="text-sm text-danger-700">{error}</p>;
  }

  return (
    <div className="w-full max-w-lg space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t.children.title}
        </h1>
        <p className="text-sm text-text-secondary">{t.children.subtitle}</p>
      </header>

      <Link
        href="/children/new"
        className="inline-flex rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
      >
        {t.children.addChild}
      </Link>

      {children.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-6 text-center">
          <p className="text-sm text-text-secondary">{t.children.empty}</p>
          <p className="mt-2 text-xs text-text-muted">{t.children.emptyHelp}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {children.map((child) => {
            const age = ageBreakdownFromDateOfBirth(child.dateOfBirth);
            const growth = childGrowthChartData(history, child, { units, locale, t });
            return (
              <li
                key={child.id}
                className="rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {child.displayName}
                    </p>
                    <p className="mt-1 text-sm text-text-secondary">
                      {child.sex === 1 ? t.common.male : t.common.female} ·{" "}
                      {t.children.bornAndAge(
                        formatDateOfBirth(child.dateOfBirth, locale),
                        t.common.ageYearsMonths(age.years, age.months),
                      )}
                    </p>
                    {(child.motherHeightCm || child.fatherHeightCm) && (
                      <p className="mt-1 text-xs text-text-muted">
                        {t.children.parentsLabel}{" "}
                        {child.motherHeightCm
                          ? t.children.motherHeight(formatHeight(child.motherHeightCm, units, t))
                          : ""}
                        {child.motherHeightCm && child.fatherHeightCm
                          ? t.common.listSeparator
                          : ""}
                        {child.fatherHeightCm
                          ? t.children.fatherHeight(formatHeight(child.fatherHeightCm, units, t))
                          : ""}
                      </p>
                    )}
                    {child.ethnicities.length > 0 && (
                      <p className="mt-1 text-xs text-text-muted">
                        {t.children.ethnicityLabel(
                          formatEthnicities(
                            child.ethnicities,
                            t.ethnicity,
                            t.common.listSeparator,
                          ),
                        )}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <button
                      type="button"
                      onClick={() => router.push(`/assessment?child=${child.id}`)}
                      className="text-xs font-medium text-primary-700 hover:text-primary-800"
                    >
                      {t.children.predict}
                    </button>
                    <Link
                      href={`/history?${new URLSearchParams({ child: child.id, log: "1" })}`}
                      className="text-xs font-medium text-primary-700 hover:text-primary-800"
                    >
                      {t.measurements.save}
                    </Link>
                    <Link
                      href={`/children/${child.id}/edit`}
                      className="text-xs text-text-secondary hover:text-text-primary"
                    >
                      {t.common.edit}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(child.id)}
                      className="text-xs text-text-muted hover:text-danger-600"
                    >
                      {t.common.delete}
                    </button>
                  </div>
                </div>
                {growth ? (
                  <div className="mt-4 space-y-2">
                    {growth.predictionChange ? (
                      <p className="text-sm text-text-secondary">{growth.predictionChange}</p>
                    ) : null}
                    <GrowthChart
                      observed={growth.observed}
                      projectionStart={growth.projectionStart}
                      predicted={growth.predicted}
                      llmPredicted={growth.llmPredicted}
                      referenceBand={growth.referenceBand}
                      sex={child.sex}
                      labels={{
                        ...t.results.chart,
                        heightAxis: t.results.chart.heightAxis(heightUnitLabel(units, t)),
                      }}
                    />
                    <p className="text-xs text-text-muted">
                      {t.children.growthBasis(growth.measurementCount)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-text-muted">{t.children.growthEmpty}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
