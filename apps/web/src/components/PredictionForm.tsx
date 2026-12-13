"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import { PredictionIntro } from "@/components/PredictionIntro";
import {
  calculateBmi,
  predict,
} from "@notch/core";
import {
  ageBreakdownFromDateOfBirth,
  ageBreakdownFromYears,
  ageYearsFromDateOfBirth,
  ageYearsFromYearsMonths,
  formatDateOfBirth,
  isValidDateOfBirth,
  MONTHS_PER_YEAR,
  todayIsoDate,
  type AgeYearsMonths,
} from "@notch/core";
import { fetchChildren, fetchMeasurement, formatMeasurementDate, updateChild, type ChildMeasurement, type ChildProfile } from "@notch/core";
import {
  fetchParentDefaults,
  isParentDefaultsEmpty,
  isValidParentHeight,
  isValidParentWeight,
  PARENT_LIMITS,
  resolveEthnicities,
  resolveParentHeights,
  type ParentDefaults,
} from "@notch/core";
import {
  ETHNICITY_VALUES,
  getLocalePredictionEthnicities,
  type EthnicityValue,
} from "@notch/core";
import { ADULT_PREDICTION_AGE, CHILD_LIMITS, MAX_MODEL_CURRENT_AGE } from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";

import { displayPredictionError, formatHeight, formatWeight } from "@notch/core";
import {
  Badge,
  Button,
  Field,
  HeightField,
  Input,
  OptionGrid,
  SegmentedControl,
  Section,
  Select,
  WeightField,
} from "@/components/ui";
import {
  inputsToSearchParams,
  startPredictionSession,
} from "@notch/core";
import {
} from "@notch/core";

const DEFAULTS = {
  sex: 1,
  current_age_years: 5,
  height_cm: 110,
  weight_kg: 20,
  mother_height_cm: "",
  father_height_cm: "",
};

const AGE_YEARS = Array.from({ length: MAX_MODEL_CURRENT_AGE + 1 }, (_, year) => year);
const AGE_MONTHS = Array.from({ length: MONTHS_PER_YEAR }, (_, month) => month);

/**
 * How the user is stating the child's age.
 *
 * Two modes rather than one derived field because they are not
 * interchangeable: a date of birth yields an age, but an age yields only a
 * range of dates. Each mode therefore keeps its own source of truth and neither
 * writes back into the other — switching modes never rewrites what the user
 * typed in the one they left.
 */
type AgeMode = "years-months" | "dob";

