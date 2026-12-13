import { useAuth } from "@clerk/clerk-expo";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import {
  ADULT_PREDICTION_AGE,
  CHILD_LIMITS,
  ETHNICITY_VALUES,
  getLocalePredictionEthnicities,
  MAX_MODEL_CURRENT_AGE,
  MONTHS_PER_YEAR,
  PARENT_LIMITS,
  ageBreakdownFromDateOfBirth,
  ageBreakdownFromYears,
  ageYearsFromDateOfBirth,
  ageYearsFromYearsMonths,
  calculateBmi,
  displayPredictionError,
  fetchChildren,
  formatHeight,
  formatMeasurementDate,
  formatWeight,
  fetchParentDefaults,
  formatDateOfBirth,
  isParentDefaultsEmpty,
  isValidDateOfBirth,
  predict,
  resolveEthnicities,
  resolveParentHeights,
  startPredictionSession,
  updateChild,
  type ChildProfile,
  type ChildMeasurement,
  type Dictionary,
  type EthnicityValue,
  type ParentDefaults,
  type PredictRequest,
  type UnitSystem,
} from "@notch/core";

import { useI18n } from "@/components/i18n";
import { useUnits } from "@/components/units";
import {
  Button,
  Card,
  DateOfBirthField,
  Field,
  HeightField,
  defaultDob,
  dobToIso,
  type DobParts,
  OptionGrid,
  SegmentedControl,
  Section,
  Select,
  WeightField,
  fontSize,
  theme,
} from "@/components/ui";

const numberOptions = (count: number) => Array.from({ length: count }, (_, n) => ({ value: String(n), label: String(n) }));
const AGE_YEARS = numberOptions(MAX_MODEL_CURRENT_AGE + 1);
const AGE_MONTHS = numberOptions(MONTHS_PER_YEAR);

const DEFAULTS = {
  sex: "1",
  age_years: "5",
  age_months: "0",
  height_cm: "110",
  weight_kg: "20",
};

type AgeMode = "years-months" | "dob";

/**
 * Every numeric field is held as a string, unlike the web where they are numbers.
 *
 * That is forced by TextInput, which has no numeric mode: the web's
 * `onChange={e => setHeight(Number(e.target.value))}` has no equivalent that
 * survives an empty field or a half-typed "1." — both parse to something the
 * user did not mean, and writing it back fights the keyboard. So the raw text is
 * the state, and parsing happens once on submit.
 */
type Values = {
  sex: string;
  ageYears: string;
  ageMonths: string;
  heightCm: string;
  weightKg: string;
  motherHeight: string;
  fatherHeight: string;
  motherWeight: string;
  fatherWeight: string;
};

