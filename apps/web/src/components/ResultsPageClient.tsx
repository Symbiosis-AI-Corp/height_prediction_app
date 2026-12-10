"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { PredictionResults } from "@/components/PredictionResults";
import { useTranslations } from "@/lib/i18n/context";
import { displayError, displayPredictionError } from "@notch/core";
import {
  completePredictionSession,
  loadPredictionSession,
  savePredictionSession,
  startPredictionSession,
  type PredictionSession,
} from "@notch/core";
import {
  predict,
  type PredictRequest,
} from "@notch/core";
import {
  fetchPredictionHistory,
  sessionFromSaved,
  type SavedPredictionDetail,
  type SavedPredictionSummary,
} from "@notch/core";
import type { ChartPoint } from "@notch/core";

function parseInputs(params: URLSearchParams): PredictRequest | null {
  if (!params.has("sex")) return null;
  const sex = Number(params.get("sex"));
  const height_cm = Number(params.get("height_cm"));
  const weight_kg = Number(params.get("weight_kg"));
  const current_age_years = Number(params.get("current_age_years"));
  const target_age_years = Number(params.get("target_age_years"));
  const motherRaw = params.get("mother_height_cm");
  const fatherRaw = params.get("father_height_cm");
  const mother_height_cm = motherRaw ? Number(motherRaw) : undefined;
  const father_height_cm = fatherRaw ? Number(fatherRaw) : undefined;

  if (
    [sex, height_cm, weight_kg, current_age_years, target_age_years].some(
      (value) => Number.isNaN(value),
    )
  ) {
    return null;
  }

  return {
    sex,
    height_cm,
    weight_kg,
    current_age_years,
    target_age_years,
    mother_height_cm: Number.isNaN(mother_height_cm!) ? undefined : mother_height_cm,
    father_height_cm: Number.isNaN(father_height_cm!) ? undefined : father_height_cm,
  };
}

export function ResultsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isSignedIn } = useAuth();
  const t = useTranslations();
  const [session, setSession] = useState<PredictionSession | null>(null);
  const [savedToAccount, setSavedToAccount] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState<SavedPredictionSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSession(null);
    setSaving(false);

    function showSession(next: PredictionSession, alreadySaved = false) {
      if (cancelled) return;
      setSession(next);
      setSavedToAccount(alreadySaved || next.savedToAccount === true);
      setLoading(false);
      if (!next.pending) return;
      setSaving(next.pending === "save");

      const completion = completePredictionSession(next, {
        unavailable: t.form.serviceUnavailable,
        fallback: t.form.llmFailed,
      });
      void completion.result.then((result) => {
        if (!cancelled) setSession(result);
      });
      void completion.saved.then((saved) => {
        if (cancelled) return;
        if (saved) {
          const stored = loadPredictionSession();
          if (stored?.requestId === next.requestId) setSession(stored);
        }
        setSavedToAccount(saved);
        setSaving(false);
      });
    }

    async function load() {
      const savedId = searchParams.get("saved");
      if (savedId) {
        try {
          const res = await fetch(`/api/user/predictions/${savedId}`);
          if (!res.ok) throw new Error(t.results.savedNotFound);
          const detail = (await res.json()) as SavedPredictionDetail;
          if (cancelled) return;
          const nextSession = sessionFromSaved(detail);
          savePredictionSession(nextSession);
          showSession(nextSession, true);
        } catch (err) {
          if (!cancelled) setError(displayError(err, t.results.failedToLoadPrediction));
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      const stored = loadPredictionSession();
      if (stored) {
        showSession(stored);
        return;
      }

      const inputs = parseInputs(searchParams);
      if (!inputs) {
        setLoading(false);
        return;
      }

      try {
        const result = await predict(inputs);
        if (!cancelled) showSession(startPredictionSession({ inputs, result }, "preview"));
      } catch (err) {
        if (cancelled) return;
        setError(
          displayPredictionError(err, {
            unavailable: t.form.serviceUnavailable,
            fallback: t.results.predictionFailed,
          }),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
    // t is only read for fallback messages; excluding it avoids refetching
    // the prediction on every language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Fetched unconditionally for signed-in users, then narrowed per child below.
  // Best-effort: a failure leaves the chart with only the current measurement,
  // which still renders correctly.
  useEffect(() => {
    if (!isSignedIn) return;
    fetchPredictionHistory()
      .then(setSaved)
      .catch(() => {});
  }, [isSignedIn]);

  // Derived rather than stored, so switching to a different child cannot leave
  // the previous child's points on the chart.
  const history = useMemo<ChartPoint[]>(() => {
    const childId = session?.childId;
    if (!childId) return [];
    return saved
      .filter((row) => row.childId === childId)
      .map((row) => ({ ageYears: row.currentAgeYears, heightCm: row.heightCm }));
  }, [saved, session?.childId]);

  if (loading) {
    return <p className="text-sm text-text-secondary">{t.results.loading}</p>;
  }

  if (error) {
    return (
      <div className="w-full max-w-lg space-y-4 text-center">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t.results.couldNotLoad}
        </h1>
        <p className="text-sm text-danger-700">{error}</p>
        <button
          type="button"
          onClick={() => router.push("/assessment")}
          className="inline-block rounded-md bg-primary-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-700"
        >
          {t.results.backToForm}
        </button>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="w-full max-w-lg space-y-4 text-center">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t.results.noResults}
        </h1>
        <p className="text-sm text-text-secondary">
          {t.results.noResultsHelp}
        </p>
        <Link
          href="/assessment"
          className="inline-block rounded-md bg-primary-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-700"
        >
          {t.results.goToForm}
        </Link>
      </div>
    );
  }

  return (
    <PredictionResults
      session={session}
      savedToAccount={savedToAccount}
      saving={saving}
      history={history}
    />
  );
}
