"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  deleteMeasurement, fetchChildren, fetchMeasurements, formatHeight, formatMeasurementDate,
  isMeasurementDate, isMeasurementHeight, measurementDate, MEASUREMENT_SETTINGS, MEASUREMENT_TIMES,
  saveMeasurement, type ChildMeasurement, type ChildProfile, type MeasurementInput,
} from "@notch/core";

import { Button, Card, Field, HeightField, Input, Select } from "@/components/ui";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";

export function MeasurementHistory({ historyList }: { historyList: HTMLUListElement | null }) {
  const { t } = useI18n();
  const [children, setChildren] = useState<ChildProfile[] | null>(null);
  const [childId, setChildId] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchChildren({ requireAuth: true }).then(rows => {
      if (active) setChildren(rows);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const child = children?.find(item => item.id === childId) ?? children?.[0];
  return (
    <Card>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-text-primary">{t.measurements.title}</h2>
        {failed ? (
          <div role="alert" className="space-y-2">
            <p>{t.measurements.loadFailed}</p>
            <Button variant="secondary" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
              {t.measurements.retry}
            </Button>
          </div>
        ) : children === null ? (
          <p className="text-sm text-text-secondary">{t.history.loading}</p>
        ) : child ? (
          <>
            <Field label={t.measurements.child}>
              {({ id }) => <Select id={id} value={child.id} onChange={event => setChildId(event.target.value)}>
                {children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
              </Select>}
            </Field>
            <ChildMeasurements key={child.id} child={child} historyList={historyList} />
          </>
        ) : <Link href="/children/new" className="text-sm text-primary-700 underline">{t.measurements.addChild}</Link>}
      </section>
    </Card>
  );
}

function ChildMeasurements({ child, historyList }: {
  child: ChildProfile;
  historyList: HTMLUListElement | null;
}) {
  const { locale, t } = useI18n();
  const { units } = useUnits();
  const copy = t.measurements;
  const [records, setRecords] = useState<ChildMeasurement[] | null>(null);
  const [height, setHeight] = useState("");
  const [date, setDate] = useState(measurementDate);
  const [time, setTime] = useState<MeasurementInput["timeOfDay"]>(null);
  const [setting, setSetting] = useState<MeasurementInput["setting"]>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const birth = child.dateOfBirth.slice(0, 10);

  useEffect(() => {
    let active = true;
    const pendingRevision = revision.current;
    fetchMeasurements(child.id).then(rows => {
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
    if (!isMeasurementHeight(heightCm) || !isMeasurementDate(date) || date < birth || date > measurementDate()) {
      setError(copy.invalid);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const record = await saveMeasurement(child.id, { heightCm, measuredOn: date, timeOfDay: time, setting });
      revision.current += 1;
      setRecords(rows => [record, ...(rows ?? [])].sort((a, b) => b.measuredOn.localeCompare(a.measuredOn)));
      setAttempt(value => value + 1);
      setHeight("");
      setTime(null);
      setSetting(null);
      setAdding(false);
    } catch {
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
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

  return (
    <>
      {adding ? <form onSubmit={save}>
        <fieldset disabled={busy} className="space-y-3">
          <HeightField valueCm={height} onChangeCm={setHeight} units={units} t={t}
            metricLabel={t.units.heightLabel} groupLabel={t.units.heightGroupLabel} required />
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
            <Button type="submit">{copy.save}</Button>
            <Button type="button" variant="secondary" onClick={() => { setAdding(false); setError(""); }}>
              {t.common.cancel}
            </Button>
          </div>
        </fieldset>
      </form> : <Button type="button" disabled={busy} onClick={() => setAdding(true)}>{copy.save}</Button>}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      {loadFailed ? <div role="alert" className="space-y-2">
        <p>{copy.loadFailed}</p>
        <Button variant="secondary" onClick={() => { setLoadFailed(false); setAttempt(value => value + 1); }}>{copy.retry}</Button>
      </div> : records === null ? <p className="text-sm text-text-secondary">{t.history.loading}</p> : null}
      {records?.length === 0 && !loadFailed && <p className="text-sm text-text-secondary">{copy.empty}</p>}
      {historyList && records?.length ? createPortal(
        records.map(row => <li key={row.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4">
            <div>
              <p className="text-sm font-medium text-text-primary">{child.displayName} · {copy.title}</p>
              <p className="mt-1 text-lg font-semibold text-text-primary">{formatHeight(row.heightCm, units, t)}</p>
              <p className="mt-1 text-xs text-text-muted">
                {[formatMeasurementDate(row.measuredOn, locale), row.timeOfDay && copy.times[row.timeOfDay],
                  row.setting && copy.settings[row.setting]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link className="text-sm font-medium text-primary-700 underline"
                href={`/assessment?${new URLSearchParams({ child: child.id, measurement: row.id })}`}>
                {copy.predict}
              </Link>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => remove(row.id)}>{t.common.delete}</Button>
            </div>
          </li>),
        historyList,
      ) : null}
    </>
  );
}
