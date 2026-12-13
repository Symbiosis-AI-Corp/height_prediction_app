"use client";

import { useEffect, useRef, useState } from "react";

import {
  CHILD_LIMITS,
  INCHES_PER_FOOT,
  BIRTH_LIMITS,
  formatHeight,
  formatWeight,
  cmFromFeetInches,
  cmToInches,
  feetInchesFromCm,
  inchesToCm,
  kgToPounds,
  poundsToKg,
  weightUnitLabel,
  type Dictionary,
  type UnitSystem,
} from "@notch/core";

import { Field, Input } from "./Field";

/**
 * Inputs whose displayed unit differs from the one the form holds.
 *
 * The form's state stays canonical — centimetres and kilograms, the units the
 * API takes — and these convert only at the edge. What they must not do is
 * convert on every keystroke: rewriting the field from the canonical value as
 * the user types makes it fight back, because "4" becomes 1.8 kg becomes "4.0"
 * under a cursor that has moved. So each keeps its own display state and emits
 * canonical upward, re-seeding only when a value arrives from somewhere else —
 * an account default loading, or a child profile being picked.
 *
 * Deliberately mirrors apps/mobile/components/ui/MeasurementField.tsx, down to
 * the prop names, so the two forms stay translations of each other.
 */
function useConvertedInput<T>(
  canonical: string,
  seed: (canonical: string) => T,
  emit: (display: T) => string,
  onChange: (canonical: string) => void,
): [T, (next: T) => void] {
  const [display, setDisplay] = useState<T>(() => seed(canonical));
  const lastEmitted = useRef(canonical);

  useEffect(() => {
    if (canonical !== lastEmitted.current) {
      lastEmitted.current = canonical;
      setDisplay(seed(canonical));
    }
    // `seed` is redefined per render by the callers; depending on it would
    // re-seed constantly and undo the user's typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canonical]);

  function update(next: T) {
    setDisplay(next);
    const canonicalNext = emit(next);
    lastEmitted.current = canonicalNext;
    onChange(canonicalNext);
  }

  return [display, update];
}

const trimNumber = (value: number): string => String(Number(value.toFixed(2)));

/**
 * One decimal, for a converted value the user never typed.
 *
 * 20 kg is 44.0924 lb, and seeding a field with "44.09" reads as spurious
 * precision. Display only: the canonical kilograms are untouched unless the
 * field is actually edited, so rounding here cannot drift a stored weight.
 */
const trimWeight = (value: number): string => String(Number(value.toFixed(1)));

type Parts = { feet: string; inches: string };

type Limits = { min: number; max: number };

function rangeError(value: string, { min, max }: Limits, hint: string) {
  const number = Number(value);
  return value.trim() !== "" && (!Number.isFinite(number) || number < min || number > max) ? hint : null;
}

type HeightFieldProps = {
  /** Height in centimetres, as text. Empty string for a blank field. */
  valueCm: string;
  onChangeCm: (cm: string) => void;
  units: UnitSystem;
  t: Dictionary;
  metricLabel: (unit: string) => string;
  groupLabel: string;
  hint?: React.ReactNode;
  placeholder?: string;
  limits?: Limits;
  autoFocus?: boolean;
  required?: boolean;
};

export function HeightField({
  valueCm,
  onChangeCm,
  units,
  t,
  metricLabel,
  groupLabel,
  hint,
  placeholder,
  limits = CHILD_LIMITS.heightCm,
  autoFocus,
  required,
}: HeightFieldProps) {
  const formatLimit = (n: number) => formatHeight(n, units, t);
  const range = t.form.heightOutOfRange(formatLimit(limits.min), formatLimit(limits.max));
  const error = rangeError(valueCm, limits, range);
  const [parts, setParts] = useConvertedInput<Parts>(
    valueCm,
    (cm) => {
      if (cm.trim() === "") return { feet: "", inches: "" };
      const split = feetInchesFromCm(Number(cm) || 0);
      return { feet: String(split.feet), inches: String(split.inches) };
    },
    (next) => {
      if (next.feet.trim() === "" && next.inches.trim() === "") return "";
      return trimNumber(
        cmFromFeetInches({
          feet: Number(next.feet) || 0,
          inches: Number(next.inches) || 0,
        }),
      );
    },
    onChangeCm,
  );

  if (units === "metric") {
    return (
      <Field label={metricLabel(t.units.cm)} hint={error ? hint : <>{hint}{hint && <br />}{range}</>} error={error}>
        {({ id }) => (
          <Input
            autoFocus={autoFocus}
            id={id}
            type="number"
            min={limits.min}
            max={limits.max}
            step="any"
            required={required}
            value={valueCm}
            placeholder={placeholder}
            onChange={(e) => onChangeCm(e.target.value)}
          />
        )}
      </Field>
    );
  }

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-text-primary">
        {groupLabel}
      </legend>
      {(hint || !error) && (
        <p className="mb-1.5 text-xs leading-relaxed text-text-secondary">
          {hint}{hint && !error && <br />}{!error && range}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field label={t.units.heightFeetPart}>
          {({ id }) => (
            <Input
              autoFocus={autoFocus}
              id={id}
              type="number"
              min={0}
              step={1}
              required={required}
              value={parts.feet}
              onChange={(e) => setParts({ ...parts, feet: e.target.value })}
            />
          )}
        </Field>
        <Field label={t.units.heightInchesPart} error={error}>
          {({ id }) => (
            <Input
              id={id}
              type="number"
              min={0}
              max={INCHES_PER_FOOT - 0.1}
              step={0.1}
              value={parts.inches}
              onChange={(e) => setParts({ ...parts, inches: e.target.value })}
            />
          )}
        </Field>
      </div>
    </fieldset>
  );
}

type WeightFieldProps = {
  /** Weight in kilograms, as text. */
  valueKg: string;
  onChangeKg: (kg: string) => void;
  units: UnitSystem;
  t: Dictionary;
  label: (unit: string) => string;
  hint?: React.ReactNode;
  placeholder?: string;
  limits?: Limits;
  required?: boolean;
};

export function WeightField({
  valueKg,
  onChangeKg,
  units,
  t,
  label,
  hint,
  placeholder,
  limits = CHILD_LIMITS.weightKg,
  required,
}: WeightFieldProps) {
  const formatLimit = (n: number) => formatWeight(n, units, t);
  const range = t.form.weightOutOfRange(formatLimit(limits.min), formatLimit(limits.max));
  const error = rangeError(valueKg, limits, range);
  const [display, setDisplay] = useConvertedInput<string>(
    valueKg,
    (kg) => (kg.trim() === "" ? "" : trimWeight(kgToPounds(Number(kg) || 0))),
    (pounds) =>
      pounds.trim() === "" ? "" : trimNumber(poundsToKg(Number(pounds) || 0)),
    onChangeKg,
  );

  const imperial = units === "imperial";

  return (
    <Field label={label(weightUnitLabel(units, t))} hint={error ? hint : <>{hint}{hint && <br />}{range}</>} error={error}>
      {({ id }) => (
        <Input
          id={id}
          type="number"
          min={imperial ? 0 : limits.min}
          max={imperial ? undefined : limits.max}
          step="any"
          required={required}
          value={imperial ? display : valueKg}
          placeholder={placeholder}
          onChange={(e) =>
            imperial ? setDisplay(e.target.value) : onChangeKg(e.target.value)
          }
        />
      )}
    </Field>
  );
}

type LengthFieldProps = {
  /** Length in centimetres, as text. */
  valueCm: string;
  onChangeCm: (cm: string) => void;
  units: UnitSystem;
  t: Dictionary;
  label: (unit: string) => string;
  hint?: React.ReactNode;
  placeholder?: string;
  limits?: Limits;
};

/**
 * A single length field that switches between centimetres and plain inches.
 *
 * Distinct from HeightField, which splits imperial into feet and inches. That
 * is right for a person's height and wrong for a newborn: a baby's length is
 * quoted as "20 inches", never "1 foot 8".
 */
export function LengthField({
  valueCm,
  onChangeCm,
  units,
  t,
  label,
  hint,
  placeholder,
  limits = BIRTH_LIMITS.lengthCm,
}: LengthFieldProps) {
  const formatLimit = (n: number) => units === "imperial" ? `${trimWeight(cmToInches(n))} ${t.units.in}` : formatHeight(n, units, t);
  const range = t.form.heightOutOfRange(formatLimit(limits.min), formatLimit(limits.max));
  const error = rangeError(valueCm, limits, range);
  const [display, setDisplay] = useConvertedInput<string>(
    valueCm,
    (cm) => (cm.trim() === "" ? "" : trimWeight(cmToInches(Number(cm) || 0))),
    (inches) =>
      inches.trim() === "" ? "" : trimNumber(inchesToCm(Number(inches) || 0)),
    onChangeCm,
  );

  const imperial = units === "imperial";

  return (
    <Field label={label(imperial ? t.units.in : t.units.cm)} hint={error ? hint : <>{hint}{hint && <br />}{range}</>} error={error}>
      {({ id }) => (
        <Input
          id={id}
          type="number"
          min={imperial ? 0 : limits.min}
          max={imperial ? undefined : limits.max}
          step="any"
          value={imperial ? display : valueCm}
          placeholder={placeholder}
          onChange={(e) =>
            imperial ? setDisplay(e.target.value) : onChangeCm(e.target.value)
          }
        />
      )}
    </Field>
  );
}
