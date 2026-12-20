"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  deleteMeasurement, fetchChildren, fetchMeasurements,
  isMeasurementDate, isMeasurementHeight, isMeasurementWeight, measurementDate, MEASUREMENT_SETTINGS, MEASUREMENT_TIMES,
  saveMeasurement, type ChildMeasurement, type ChildProfile, type MeasurementInput,
} from "@notch/core";

import { Button, Card, Field, HeightField, Input, Select, WeightField } from "@/components/ui";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";

type MeasurementList = {
  child: ChildProfile;
  records: (ChildMeasurement & { editAction: ReactNode; deleteAction: ReactNode })[];
};

type RenderHistory = (form: ReactNode, selection?: MeasurementList | "guest") => ReactNode;

export function MeasurementHistory({ renderHistory, measurementChildId, openMeasurement }: {
  renderHistory: RenderHistory;
  measurementChildId?: string;
  openMeasurement?: boolean;
}) {
  const { t } = useI18n();
  const [children, setChildren] = useState<ChildProfile[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(measurementChildId ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchChildren({ requireAuth: true }).then(rows => {
      if (active) setChildren(rows);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const card = (content: ReactNode) => (
    <Card>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-text-primary">{t.measurements.title}</h2>
        {content}
      </section>
    </Card>
  );

  if (failed) return renderHistory(card(
    <div role="alert" className="space-y-2">
      <p>{t.measurements.loadFailed}</p>
      <Button variant="secondary" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
        {t.measurements.retry}
      </Button>
    </div>
  ));
  if (children === null) return renderHistory(card(
    <p className="text-sm text-text-secondary">{t.history.loading}</p>
  ));

  // The empty option represents predictions saved without a child profile.
  const child = selectedId === "" ? undefined : children.find(item => item.id === selectedId) ?? children[0];
  const selector = (
    <Field label={t.measurements.child}>
      {({ id }) => <Select id={id} value={child?.id ?? ""} onChange={event => setSelectedId(event.target.value)}>
        {children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
        <option value="">{t.history.guestPredictions}</option>
      </Select>}
    </Field>
  );

  if (!child) {
    return renderHistory(card(
      <>
        {selector}
        <Button type="button" disabled>{t.measurements.save}</Button>
        {children.length === 0 && (
          <Link href="/children/new" className="block text-sm text-primary-700 underline">{t.measurements.addChild}</Link>
        )}
      </>,
    ), "guest");
  }

  return (
    <ChildMeasurements key={child.id} child={child} openOnLoad={Boolean(openMeasurement && child.id === measurementChildId && child.id === selectedId)} renderHistory={(form, measurements) =>
      renderHistory(card(<>{selector}{form}</>), measurements)}
    />
  );
}

function ChildMeasurements({ child, renderHistory, openOnLoad }: {
  child: ChildProfile;
  renderHistory: RenderHistory;
  openOnLoad: boolean;
}) {
  const { t, locale } = useI18n();
  const { units } = useUnits();
  const copy = t.measurements;
  const [records, setRecords] = useState<ChildMeasurement[] | null>(null);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [date, setDate] = useState(measurementDate);
  const [time, setTime] = useState<MeasurementInput["timeOfDay"]>(null);
  const [setting, setSetting] = useState<MeasurementInput["setting"]>(null);
  const [adding, setAdding] = useState(openOnLoad);
  const [editingId, setEditingId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const birth = child.dateOfBirth.slice(0, 10);

  useEffect(() => {
    let active = true;
    const pendingRevision = revision.current;
    fetchMeasurements(child.id, true).then(rows => {
      if (active && revision.current === pendingRevision) {
        setRecords(rows);
        setLoadFailed(false);
      }
    }).catch(() => { if (active && revision.current === pendingRevision) setLoadFailed(true); });
    return () => { active = false; };
  }, [child.id, attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const heightCm = Number(height.trim().replace(",", "."));
    const weightKg = weight.trim() ? Number(weight.trim().replace(",", ".")) : null;
    if (!isMeasurementHeight(heightCm) || (weightKg !== null && !isMeasurementWeight(weightKg)) ||
        !isMeasurementDate(date) || date < birth || date > measurementDate()) {
      setError(copy.invalid);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const record = await saveMeasurement(child.id, { heightCm, weightKg, measuredOn: date, timeOfDay: time, setting }, editingId);
      revision.current += 1;
      setRecords(rows => [record, ...(rows ?? []).filter(row => row.id !== record.id)]);
      setAttempt(value => value + 1);
      setHeight("");
      setWeight("");
      setDate(measurementDate());
      setTime(null);
      setSetting(null);
      setAdding(false);
      setEditingId(undefined);
    } catch {
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
  }

  function startEditing(row: ChildMeasurement, button: HTMLButtonElement) {
    setHeight(String(row.heightCm));
    setWeight(row.weightKg == null ? "" : String(row.weightKg));
    setDate(row.measuredOn);
    setTime(row.timeOfDay);
    setSetting(row.setting);
    setEditingId(row.id);
    setError("");
    setAdding(true);
    button.closest("main")?.querySelector("[data-measurement-form]")?.scrollIntoView({ block: "start" });
  }

  async function remove(id: string) {
    if (busy || !window.confirm(copy.confirmDelete)) return;
    setBusy(true);
    setError("");
    try {
      await deleteMeasurement(child.id, id);
      revision.current += 1;
      setRecords(rows => rows?.filter(row => row.id !== id) ?? []);
    } catch {
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
  }

  return renderHistory(
    <div data-measurement-form className="space-y-4">
      {adding ? <form onSubmit={save}>
        <fieldset disabled={busy} className="space-y-3">
          <HeightField autoFocus valueCm={height} onChangeCm={setHeight} units={units} t={t}
            metricLabel={t.units.heightLabel} groupLabel={t.units.heightGroupLabel} required />
          <WeightField valueKg={weight} onChangeKg={setWeight} units={units} t={t}
            label={unit => locale === "zh-CN" ? `体重（${unit}，选填）` : `Weight (${unit}, optional)`} />
          <Field label={copy.date}>
            {({ id }) => <Input id={id} type="date" required min={birth} max={measurementDate()}
              value={date} onChange={event => setDate(event.target.value)} />}
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={copy.time}>
              {({ id }) => <Select id={id} value={time ?? ""}
                onChange={event => setTime(MEASUREMENT_TIMES.find(value => value === event.target.value) ?? null)}>
                <option value="">{copy.unknown}</option>
                {MEASUREMENT_TIMES.map(value => <option key={value} value={value}>{copy.times[value]}</option>)}
              </Select>}
            </Field>
            <Field label={copy.setting}>
              {({ id }) => <Select id={id} value={setting ?? ""}
                onChange={event => setSetting(MEASUREMENT_SETTINGS.find(value => value === event.target.value) ?? null)}>
                <option value="">{copy.unknown}</option>
                {MEASUREMENT_SETTINGS.map(value => <option key={value} value={value}>{copy.settings[value]}</option>)}
              </Select>}
            </Field>
          </div>
          <div className="flex gap-3">
            <Button type="submit">{editingId ? t.measurements.saveChanges : copy.save}</Button>
            <Button type="button" variant="secondary" onClick={() => { setAdding(false); setError(""); }}>
              {t.common.cancel}
            </Button>
          </div>
        </fieldset>
      </form> : <Button type="button" disabled={busy} onClick={() => {
        if (editingId) {
          setEditingId(undefined);
          setHeight("");
            setWeight("");
          setDate(measurementDate());
          setTime(null);
          setSetting(null);
        }
        setAdding(true);
      }}>{copy.save}</Button>}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      {loadFailed ? <div role="alert" className="space-y-2">
        <p>{copy.loadFailed}</p>
        <Button variant="secondary" onClick={() => { setLoadFailed(false); setAttempt(value => value + 1); }}>{copy.retry}</Button>
      </div> : records === null ? <p className="text-sm text-text-secondary">{t.history.loading}</p> : null}
      {records?.length === 0 && !loadFailed && <p className="text-sm text-text-secondary">{copy.empty}</p>}
    </div>,
    {
      child,
      records: (records ?? []).map(row => ({
        ...row,
        editAction: (
          <button type="button" className="text-xs font-medium text-primary-700 hover:text-primary-800 disabled:opacity-50"
            disabled={busy} onClick={event => startEditing(row, event.currentTarget)}>
            {t.common.edit}
          </button>
        ),
        deleteAction: (
          <button type="button" className="text-xs text-text-muted hover:text-danger-600 disabled:opacity-50"
            disabled={busy} onClick={() => remove(row.id)}>
            {t.common.delete}
          </button>
        ),
      })),
    },
  );
}
