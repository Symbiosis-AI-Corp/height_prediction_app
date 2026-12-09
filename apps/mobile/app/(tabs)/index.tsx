import { useAuth } from "@clerk/clerk-expo";
import { Link, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fetchMeasurement, type ChildMeasurement, type PredictRequest } from "@notch/core";

import { AdsBanner } from "@/components/AdsBanner";
import { useTranslations } from "@/components/i18n";
import { PredictionForm } from "@/components/PredictionForm";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card, fontSize, theme } from "@/components/ui";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function PredictScreen() {
  const insets = useSafeAreaInsets();
  const t = useTranslations();
  const { isSignedIn } = useAuth();

  const isFocused = useIsFocused();
  const params = useLocalSearchParams();
  const measurementId = first(params.measurement);
  const childId = first(params.child);
  const showBanner = isFocused && Object.keys(params).length === 0;
  const initial: Partial<Record<keyof PredictRequest, string>> = {
    sex: first(params.sex),
    height_cm: first(params.height_cm),
    weight_kg: first(params.weight_kg),
    current_age_years: first(params.current_age_years),
    mother_height_cm: first(params.mother_height_cm),
    father_height_cm: first(params.father_height_cm),
    mother_weight_kg: first(params.mother_weight_kg),
    father_weight_kg: first(params.father_weight_kg),
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: theme.space[4] + insets.top,
          paddingBottom: theme.space[5] + insets.bottom,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <ScreenHeader
        title={t.form.title}
        subtitle={t.form.subtitle}
        showGuestBadge
      />

      {!isSignedIn ? (
        <Card tone="muted" padding="md">
          <Text style={styles.guestText}>
            {t.form.guestNoticeLead}{" "}
            <Link href="/sign-up" asChild>
              <Text style={styles.guestLink}>{t.form.guestNoticeSignUp}</Text>
            </Link>{" "}
            {t.form.guestNoticeTail}
          </Text>
        </Card>
      ) : null}

      {showBanner ? <AdsBanner /> : null}

      {measurementId ? (
        <MeasurementPredictionForm key={`${childId}:${measurementId}`} childId={childId} id={measurementId} />
      ) : <PredictionForm initial={initial} initialChildId={childId} />}
    </ScrollView>
  );
}

function MeasurementPredictionForm({ childId, id }: { childId?: string; id: string }) {
  const t = useTranslations();
  const { isLoaded, isSignedIn } = useAuth();
  const [measurement, setMeasurement] = useState<ChildMeasurement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!childId || !isLoaded || !isSignedIn) return;
    let active = true;
    fetchMeasurement(childId, id).then(row => { if (active) setMeasurement(row); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [childId, id, isLoaded, isSignedIn]);

  if (!childId || failed || (isLoaded && !isSignedIn)) return (
    <Card tone="muted">
      <Text accessibilityRole="alert">{t.measurements.predictionSourceFailed}</Text>
      <Link href="/history" style={styles.guestLink}>{t.history.title}</Link>
    </Card>
  );
  return measurement ? <PredictionForm measurement={measurement} /> : <Text>{t.common.loading}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.semantic.canvas },
  page: {
    paddingHorizontal: theme.space[5],
    gap: theme.space[4],
  },
  guestText: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    color: theme.semantic.textSecondary,
  },
  guestLink: { fontWeight: "600", color: theme.color.primary[700] },
});
