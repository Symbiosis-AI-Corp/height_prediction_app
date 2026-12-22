import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import {
  deleteMeasurement, fetchChildren, fetchMeasurements, formatHeight, formatMeasurementDate, GenericRequestError,
  isMeasurementDate, isMeasurementHeight, measurementDate, MEASUREMENT_SETTINGS, MEASUREMENT_TIMES,
  saveMeasurement, type ChildMeasurement, type ChildProfile, type MeasurementInput,
} from "@notch/core";

import { useI18n } from "@/components/i18n";
import { PhotoHeightEstimator, photoCopy } from "@/components/PhotoHeightEstimator";
import { useUnits } from "@/components/units";
import { Button, Card, DateOfBirthField, Field, HeightField, Select, theme } from "@/components/ui";
import { dobFromIso, dobToIso } from "@/components/ui/DateOfBirthField";

export function MeasurementHistory({ measurementChildId }: { measurementChildId?: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [children, setChildren] = useState<ChildProfile[] | null>(null);
  const [childId, setChildId] = useState(measurementChildId ?? "");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    fetchChildren({ requireAuth: true }).then(rows => {
      if (active) { setChildren(rows); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]));

  const child = children?.find(item => item.id === childId) ?? children?.[0];
  return (
    <Card>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{t.measurements.title}</Text>
        {failed ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>{t.measurements.loadFailed}</Text>
            <Button variant="secondary" onPress={() => { setFailed(false); setAttempt(attempt + 1); }}>
              {t.measurements.retry}
            </Button>
          </>
        ) : children === null ? <Text style={styles.secondary}>{t.history.loading}</Text> : child ? (
          <>
            <Field label={t.measurements.child}>
              {() => <Select presentation="inline" accessibilityLabel={t.measurements.child} value={child.id}
                options={children.map(item => ({ value: item.id, label: item.displayName }))} onChange={setChildId} />}
            </Field>
            <ChildMeasurements key={child.id} child={child} openOnLoad={child.id === measurementChildId && child.id === childId} />
          </>
        ) : (
          <Button variant="secondary" onPress={() => router.push("/children/new")}>
            {t.measurements.addChild}
          </Button>
        )}
      </View>
    </Card>
  );
}

