import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  apiFetch,
  displayError,
  fetchPredictionHistory,
  formatHeight,
  formatMeasurementDate,
  formatWeight,
  measurementDate,
  groupGrowthHistory,
  heightUnitLabel,
  savedGrowthChartData,
  type SavedPredictionSummary,
} from "@notch/core";

import { useI18n } from "@/components/i18n";
import { photoCopy } from "@/components/PhotoHeightEstimator";
import { MeasurementHistory } from "@/components/MeasurementHistory";
import { RequireAuth } from "@/components/RequireAuth";
import { useUnits } from "@/components/units";
import { Button, Card, EmptyState, Field, GrowthChart, LoadingBlock, Select, fontSize, theme } from "@/components/ui";

export default function HistoryScreen() {
  return (
    <RequireAuth>
      <History />
    </RequireAuth>
  );
}

function History() {
  const { logChild, logRequest } = useLocalSearchParams<{ logChild?: string; logRequest?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const [predictions, setPredictions] = useState<SavedPredictionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartGroup, setChartGroup] = useState("");
  const [chartPrediction, setChartPrediction] = useState("");

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchPredictionHistory()
        .then((rows) => !cancelled && setPredictions(rows))
        .catch((err) => !cancelled && setError(displayError(err, t.history.failedToLoad)))
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  function confirmDelete(id: string) {
    Alert.alert("", t.children.confirmDelete, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.common.delete,
        style: "destructive",
        onPress: async () => {
          // No core client for this one — the web calls the route directly too.
          const res = await apiFetch(`/api/user/predictions/${id}`, {
            method: "DELETE",
          });
          if (!res.ok) return;
          setPredictions((prev) => prev.filter((p) => p.id !== id));
        },
      },
    ]);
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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        { paddingTop: theme.space[5], paddingBottom: theme.space[5] + insets.bottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.subtitle}>{t.history.subtitle}</Text>

      <MeasurementHistory key={logRequest ?? logChild} measurementChildId={logChild}
        renderRecords={(measurements, child, deleteMeasurement, measurementBusy) => {
          const entries = [
            ...predictions.map(prediction => ({
              kind: "prediction" as const, prediction,
              day: measurementDate(new Date(prediction.createdAt)), time: Date.parse(prediction.createdAt),
            })),
            ...measurements.map(measurement => ({
              kind: "measurement" as const, measurement, day: measurement.measuredOn, time: 0,
            })),
          ].sort((a, b) => b.day.localeCompare(a.day) || b.time - a.time);

          return (
            <>
              {loading ? <LoadingBlock rows={3} /> : null}

              {error ? (
                <Card tone="muted" padding="sm">
                  <Text style={styles.error}>{error}</Text>
                </Card>
              ) : null}

              {!loading && !error && entries.length === 0 ? (
                <EmptyState
                  title={t.history.empty}
                  actionLabel={t.history.runPrediction}
                  onAction={() => router.replace("/")}
                />
              ) : null}

              {growth && group && groupKey && forecast ? (
                <Card>
                  <View style={styles.chart}>
                    <Field label={t.history.chartSubject}>
                      {() => (
                        <Select
                          presentation="inline"
                          accessibilityLabel={t.history.chartSubject}
                          value={groupKey}
                          options={[...groups].map(([key, rows]) => ({
                            value: key,
                            label: rows[0].childName ?? t.history.chartUnlinked(dateLabel(rows[0])),
                          }))}
                          onChange={(key) => {
                            setChartGroup(key);
                            setChartPrediction("");
                          }}
                        />
                      )}
                    </Field>
                    {group.length > 1 ? (
                      <Field label={t.history.chartPredictionDate}>
                        {() => (
                          <Select
                            accessibilityLabel={t.history.chartPredictionDate}
                            value={forecast.id}
                            options={group.map((row) => ({ value: row.id, label: dateLabel(row) }))}
                            onChange={setChartPrediction}
                          />
                        )}
                      </Field>
                    ) : null}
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
                    {growth.predictionChange ? <Text style={styles.body}>{growth.predictionChange}</Text> : null}
                  </View>
                </Card>
              ) : null}

              {entries.map(entry => {
                const prediction = entry.kind === "prediction" ? entry.prediction : undefined;
                const measurement = entry.kind === "measurement" ? entry.measurement : undefined;
                const isPhoto = measurement?.kind === "photo_estimate";
                const height = prediction?.heightCm ?? measurement?.heightCm;
                const details = measurement ? [
                  formatMeasurementDate(measurement.measuredOn, locale),
                  measurement.weightKg == null ? null : formatWeight(measurement.weightKg, units, t),
                  measurement.timeOfDay && t.measurements.times[measurement.timeOfDay],
                  measurement.setting && t.measurements.settings[measurement.setting],
                ].filter(Boolean).join(" · ") : prediction && dateLabel(prediction);

                return (
                  <Card key={prediction ? `prediction-${prediction.id}` : `measurement-${measurement?.id}`} padding="md">
                    <View style={styles.rowGap}>
                      <Text style={styles.body}>
                        {prediction ? [
                          prediction.childName,
                          prediction.sex === 1 ? t.common.male : t.common.female,
                          t.common.years(prediction.currentAgeYears),
                        ].filter(Boolean).join(" · ") : [child?.displayName, isPhoto ? photoCopy[locale].label : t.measurements.title].filter(Boolean).join(" · ")}
                      </Text>
                      {height != null ? <Text style={styles.value}>
                        {isPhoto ? formatHeight(height, units, t) : t.history.measuredHeight(formatHeight(height, units, t))}
                      </Text> : null}
                      {prediction?.predHeightCm != null ? <Text style={styles.body}>
                        {t.history.predictedHeight(formatHeight(prediction.predHeightCm, units, t))}
                      </Text> : null}
                      {prediction?.llmPredHeightCm != null ? <Text style={styles.llm}>
                        {t.history.llmValue(formatHeight(prediction.llmPredHeightCm, units, t))}
                      </Text> : null}
                      <Text style={styles.muted}>{details}</Text>
                      <View style={styles.actions}>
                        {prediction ? (
                          <Button size="sm" variant="secondary" onPress={() =>
                            router.push({ pathname: "/results", params: { saved: prediction.id } })
                          }>{t.common.view}</Button>
                        ) : measurement && !isPhoto ? (
                          <Button size="sm" variant="secondary" disabled={measurementBusy} onPress={() => router.push({
                            pathname: "/", params: { child: measurement.childId, measurement: measurement.id },
                          })}>{t.measurements.predict}</Button>
                        ) : null}
                        <Button size="sm" variant="ghost" disabled={!!measurement && measurementBusy} onPress={() => {
                          if (prediction) confirmDelete(prediction.id);
                          if (measurement) deleteMeasurement?.(measurement.id);
                        }}>{t.common.delete}</Button>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </>
          );
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.semantic.canvas },
  page: { paddingHorizontal: theme.space[5], gap: theme.space[4] },
  rowGap: { gap: theme.space[1] + 2 },
  chart: { gap: theme.space[4] },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    color: theme.semantic.textSecondary,
  },
  body: { fontSize: fontSize.sm, color: theme.semantic.textSecondary },
  value: {
    fontSize: fontSize.lg,
    fontWeight: "600",
    color: theme.semantic.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  llm: { fontSize: fontSize.sm, color: theme.color.accent[700] },
  muted: { fontSize: fontSize.xs, color: theme.semantic.textMuted },
  error: { fontSize: fontSize.sm, color: theme.color.danger[700] },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: theme.space[2], marginTop: theme.space[2] },
});