function readNumber(params: URLSearchParams, key: string, fallback: number) {
  const value = params.get(key);
  if (value === null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function readOptionalNumber(params: URLSearchParams, key: string): number | undefined {
  const value = params.get(key);
  if (value === null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

const toField = (value: number | null): string =>
  value != null ? String(value) : "";

/**
 * Seeds the fields a newly selected child determines.
 *
 * Applied once per child rather than whenever anything the effect reads
 * changes: these are all fields the user may then edit, and re-applying would
 * silently throw those edits away.
 */
function applyChildProfile(
  child: ChildProfile,
  setters: {
    setSex: (v: number) => void;
    setAgeMode: (v: AgeMode) => void;
    setDateOfBirth: (v: string) => void;
    setAge: (v: AgeYearsMonths) => void;
    setEthnicities: (v: string[]) => void;
  },
) {
  setters.setSex(child.sex);

  // The profile stores a date, so the form switches to the mode that can show
  // it rather than flattening it to a number the user would then have to trust.
  // The years/months fields are seeded too, so switching modes shows the same
  // age instead of a stale default.
  setters.setDateOfBirth(child.dateOfBirth);
  setters.setAge(ageBreakdownFromDateOfBirth(child.dateOfBirth));
  setters.setAgeMode("dob");

  setters.setEthnicities(child.ethnicities);
}

function applyResolvedParents(
  child: ChildProfile,
  accountDefaults: ParentDefaults | null,
  setters: {
    setMotherHeight: (v: string) => void;
    setFatherHeight: (v: string) => void;
    setEthnicities: (v: string[]) => void;
  },
) {
  const parents = resolveParentHeights(child, accountDefaults);
  setters.setMotherHeight(toField(parents.motherHeightCm));
  setters.setFatherHeight(toField(parents.fatherHeightCm));
  // A child with no ethnicity of its own takes the family's.
  setters.setEthnicities(resolveEthnicities(child, accountDefaults));
}

export function PredictionForm() {
  const params = useSearchParams();
  const childId = params.get("child");
  const measurementId = params.get("measurement");
  return measurementId ? (
    <MeasurementPredictionForm key={`${childId}:${measurementId}`} childId={childId} id={measurementId} />
  ) : <PredictionFormFields key={params.get("edit") ?? childId ?? "new"} />;
}

function MeasurementPredictionForm({ childId, id }: { childId: string | null; id: string }) {
  const { t } = useI18n();
  const [measurement, setMeasurement] = useState<ChildMeasurement | null>(null);
  const [failed, setFailed] = useState(!childId);

  useEffect(() => {
    if (!childId) return;
    let active = true;
    fetchMeasurement(childId, id).then(row => { if (active) setMeasurement(row); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [childId, id]);

  if (failed) return <div className="space-y-3">
    <p role="alert">{t.measurements.predictionSourceFailed}</p>
    <Link className="text-primary-700 underline" href="/history">{t.history.title}</Link>
  </div>;
  return measurement ? <PredictionFormFields measurement={measurement} /> : <p>{t.common.loading}</p>;
}

function PredictionFormFields({ measurement }: { measurement?: ChildMeasurement }) {
  const searchParams = useSearchParams();
  const savedPredictionId = searchParams.get("edit") ?? undefined;
  const { locale, t } = useI18n();
  const localeEthnicities = getLocalePredictionEthnicities(locale);
  const { units } = useUnits();

  const appliedChildIdRef = useRef<string | null>(null);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [profilesLoaded, setProfilesLoaded] = useState(false);
  const [selectedChildId, setSelectedChildId] = useState(
    () => measurement?.childId ?? searchParams.get("child") ?? "",
  );

  const [sex, setSex] = useState(() =>
    readNumber(searchParams, "sex", DEFAULTS.sex),
  );
  // `current_age_years` is the only age the URL and the stored predictions
  // carry, so the split fields are seeded from it rather than adding a second
  // representation to that contract.
  const [age, setAge] = useState<AgeYearsMonths>(() =>
    ageBreakdownFromYears(
      readNumber(searchParams, "current_age_years", DEFAULTS.current_age_years),
    ),
  );
  const [ageMode, setAgeMode] = useState<AgeMode>("years-months");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [heightCm, setHeightCm] = useState(() =>
    measurement?.heightCm ?? readNumber(searchParams, "height_cm", DEFAULTS.height_cm),
  );
  const [weightKg, setWeightKg] = useState(() =>
    readNumber(searchParams, "weight_kg", measurement ? 0 : DEFAULTS.weight_kg),
  );
  const [motherHeight, setMotherHeight] = useState(() => {
    const value = readOptionalNumber(searchParams, "mother_height_cm");
    return value !== undefined ? String(value) : DEFAULTS.mother_height_cm;
  });
  const [fatherHeight, setFatherHeight] = useState(() => {
    const value = readOptionalNumber(searchParams, "father_height_cm");
    return value !== undefined ? String(value) : DEFAULTS.father_height_cm;
  });
  const [motherWeight, setMotherWeight] = useState(() => {
    const value = readOptionalNumber(searchParams, "mother_weight_kg");
    return value !== undefined ? String(value) : "";
  });
  const [fatherWeight, setFatherWeight] = useState(() => {
    const value = readOptionalNumber(searchParams, "father_weight_kg");
    return value !== undefined ? String(value) : "";
  });
  const [ethnicities, setEthnicities] = useState<string[]>([]);
  const [parentDefaults, setParentDefaults] = useState<ParentDefaults | null>(
    null,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedChild = useMemo(
    () => children.find((child) => child.id === selectedChildId) ?? null,
    [children, selectedChildId],
  );
  const profileLocked = selectedChild !== null;
  const measurementAge = measurement && selectedChild
    ? ageBreakdownFromDateOfBirth(selectedChild.dateOfBirth, measurement.measuredOn)
    : null;

  const usingAccountDefaults =
    parentDefaults !== null && !isParentDefaultsEmpty(parentDefaults);

  const dobIsUsable = ageMode === "dob" && isValidDateOfBirth(dateOfBirth);

  /**
   * The single age the rest of the form reads, in the decimal years the API
   * takes. Derived from whichever mode is active, so there is no second copy to
   * keep in step.
   */
  const currentAge = useMemo(
    () =>
      measurementAge
        ? ageYearsFromYearsMonths(measurementAge)
        : dobIsUsable
        ? ageYearsFromDateOfBirth(dateOfBirth)
        : ageYearsFromYearsMonths(age),
    [measurementAge, dobIsUsable, dateOfBirth, age],
  );

  // Recomputed per render rather than memoised: it only has to be right at the
  // moment it is read, and a form left open across midnight should not keep
  // yesterday's ceiling on the date input.
  const maxDateOfBirth = todayIsoDate();

  const ageBreakdown = dobIsUsable
    ? ageBreakdownFromDateOfBirth(dateOfBirth)
    : age;
  const profileAge = measurementAge ?? (!savedPredictionId && selectedChild
    ? ageBreakdownFromDateOfBirth(selectedChild.dateOfBirth) : ageBreakdown);

  useEffect(() => {
    fetchChildren()
      .then(setChildren)
      .catch(() => {})
      .finally(() => setProfilesLoaded(true));
  }, []);

  // Returns empty defaults rather than throwing when signed out, so a guest
  // simply gets blank fields.
  useEffect(() => {
    fetchParentDefaults()
      .then(setParentDefaults)
      .catch(() => {});
  }, []);

  /**
   * Seeds the parent fields from the account once the defaults arrive.
   *
   * Only fills what is still blank, so a value supplied in the URL or already
   * typed is never overwritten. Runs once per defaults load rather than on every
   * keystroke, which is what lets a user clear a field and have it stay clear.
   */
  useEffect(() => {
    if (!parentDefaults || savedPredictionId) return;
    setMotherHeight((prev) => prev || toField(parentDefaults.motherHeightCm));
    setFatherHeight((prev) => prev || toField(parentDefaults.fatherHeightCm));
    setMotherWeight((prev) => prev || toField(parentDefaults.motherWeightKg));
    setFatherWeight((prev) => prev || toField(parentDefaults.fatherWeightKg));
    // Same rule for the family's ethnicities: fill only an empty selection.
    setEthnicities((prev) => (prev.length > 0 ? prev : parentDefaults.ethnicities));
  }, [parentDefaults, savedPredictionId]);

  /**
   * Applies a child's own fields on selection, and only then.
   *
   * Guarded by id rather than by object identity because `selectedChild` is a
   * fresh object whenever `children` is refetched or updated — without the
   * guard, saving a profile mid-submit would reset the age the user had just
   * typed. The effect below deliberately does not share this guard: it has to
   * re-run when the account defaults land.
   */
  useEffect(() => {
    if (!selectedChild) {
      appliedChildIdRef.current = null;
      return;
    }
    if (appliedChildIdRef.current === selectedChild.id) return;
    appliedChildIdRef.current = selectedChild.id;
    if (savedPredictionId) return;

    applyChildProfile(selectedChild, {
      setSex,
      setAgeMode,
      setDateOfBirth,
      setAge,
      setEthnicities,
    });
  }, [selectedChild, savedPredictionId]);

  /**
   * Resolves the parent heights a child's prediction should use.
   *
   * The child's own values win where set, because those fields exist for the
   * families the account default does not describe. Where the child has none,
   * the account value fills in rather than blanking a field the user already
   * answered once at sign-up — which is why this re-runs when the defaults
   * finish loading, unlike the seeding above.
   */
  useEffect(() => {
    if (!selectedChild) return;
    if (savedPredictionId) {
      setEthnicities(resolveEthnicities(selectedChild, parentDefaults));
      return;
    }
    applyResolvedParents(selectedChild, parentDefaults, {
      setMotherHeight,
      setFatherHeight,
      setEthnicities,
    });
  }, [selectedChild, parentDefaults, savedPredictionId]);

  function toggleEthnicity(value: EthnicityValue) {
    setEthnicities((prev) =>
      prev.includes(value)
        ? prev.filter((entry) => entry !== value)
        : [...prev, value],
    );
  }

  const bmi = useMemo(
    () => (heightCm > 0 ? calculateBmi(weightKg, heightCm) : 0),
    [heightCm, weightKg],
  );

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (measurement && !selectedChild) return;
    setLoading(true);
    setError(null);

    const motherHeightCm = motherHeight ? Number(motherHeight) : undefined;
    const fatherHeightCm = fatherHeight ? Number(fatherHeight) : undefined;
    const motherWeightKg = motherWeight ? Number(motherWeight) : undefined;
    const fatherWeightKg = fatherWeight ? Number(fatherWeight) : undefined;

    if ([motherHeightCm, fatherHeightCm].some(height => height !== undefined && !isValidParentHeight(height))) {
      setError(t.parents.heightOutOfRange(
        formatHeight(PARENT_LIMITS.heightCm.min, units, t),
        formatHeight(PARENT_LIMITS.heightCm.max, units, t),
      ));
      setLoading(false);
      return;
    }
    if ([motherWeightKg, fatherWeightKg].some(weight => weight !== undefined && !isValidParentWeight(weight))) {
      setError(t.parents.weightOutOfRange(
        formatWeight(PARENT_LIMITS.weightKg.min, units, t),
        formatWeight(PARENT_LIMITS.weightKg.max, units, t),
      ));
      setLoading(false);
      return;
    }

    if (
      (motherHeightCm && !fatherHeightCm) ||
      (!motherHeightCm && fatherHeightCm)
    ) {
      setError(t.form.bothParentHeightsRequired);
      setLoading(false);
      return;
    }

    // Only the active mode is validated. The other one may well hold a stale or
    // empty value — that is the point of keeping them independent — and
    // rejecting on it would block a form the user has filled in correctly.
    if (ageMode === "dob") {
      if (!dateOfBirth) {
        setError(t.form.dateOfBirthRequired);
        setLoading(false);
        return;
      }
      if (!isValidDateOfBirth(dateOfBirth)) {
        setError(t.form.dateOfBirthInvalid);
        setLoading(false);
        return;
      }
    } else if (age.months < 0 || age.months >= MONTHS_PER_YEAR) {
      setError(t.form.monthsOutOfRange);
      setLoading(false);
      return;
    }

    // In metric these bounds come free from the number inputs' min/max. The
    // imperial height field is a feet/inches pair with no cm bounds to declare,
    // so they are checked here — otherwise switching units would quietly lose
    // the client-side check and defer to a server 400.
    if (
      heightCm < CHILD_LIMITS.heightCm.min ||
      heightCm > CHILD_LIMITS.heightCm.max
    ) {
      setError(
        t.form.heightOutOfRange(
          formatHeight(CHILD_LIMITS.heightCm.min, units, t),
          formatHeight(CHILD_LIMITS.heightCm.max, units, t),
        ),
      );
      setLoading(false);
      return;
    }
    if (
      weightKg < CHILD_LIMITS.weightKg.min ||
      weightKg > CHILD_LIMITS.weightKg.max
    ) {
      setError(
        t.form.weightOutOfRange(
          formatWeight(CHILD_LIMITS.weightKg.min, units, t),
          formatWeight(CHILD_LIMITS.weightKg.max, units, t),
        ),
      );
      setLoading(false);
      return;
    }

    // The number input caps years, but a date of birth can express an age past
    // the model's domain without any field being out of range.
    if (currentAge > MAX_MODEL_CURRENT_AGE) {
      setError(t.form.ageTooOld(MAX_MODEL_CURRENT_AGE));
      setLoading(false);
      return;
    }

    const inputs = {
      sex: profileLocked && selectedChild ? selectedChild.sex : sex,
      height_cm: heightCm,
      weight_kg: weightKg,
      current_age_years: currentAge,
      target_age_years: ADULT_PREDICTION_AGE,
      mother_height_cm: motherHeightCm,
      father_height_cm: fatherHeightCm,
      // Read by the LLM predictor only — the SVR model has no parental features.
      mother_weight_kg: motherWeightKg,
      father_weight_kg: fatherWeightKg,
      ethnicities: localeEthnicities ?? (ethnicities.length > 0 ? ethnicities : undefined),
    };

    try {
      if (selectedChildId && !savedPredictionId) {
        const profileChanged =
          (motherHeightCm != null &&
            fatherHeightCm != null &&
            (selectedChild?.motherHeightCm !== motherHeightCm ||
              selectedChild?.fatherHeightCm !== fatherHeightCm)) ||
          (!localeEthnicities &&
            JSON.stringify(selectedChild?.ethnicities ?? []) !==
              JSON.stringify(ethnicities));

        if (profileChanged) {
          try {
            const updated = await updateChild(selectedChildId, {
              ...(motherHeightCm != null &&
                fatherHeightCm != null && {
                  motherHeightCm,
                  fatherHeightCm,
                }),
              ...(!localeEthnicities && { ethnicities }),
            });
            setChildren((prev) =>
              prev.map((child) => (child.id === updated.id ? updated : child)),
            );
          } catch {
            // Profile save failed — prediction can still proceed.
          }
        }
      }

      const result = await predict(inputs);
      startPredictionSession({
        inputs,
        result,
        childId: selectedChildId || null,
        measurementId: measurement?.id,
        savedPredictionId,
      });

      window.location.assign(`/results?${inputsToSearchParams(inputs)}`);
    } catch (err) {
      setError(
        displayPredictionError(err, {
          unavailable: t.form.serviceUnavailable,
          fallback: t.form.somethingWentWrong,
        }),
      );
    } finally {
      setLoading(false);
    }
  }



  const parentHeightSummary = [
    motherHeight && [t.units.mothersHeightGroupLabel, formatHeight(Number(motherHeight), units, t)].join(" "),
    fatherHeight && [t.units.fathersHeightGroupLabel, formatHeight(Number(fatherHeight), units, t)].join(" "),
  ].filter(Boolean).join(" · ");

  return (
    <div className="grid w-full max-w-xl items-start gap-6 lg:max-w-6xl lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
      <PredictionIntro
        title={t.form.title}
        subtitle={t.form.subtitle}
        badge={
          <SignedOut>
            <Badge tone="warning">{t.header.guestMode}</Badge>
          </SignedOut>
        }
      >
        <SignedOut>
          <p className="w-full border-t border-primary-300/30 pt-4 text-sm leading-relaxed text-primary-100">
            {t.form.guestNoticeLead}{" "}
            <Link
              href="/sign-up"
              className="font-semibold text-neutral-0 underline underline-offset-2"
            >
              {t.form.guestNoticeSignUp}
            </Link>{" "}
            {t.form.guestNoticeTail}
          </p>
        </SignedOut>
      </PredictionIntro>

      <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4">
        {!measurement && !savedPredictionId && <SignedIn>
          <Section
            title={t.form.childProfileLegend}
            description={
              children.length === 0 ? (
                <>
                  {t.form.noProfilesYet}{" "}
                  <Link
                    href="/children/new"
                    className="font-medium text-primary-700 underline underline-offset-2"
                  >
                    {t.form.addAChild}
                  </Link>{" "}
                  {t.form.toAutoFill}
                </>
              ) : undefined
            }
          >
            <Field label={t.form.selectChild}>
              {({ id }) => (
                <Select
                  id={id}
                  value={selectedChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                >
                  <option value="">{t.form.enterManually}</option>
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.displayName}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </Section>
        </SignedIn>}

        <Section title={t.form.aboutYourChild}>
          <div className="flex flex-col gap-4">
            {/* Sex stays the profile's when one is selected — it is identity,
                not a per-prediction measurement — so the card replaces the
                control rather than sitting above it. */}
            {profileLocked && selectedChild ? (
              <div className="flex flex-col gap-1 rounded-md bg-primary-50 px-4 py-3">
                <span className="text-sm font-semibold text-primary-800">
                  {selectedChild.displayName}
                </span>
                <span className="text-xs text-primary-700">
                  {selectedChild.sex === 1 ? t.common.male : t.common.female} ·{" "}
                  {t.form.bornAndAge(
                    formatDateOfBirth(selectedChild.dateOfBirth, locale),
                    t.common.ageYearsMonths(
                      profileAge.years,
                      profileAge.months,
                    ),
                  )}
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-text-primary">
                  {t.form.sex}
                </span>
                <SegmentedControl
                  label={t.form.sex}
                  value={sex}
                  onChange={setSex}
                  options={[
                    { value: 1, label: t.common.male },
                    { value: 2, label: t.common.female },
                  ]}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-text-primary">
                {t.form.ageEntryLabel}
              </span>
              <SegmentedControl
                label={t.form.ageEntryLabel}
                value={ageMode}
                onChange={setAgeMode}
                options={[
                  {
                    value: "years-months" as AgeMode,
                    label: t.form.ageModeYearsMonths,
                  },
                  { value: "dob" as AgeMode, label: t.form.ageModeDateOfBirth },
                ]}
              />
            </div>

            {ageMode === "dob" ? (
              <Field
                label={t.form.dateOfBirthLabel}
                hint={`${t.form.dateOfBirthHint} ${t.form.currentAgeHint(MAX_MODEL_CURRENT_AGE)}`}
                error={dobIsUsable && currentAge > MAX_MODEL_CURRENT_AGE ? t.form.ageTooOld(MAX_MODEL_CURRENT_AGE) : null}
              >
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    // Caps the picker at today. Submit re-checks anyway: a
                    // browser without date-input support renders this as plain
                    // text, where neither `max` nor `required` applies.
                    max={maxDateOfBirth}
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                )}
              </Field>
            ) : (
              // The hint sits under the pair rather than on the Years field:
              // as a per-field hint it wraps to two lines and pushes the Years
              // input a row below Months, which reads as a layout bug.
              <div className="flex flex-col gap-1.5">
                <div className="grid grid-cols-2 gap-4">
                  <Field label={t.form.currentAgeYearsPart}>
                    {({ id }) => (
                      <Select
                        id={id}
                        required
                        value={age.years}
                        onChange={(e) => {
                          const years = Number(e.target.value);
                          setAge((prev) => ({
                            years,
                            months: years === MAX_MODEL_CURRENT_AGE ? 0 : prev.months,
                          }));
                        }}
                      >
                        {AGE_YEARS.map(year => (
                          <option key={year} value={year}>{year}</option>
                        ))}
                        {!AGE_YEARS.includes(age.years) && <option value={age.years} disabled>{age.years}</option>}
                      </Select>
                    )}
                  </Field>
                  <Field label={t.form.currentAgeMonthsPart}>
                    {({ id }) => (
                      <Select
                        id={id}
                        required
                        value={age.months}
                        onChange={(e) =>
                          setAge((prev) => ({
                            ...prev,
                            months: Number(e.target.value),
                          }))
                        }
                      >
                        {AGE_MONTHS.map(month => (
                          <option key={month} value={month} disabled={age.years >= MAX_MODEL_CURRENT_AGE && month > 0}>
                            {month}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <p className="text-xs text-text-secondary">
                  {t.form.currentAgeHint(MAX_MODEL_CURRENT_AGE)}
                </p>
              </div>
            )}

            {/* Echoes the age the prediction will actually use. In date mode
                that number is otherwise invisible, and it is the one thing a
                user would want to sanity-check before submitting. */}
            {dobIsUsable && (
              <p className="text-xs text-text-secondary">
                {t.form.ageResolved(
                  t.common.ageYearsMonths(
                    ageBreakdown.years,
                    ageBreakdown.months,
                  ),
                )}
              </p>
            )}

            {profileLocked && (
              <p className="text-xs text-text-muted">
                {t.form.childAgeNotSaved}
              </p>
            )}
          </div>
        </Section>

        <Section title={t.form.currentMeasurements}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {measurement ? <div className="space-y-1">
              <p className="text-sm font-medium">{t.units.heightGroupLabel}</p>
              <p>{formatHeight(measurement.heightCm, units, t)}</p>
            </div> : <HeightField
              valueCm={String(heightCm)}
              onChangeCm={(cm) => setHeightCm(Number(cm))}
              units={units}
              t={t}
              metricLabel={t.units.heightLabel}
              groupLabel={t.units.heightGroupLabel}
              required
            />}
            <WeightField
              valueKg={measurement && !weightKg ? "" : String(weightKg)}
              onChangeKg={(kg) => setWeightKg(Number(kg))}
              units={units}
              t={t}
              label={t.units.weightLabel}
              required
            />
          </div>
          {measurement && <p className="text-sm text-text-secondary">
            {t.measurements.predictionSource(formatMeasurementDate(measurement.measuredOn, locale))}
          </p>}
          {measurement && profilesLoaded && !selectedChild && (
            <p role="alert" className="text-sm text-danger-700">{t.measurements.predictionSourceFailed}</p>
          )}
          <div className="flex items-baseline gap-2 border-t border-border pt-3">
            <span className="text-xs font-medium tracking-wide text-text-secondary uppercase">
              {t.form.bmi}
            </span>
            <span className="text-lg font-semibold tabular-nums text-text-primary">
              {measurement && !weightKg ? "—" : bmi.toFixed(1)}
            </span>
          </div>
        </Section>

        {error && (
          <p
            role="alert"
            className="rounded-md border border-danger-600/20 bg-danger-50 px-4 py-3 text-sm text-danger-700"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col gap-3 pt-2">
          <Button type="submit" size="lg" fullWidth disabled={loading || Boolean(measurement && !selectedChild)}>
            {loading ? t.form.calculating : t.form.submit}
          </Button>
          <p className="text-center text-xs text-text-muted">
            {t.common.disclaimer}
          </p>
        </div>
        <div>
          <Button type="button" variant="secondary" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(open => !open)}>
            {t.form.optionalDetails(detailsOpen)}
          </Button>
          {parentHeightSummary && (
            <p className="mt-2 text-sm text-text-secondary">{parentHeightSummary}</p>
          )}
        </div>
        {detailsOpen && <>
        <Section
          title={t.form.parentsLegend}
          description={
            <>
              {t.form.parentHeightsHelp}
              {profileLocked && (
                <>
                  {" "}
                  {selectedChild?.motherHeightCm != null
                    ? t.form.parentHeightsAutoFilled
                    : t.form.parentHeightsWillSave}
                </>
              )}
              {/* Says where the numbers came from, so a prefilled field does not
                  look like something the user typed and forgot. */}
              {usingAccountDefaults && (
                <>
                  {" "}
                  {t.form.parentsFromAccount}{" "}
                  <SignedIn>
                    <Link
                      href="/account"
                      className="underline underline-offset-2"
                    >
                      {t.form.parentsEditOnAccount}
                    </Link>
                  </SignedIn>
                </>
              )}
            </>
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <HeightField
              limits={PARENT_LIMITS.heightCm}
              valueCm={motherHeight}
              onChangeCm={setMotherHeight}
              units={units}
              t={t}
              metricLabel={t.units.mothersHeightLabel}
              groupLabel={t.units.mothersHeightGroupLabel}
              placeholder={t.common.egPlaceholder(
                units === "imperial" ? "5" : "165",
              )}
            />
            <HeightField
              limits={PARENT_LIMITS.heightCm}
              valueCm={fatherHeight}
              onChangeCm={setFatherHeight}
              units={units}
              t={t}
              metricLabel={t.units.fathersHeightLabel}
              groupLabel={t.units.fathersHeightGroupLabel}
              placeholder={t.common.egPlaceholder(
                units === "imperial" ? "5" : "178",
              )}
            />
            <WeightField
              limits={PARENT_LIMITS.weightKg}
              valueKg={motherWeight}
              onChangeKg={setMotherWeight}
              units={units}
              t={t}
              label={t.units.mothersWeightLabel}
              hint={t.form.parentWeightHelp}
              placeholder={t.common.egPlaceholder(
                units === "imperial" ? "132" : "60",
              )}
            />
            <WeightField
              limits={PARENT_LIMITS.weightKg}
              valueKg={fatherWeight}
              onChangeKg={setFatherWeight}
              units={units}
              t={t}
              label={t.units.fathersWeightLabel}
              hint={t.form.parentWeightHelp}
              placeholder={t.common.egPlaceholder(
                units === "imperial" ? "181" : "82",
              )}
            />
          </div>
        </Section>

        {!localeEthnicities && (
          <Section
            title={t.form.ethnicityLegend}
            description={
              <>
                {t.form.ethnicityHelp}
                <SignedIn>
                  {profileLocked && <> {t.form.ethnicityWillSave}</>}
                </SignedIn>
              </>
            }
          >
            <OptionGrid
              label={t.form.ethnicityLegend}
              options={ETHNICITY_VALUES.map((value) => ({
                value,
                label: t.ethnicity[value],
              }))}
              selected={ethnicities}
              onToggle={toggleEthnicity}
            />
          </Section>
        )}
        </>}

      </form>
    </div>
  );
}