function ChildMeasurements({ child, openOnLoad }: { child: ChildProfile; openOnLoad: boolean }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const copy = t.measurements;
  const photo = photoCopy[locale];
  const [estimating, setEstimating] = useState(false);
  const [records, setRecords] = useState<ChildMeasurement[] | null>(null);
  const [height, setHeight] = useState("");
  const [date, setDate] = useState(() => dobFromIso(measurementDate()));
  const [time, setTime] = useState<MeasurementInput["timeOfDay"]>(null);
  const [setting, setSetting] = useState<MeasurementInput["setting"]>(null);
  const [adding, setAdding] = useState(openOnLoad);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadFailure, setLoadFailure] = useState<"unavailable" | "retry" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const birth = child.dateOfBirth.slice(0, 10);

  useFocusEffect(useCallback(() => {
    let active = true;
    const pendingRevision = revision.current;
    fetchMeasurements(child.id, true).then(rows => {
      if (active && revision.current === pendingRevision) {
        setRecords(rows);
        setLoadFailure(null);
      }
    }).catch((error: unknown) => {
      if (active && revision.current === pendingRevision) {
        setLoadFailure(error instanceof GenericRequestError && error.status === 503 ? "unavailable" : "retry");
      }
    });
    return () => { active = false; };
  }, [child.id, attempt]));

  async function save() {
    if (busy) return;
    const heightCm = Number(height.trim().replace(",", "."));
    const measuredOn = dobToIso(date);
    if (!isMeasurementHeight(heightCm) || !isMeasurementDate(measuredOn) || measuredOn < birth || measuredOn > measurementDate()) {
      setError(copy.invalid);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const record = await saveMeasurement(child.id, { heightCm, measuredOn, timeOfDay: time, setting });
      revision.current += 1;
      setLoadFailure(null);
      setRecords(rows => [record, ...(rows ?? []).filter(row => row.id !== record.id)]
        .sort((a, b) => b.measuredOn.localeCompare(a.measuredOn)));
      setAttempt(value => value + 1);
      setHeight("");
      setDate(dobFromIso(measurementDate()));
      setTime(null);
      setSetting(null);
      setAdding(false);
    } catch {
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(id: string) {
    if (busy) return;
    Alert.alert(copy.confirmDelete, undefined, [
      { text: t.common.cancel, style: "cancel" },
      { text: t.common.delete, style: "destructive", onPress: async () => {
        setBusy(true);
        setError("");
        try {
          await deleteMeasurement(child.id, id);
          revision.current += 1;
          setLoadFailure(null);
          setRecords(rows => rows?.filter(row => row.id !== id) ?? []);
        } catch {
          setError(copy.failed);
        } finally {
          setBusy(false);
        }
      } },
    ]);
  }

  return (
    <>
      {adding ? <>
      <HeightField autoFocus valueCm={height} onChangeCm={setHeight} units={units} t={t}
        metricLabel={t.units.heightLabel} groupLabel={t.units.heightGroupLabel} />
      <DateOfBirthField label={copy.date} value={date} onChange={setDate}
        yearsBack={Math.max(0, new Date().getFullYear() - Number(birth.slice(0, 4)))} />
      <Field label={copy.time}>
        {() => <Select accessibilityLabel={copy.time} value={time ?? ""}
          options={[{ value: "", label: copy.unknown }, ...MEASUREMENT_TIMES.map(value => ({ value, label: copy.times[value] }))]}
          onChange={value => setTime(MEASUREMENT_TIMES.find(item => item === value) ?? null)} />}
      </Field>
      <Field label={copy.setting}>
        {() => <Select accessibilityLabel={copy.setting} value={setting ?? ""}
          options={[{ value: "", label: copy.unknown }, ...MEASUREMENT_SETTINGS.map(value => ({ value, label: copy.settings[value] }))]}
          onChange={value => setSetting(MEASUREMENT_SETTINGS.find(item => item === value) ?? null)} />}
      </Field>
      <Button onPress={save} disabled={busy}>{copy.save}</Button>
      <Button variant="secondary" disabled={busy} onPress={() => { setAdding(false); setError(""); }}>{t.common.cancel}</Button>
      </> : <Button disabled={busy} onPress={() => setAdding(true)}>{copy.save}</Button>}
      {!adding && Platform.OS !== "web" ? (
        <Button variant="secondary" disabled={busy} onPress={() => setEstimating(true)}>{photo.open}</Button>
      ) : null}
      {estimating ? (
        <PhotoHeightEstimator child={child} onClose={() => setEstimating(false)} onSaved={() => {
          setEstimating(false);
          revision.current += 1;
          setAttempt(value => value + 1);
        }} />
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loadFailure ? <>
        <Text accessibilityRole="alert" style={styles.error}>
          {loadFailure === "unavailable" ? copy.unavailable : copy.loadFailed}
        </Text>
        {loadFailure === "retry" && (
          <Button variant="secondary" onPress={() => { setLoadFailure(null); setAttempt(value => value + 1); }}>{copy.retry}</Button>
        )}
      </> : records === null ? <Text style={styles.secondary}>{t.history.loading}</Text> : null}
      {records?.map(row => (
        <View key={row.id} style={styles.record}>
          <View style={styles.recordText}>
            <Text style={styles.title}>{formatHeight(row.heightCm, units, t)}</Text>
            <Text style={styles.secondary}>
              {[row.kind === "photo_estimate" && photo.label,
                formatMeasurementDate(row.measuredOn, locale), row.timeOfDay && copy.times[row.timeOfDay],
                row.setting && copy.settings[row.setting]].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <Button variant="ghost" size="sm" disabled={busy} onPress={() => confirmDelete(row.id)}>{t.common.delete}</Button>
          {row.kind !== "photo_estimate" ? (
            <Button variant="secondary" size="sm" disabled={busy} onPress={() => router.push({
              pathname: "/", params: { child: child.id, measurement: row.id },
            })}>{copy.predict}</Button>
          ) : null}
        </View>
      ))}
      {records?.length === 0 && !loadFailure ? <Text style={styles.secondary}>{copy.empty}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.space[3] },
  title: { color: theme.semantic.textPrimary, fontWeight: "600" },
  secondary: { color: theme.semantic.textSecondary },
  error: { color: theme.color.danger[700] },
  record: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: theme.space[3] },
  recordText: { flex: 1 },
});