/** Parses a field, treating blank and unparseable alike as absent. */
function toNumber(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function inRange(value: number, limits: { min: number; max: number }): boolean {
  return value >= limits.min && value <= limits.max;
}

const toField = (value: number | null | undefined): string =>
  value != null ? String(value) : "";

/**
 * The bounds the web declares on its number inputs, checked here instead.
 *
 * Returns the first problem as a ready-to-show string, in the order the fields
 * appear on screen, so the message always points at the topmost thing wrong.
 */
function validate(
  values: Values,
  age: { mode: AgeMode; dobIso: string; currentAge: number },
  profileLocked: boolean,
  t: Dictionary,
  units: UnitSystem,
): string | null {
  // Bounds are stored in cm and kg but have to be *reported* in the unit the
  // user is looking at, or "between 40 and 220" reads as nonsense beside a
  // field showing feet.
  const asHeight = (cm: number) => formatHeight(cm, units, t);
  const asWeight = (kg: number) => formatWeight(kg, units, t);
  if (!profileLocked) {
    // Only the active mode is validated. The other may well hold a stale or
    // empty value — that is the point of keeping them independent — and
    // rejecting on it would block a form the user has filled in correctly.
    if (age.mode === "dob") {
      if (!isValidDateOfBirth(age.dobIso)) {
        return t.form.dateOfBirthInvalid;
      }
    } else {
      const months = toNumber(values.ageMonths);
      if (months === undefined || months < 0 || months >= MONTHS_PER_YEAR) {
        return t.form.monthsOutOfRange;
      }
    }

    // Checked against the derived age rather than the fields, because a date of
    // birth can express an age past the model's domain without any single field
    // being out of range.
    if (age.currentAge > MAX_MODEL_CURRENT_AGE) {
      return t.form.ageTooOld(MAX_MODEL_CURRENT_AGE);
    }
  }

  const height = toNumber(values.heightCm);
  if (height === undefined || !inRange(height, CHILD_LIMITS.heightCm)) {
    return t.form.heightOutOfRange(
      asHeight(CHILD_LIMITS.heightCm.min),
      asHeight(CHILD_LIMITS.heightCm.max),
    );
  }

  const weight = toNumber(values.weightKg);
  if (weight === undefined || !inRange(weight, CHILD_LIMITS.weightKg)) {
    return t.form.weightOutOfRange(
      asWeight(CHILD_LIMITS.weightKg.min),
      asWeight(CHILD_LIMITS.weightKg.max),
    );
  }

  const motherHeight = toNumber(values.motherHeight);
  const fatherHeight = toNumber(values.fatherHeight);

  // The LLM needs a mid-parental height, which one parent cannot give.
  if ((motherHeight && !fatherHeight) || (!motherHeight && fatherHeight)) {
    return t.form.bothParentHeightsRequired;
  }

  for (const parentHeight of [motherHeight, fatherHeight]) {
    if (parentHeight !== undefined && !inRange(parentHeight, PARENT_LIMITS.heightCm)) {
      return t.parents.heightOutOfRange(
        asHeight(PARENT_LIMITS.heightCm.min),
        asHeight(PARENT_LIMITS.heightCm.max),
      );
    }
  }

  for (const parentWeight of [
    toNumber(values.motherWeight),
    toNumber(values.fatherWeight),
  ]) {
    if (parentWeight !== undefined && !inRange(parentWeight, PARENT_LIMITS.weightKg)) {
      return t.parents.weightOutOfRange(
        asWeight(PARENT_LIMITS.weightKg.min),
        asWeight(PARENT_LIMITS.weightKg.max),
      );
    }
  }

  return null;
}

type PredictionFormProps = {
  /** Initial values, carried back from the results screen by "Edit inputs".
   *  Mirrors the web, which reads the same keys off the query string. */
  initial?: Partial<Record<keyof PredictRequest, string>>;
  initialChildId?: string;
  measurement?: ChildMeasurement;
};

export function PredictionForm({ initial, initialChildId, measurement }: PredictionFormProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const localeEthnicities = getLocalePredictionEthnicities(locale);
  const { units } = useUnits();
  const { isLoaded: authLoaded, isSignedIn } = useAuth();

  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [profilesStatus, setProfilesStatus] = useState<"loading" | "ready" | "error">("loading");
  const [profilesAttempt, setProfilesAttempt] = useState(0);
  const [selectedChildId, setSelectedChildId] = useState(measurement?.childId ?? initialChildId ?? "");
  const [ageMode, setAgeMode] = useState<AgeMode>("years-months");
  const [dob, setDob] = useState<DobParts>(() => defaultDob());
  const [ethnicities, setEthnicities] = useState<string[]>([]);
  const [parentDefaults, setParentDefaults] = useState<ParentDefaults | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [values, setValues] = useState<Values>(() => ({
    sex: initial?.sex ?? DEFAULTS.sex,
    // current_age_years is what travels in the params and in every stored
    // prediction, so the split fields are seeded back out of it.
    ageYears: initial?.current_age_years
      ? String(ageBreakdownFromYears(Number(initial.current_age_years)).years)
      : DEFAULTS.age_years,
    ageMonths: initial?.current_age_years
      ? String(ageBreakdownFromYears(Number(initial.current_age_years)).months)
      : DEFAULTS.age_months,
    heightCm: measurement ? String(measurement.heightCm) : initial?.height_cm ?? DEFAULTS.height_cm,
    weightKg: measurement ? "" : initial?.weight_kg ?? DEFAULTS.weight_kg,
    motherHeight: initial?.mother_height_cm ?? "",
    fatherHeight: initial?.father_height_cm ?? "",
    motherWeight: initial?.mother_weight_kg ?? "",
    fatherWeight: initial?.father_weight_kg ?? "",
  }));

  const set = <K extends keyof Values>(key: K) => (value: Values[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const selectedChild = useMemo(
    () => children.find((child) => child.id === selectedChildId) ?? null,
    [children, selectedChildId],
  );
  const profileLocked = selectedChild !== null;

  const usingAccountDefaults =
    parentDefaults !== null && !isParentDefaultsEmpty(parentDefaults);

  /**
   * Refetched every time the form comes back into view, not once. This screen
   * is the root of the stack and stays mounted underneath everything else, so a
   * child added on the Children screen, or details saved during onboarding or on
   * Account, would otherwise never reach it until the app restarted. Unchanged
   * data is not re-set: a fresh object would re-run the effects below and wipe
   * edits already typed into the form.
   */
  useFocusEffect(
    useCallback(() => {
      if (!authLoaded || !isSignedIn) return;
      let cancelled = false;
      const keepIfSame = <T,>(next: T) => (prev: T) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      setProfilesStatus("loading");
      fetchChildren({ requireAuth: true })
        .then((rows) => {
          if (cancelled) return;
          setChildren(keepIfSame(rows));
          setSelectedChildId((id) => rows.some((child) => child.id === id) ? id : "");
          setProfilesStatus("ready");
        })
        .catch(() => {
          if (!cancelled) setProfilesStatus("error");
        });
      fetchParentDefaults()
        .then((d) => !cancelled && setParentDefaults(keepIfSame<ParentDefaults | null>(d)))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [authLoaded, isSignedIn, profilesAttempt]),
  );

  useEffect(() => {
    if (initialChildId && isSignedIn) setSelectedChildId(initialChildId);
  }, [initialChildId, isSignedIn]);

  // Signing out empties what a signed-in user had loaded.
  useEffect(() => {
    if (authLoaded && !isSignedIn) {
      setChildren([]);
      setSelectedChildId("");
      setParentDefaults(null);
    }
  }, [authLoaded, isSignedIn]);

  /**
   * Seeds the parent fields from the account once the defaults arrive.
   *
   * Only fills what is still blank, so a value carried in from the results
   * screen or already typed is never overwritten. Runs once per defaults load
   * rather than on every keystroke, which is what lets a user clear a field and
   * have it stay clear.
   */
  useEffect(() => {
    if (!parentDefaults) return;
    setValues((prev) => ({
      ...prev,
      motherHeight: prev.motherHeight || toField(parentDefaults.motherHeightCm),
      fatherHeight: prev.fatherHeight || toField(parentDefaults.fatherHeightCm),
      motherWeight: prev.motherWeight || toField(parentDefaults.motherWeightKg),
      fatherWeight: prev.fatherWeight || toField(parentDefaults.fatherWeightKg),
    }));
    // Same rule for the family's ethnicities: fill only an empty selection.
    setEthnicities((prev) => (prev.length > 0 ? prev : parentDefaults.ethnicities));
  }, [parentDefaults]);

  useEffect(() => {
    if (!selectedChild) return;

    // The child's own parent heights win where set, because those fields exist
    // for the families the account default does not describe. Where the child
    // has none, the account value fills in rather than blanking a field the user
    // already answered once at sign-up.
    const parents = resolveParentHeights(selectedChild, parentDefaults);
    setValues((prev) => ({
      ...prev,
      sex: String(selectedChild.sex),
      motherHeight: toField(parents.motherHeightCm),
      fatherHeight: toField(parents.fatherHeightCm),
    }));
    setEthnicities(resolveEthnicities(selectedChild, parentDefaults));
  }, [selectedChild, parentDefaults]);

  const dobIso = dobToIso(dob);
  const dobIsUsable = ageMode === "dob" && isValidDateOfBirth(dobIso);

  /**
   * The single age the rest of the form reads, in the decimal years the API
   * takes. Derived from whichever mode is active — or from the profile, which
   * outranks both — so there is no second copy to keep in step.
   */
  const currentAge = profileLocked && selectedChild
    ? ageYearsFromDateOfBirth(selectedChild.dateOfBirth, measurement?.measuredOn)
    : dobIsUsable
      ? ageYearsFromDateOfBirth(dobIso)
      : ageYearsFromYearsMonths({
          years: toNumber(values.ageYears) ?? 0,
          months: toNumber(values.ageMonths) ?? 0,
        });

  const ageBreakdown = dobIsUsable
    ? ageBreakdownFromDateOfBirth(dobIso)
    : {
        years: toNumber(values.ageYears) ?? 0,
        months: toNumber(values.ageMonths) ?? 0,
      };


  const bmi = useMemo(() => {
    const height = toNumber(values.heightCm);
    const weight = toNumber(values.weightKg);
    if (!height || weight === undefined) return null;
    return calculateBmi(weight, height);
  }, [values.heightCm, values.weightKg]);

  function toggleEthnicity(value: EthnicityValue) {
    setEthnicities((prev) =>
      prev.includes(value)
        ? prev.filter((entry) => entry !== value)
        : [...prev, value],
    );
  }

  async function handleSubmit() {
    if (measurement && !selectedChild) return;
    if (measurement && currentAge > MAX_MODEL_CURRENT_AGE) {
      setError(t.form.ageTooOld(MAX_MODEL_CURRENT_AGE));
      return;
    }
    const problem = validate(
      values,
      { mode: ageMode, dobIso, currentAge },
      profileLocked,
      t,
      units,
    );
    if (problem) {
      setError(problem);
      return;
    }

    setLoading(true);
    setError(null);

    const motherHeightCm = toNumber(values.motherHeight);
    const fatherHeightCm = toNumber(values.fatherHeight);

    const inputs: PredictRequest = {
      sex: profileLocked && selectedChild ? selectedChild.sex : Number(values.sex),
      height_cm: toNumber(values.heightCm)!,
      weight_kg: toNumber(values.weightKg)!,
      current_age_years: currentAge,
      target_age_years: ADULT_PREDICTION_AGE,
      mother_height_cm: motherHeightCm,
      father_height_cm: fatherHeightCm,
      // Read by the LLM predictor only — the SVR model has no parental features.
      mother_weight_kg: toNumber(values.motherWeight),
      father_weight_kg: toNumber(values.fatherWeight),
      ethnicities: localeEthnicities ?? (ethnicities.length > 0 ? ethnicities : undefined),
    };

    try {
      if (selectedChildId && selectedChild) {
        const profileChanged =
          (motherHeightCm != null &&
            fatherHeightCm != null &&
            (selectedChild.motherHeightCm !== motherHeightCm ||
              selectedChild.fatherHeightCm !== fatherHeightCm)) ||
          (!localeEthnicities &&
            JSON.stringify(selectedChild.ethnicities) !== JSON.stringify(ethnicities));

        if (profileChanged) {
          try {
            const updated = await updateChild(selectedChildId, {
              ...(motherHeightCm != null &&
                fatherHeightCm != null && { motherHeightCm, fatherHeightCm }),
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
        childId: selectedChild?.id ?? null,
        measurementId: measurement?.id,
      });

      // No params: the session store carries the whole result across, which the
      // web cannot rely on because its results page is also reachable by URL.
      router.push("/results");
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
    values.motherHeight && [t.units.mothersHeightGroupLabel, formatHeight(Number(values.motherHeight), units, t)].join(" "),
    values.fatherHeight && [t.units.fathersHeightGroupLabel, formatHeight(Number(values.fatherHeight), units, t)].join(" "),
  ].filter(Boolean).join(" · ");

  return (
    <>
      <Section title={t.form.aboutYourChild}>
        {isSignedIn && children.length > 0 && !measurement ? (
          <Field label={t.form.selectChild}>
            {() => (
              <Select
                presentation="inline"
                value={selectedChildId}
                onChange={setSelectedChildId}
                accessibilityLabel={t.form.selectChild}
                options={[
                  { value: "", label: t.form.enterManually },
                  ...children.map((child) => ({
                    value: child.id,
                    label: child.displayName,
                  })),
                ]}
              />
            )}
          </Field>
        ) : null}
        {isSignedIn && profilesStatus === "loading" && children.length === 0 ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>{t.common.loading}</Text>
        ) : null}
        {isSignedIn && profilesStatus === "error" ? (
          <View style={styles.stack}>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>{t.children.failedToLoad}</Text>
            <Button variant="secondary" onPress={() => setProfilesAttempt((value) => value + 1)}>
              {t.form.retryProfiles}
            </Button>
          </View>
        ) : null}
        {profileLocked && selectedChild ? (
          <View style={styles.lockedChild}>
            <Text style={styles.lockedName}>{selectedChild.displayName}</Text>
            <Text style={styles.lockedMeta}>
              {selectedChild.sex === 1 ? t.common.male : t.common.female}
              {" · "}
              {t.form.bornAndAge(
                formatDateOfBirth(selectedChild.dateOfBirth, locale),
                t.common.ageYearsMonths(
                  ageBreakdownFromDateOfBirth(selectedChild.dateOfBirth, measurement?.measuredOn).years,
                  ageBreakdownFromDateOfBirth(selectedChild.dateOfBirth, measurement?.measuredOn).months,
                ),
              )}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.stack}>
              <Text style={styles.fieldLabel}>{t.form.sex}</Text>
              <SegmentedControl
                label={t.form.sex}
                value={values.sex}
                onChange={set("sex")}
                options={[
                  { value: "1", label: t.common.male },
                  { value: "2", label: t.common.female },
                ]}
              />
            </View>

            <View style={styles.stack}>
              <Text style={styles.fieldLabel}>{t.form.ageEntryLabel}</Text>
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
            </View>

            {ageMode === "dob" ? (
              <DateOfBirthField
                value={dob}
                onChange={setDob}
                label={t.form.dateOfBirthLabel}
                hint={`${t.form.dateOfBirthHint} ${t.form.currentAgeHint(MAX_MODEL_CURRENT_AGE)}`}
                error={dobIsUsable && currentAge > MAX_MODEL_CURRENT_AGE ? t.form.ageTooOld(MAX_MODEL_CURRENT_AGE) : null}
              />
            ) : (
              // The hint sits under the pair, not on the Years field: as a
              // per-field hint it wraps and drops the Years input a row below
              // Months. Same reasoning as the web form.
              <View style={styles.stack}>
                <View style={styles.ageRow}>
                  <View style={styles.agePart}>
                    <Field label={t.form.currentAgeYearsPart}>
                      {() => (
                        <Select
                          accessibilityLabel={t.form.currentAgeYearsPart}
                          options={AGE_YEARS}
                          value={values.ageYears}
                          onChange={year => setValues(prev => ({
                            ...prev, ageYears: year,
                            ageMonths: Number(year) === MAX_MODEL_CURRENT_AGE ? "0" : prev.ageMonths,
                          }))}
                        />
                      )}
                    </Field>
                  </View>
                  <View style={styles.agePart}>
                    <Field label={t.form.currentAgeMonthsPart}>
                      {() => (
                        <Select
                          accessibilityLabel={t.form.currentAgeMonthsPart}
                          options={Number(values.ageYears) >= MAX_MODEL_CURRENT_AGE ? AGE_MONTHS.slice(0, 1) : AGE_MONTHS}
                          value={values.ageMonths}
                          onChange={set("ageMonths")}
                        />
                      )}
                    </Field>
                  </View>
                </View>
                <Text style={styles.ageHint}>
                  {t.form.currentAgeHint(MAX_MODEL_CURRENT_AGE)}
                </Text>
              </View>
            )}

            {/* Only in date mode, where the resulting age is otherwise
                invisible. In age mode it would just read back the two fields
                above it. */}
            {dobIsUsable ? (
              <Text style={styles.ageHint}>
                {t.form.ageResolved(
                  t.common.ageYearsMonths(
                    ageBreakdown.years,
                    ageBreakdown.months,
                  ),
                )}
              </Text>
            ) : null}
          </>
        )}

        {profileLocked ? (
          <Text style={styles.muted}>{t.form.childAgeNotSaved}</Text>
        ) : null}
      </Section>

      <Section title={t.form.currentMeasurements}>
        {measurement ? <Text style={styles.muted}>
          {t.measurements.predictionSource(formatMeasurementDate(measurement.measuredOn, locale))}
        </Text> : null}
        {measurement ? <Text style={styles.muted}>
          {t.units.heightGroupLabel} · {formatHeight(measurement.heightCm, units, t)}
        </Text> : <HeightField
          valueCm={values.heightCm}
          onChangeCm={set("heightCm")}
          units={units}
          t={t}
          metricLabel={t.units.heightLabel}
          groupLabel={t.units.heightGroupLabel}
        />}
        <WeightField
          valueKg={values.weightKg}
          onChangeKg={set("weightKg")}
          units={units}
          t={t}
          label={t.units.weightLabel}
        />
        <View style={styles.bmiRow}>
          <Text style={styles.bmiLabel}>{t.form.bmi}</Text>
          <Text style={styles.bmiValue}>{bmi === null ? "—" : bmi.toFixed(1)}</Text>
        </View>
      </Section>

      {error ? (
        <Card tone="muted" padding="sm">
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        </Card>
      ) : null}

      <Button size="lg" fullWidth loading={loading} disabled={Boolean(measurement && !selectedChild)} onPress={handleSubmit}>
        {loading ? t.form.calculating : t.form.submit}
      </Button>

      <Button variant="secondary" onPress={() => setDetailsOpen(open => !open)}>
        {t.form.optionalDetails(detailsOpen)}
      </Button>
      {parentHeightSummary ? <Text style={styles.ageHint}>{parentHeightSummary}</Text> : null}
      {detailsOpen && <>
      <Section
        title={t.form.parentsLegend}
        description={[
          t.form.parentHeightsHelp,
          profileLocked
            ? selectedChild?.motherHeightCm != null
              ? t.form.parentHeightsAutoFilled
              : t.form.parentHeightsWillSave
            : null,
          // Says where the numbers came from, so a prefilled field does not look
          // like something the user typed and forgot.
          usingAccountDefaults ? t.form.parentsFromAccount : null,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <HeightField
          limits={PARENT_LIMITS.heightCm}
          valueCm={values.motherHeight}
          onChangeCm={set("motherHeight")}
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
          valueCm={values.fatherHeight}
          onChangeCm={set("fatherHeight")}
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
          valueKg={values.motherWeight}
          onChangeKg={set("motherWeight")}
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
          valueKg={values.fatherWeight}
          onChangeKg={set("fatherWeight")}
          units={units}
          t={t}
          label={t.units.fathersWeightLabel}
          hint={t.form.parentWeightHelp}
          placeholder={t.common.egPlaceholder(
            units === "imperial" ? "181" : "82",
          )}
        />
      </Section>

      {!localeEthnicities && (
        <Section
          title={t.form.ethnicityLegend}
          description={
            profileLocked
              ? `${t.form.ethnicityHelp} ${t.form.ethnicityWillSave}`
              : t.form.ethnicityHelp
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

      <Text style={styles.disclaimer}>{t.common.disclaimer}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.space[1] + 2 },
  fieldLabel: {
    fontSize: fontSize.sm,
    fontWeight: "500",
    color: theme.semantic.textPrimary,
  },
  lockedChild: {
    gap: theme.space[1],
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.primary[50],
    paddingHorizontal: theme.space[4],
    paddingVertical: theme.space[3],
  },
  lockedName: {
    fontSize: fontSize.sm,
    fontWeight: "600",
    color: theme.color.primary[800],
  },
  lockedMeta: { fontSize: fontSize.xs, color: theme.color.primary[700] },
  bmiRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: theme.space[2],
    borderTopWidth: 1,
    borderTopColor: theme.semantic.border,
    paddingTop: theme.space[3],
  },
  bmiLabel: {
    fontSize: fontSize.xs,
    fontWeight: "500",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: theme.semantic.textSecondary,
  },
  bmiValue: {
    fontSize: fontSize.lg,
    fontWeight: "600",
    color: theme.semantic.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  ageRow: { flexDirection: "row", gap: theme.space[3] },
  agePart: { flex: 1 },
  ageHint: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: theme.semantic.textSecondary,
  },
  dobRow: { flexDirection: "row", gap: theme.space[2] },
  // The year is four digits against two, so it gets the extra width.
  dobYear: { flex: 1.4 },
  dobPart: { flex: 1 },
  muted: { fontSize: fontSize.xs, color: theme.semantic.textMuted },
  error: { fontSize: fontSize.sm, color: theme.color.danger[700] },
  disclaimer: {
    fontSize: fontSize.xs,
    textAlign: "center",
    color: theme.semantic.textMuted,
  },
});
