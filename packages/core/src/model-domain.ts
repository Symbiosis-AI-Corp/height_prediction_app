/**
 * The range of inputs the ML model can answer honestly.
 *
 * Lives in core, not in the web app's server code, for two reasons: the numbers
 * are pure domain facts that the native form needs in order to avoid offering
 * values the server will reject, and the module that enforces them server-side
 * also reads PREDICTION_API_TOKEN — importing that into a client component would
 * ship credential-handling code to the browser.
 */

/**
 * Maximum supported age for a new prediction, in years.
 * The former age-15 cap came from svr-v1. The current gbm-v1 model was
 * evaluated at age 16, although evidence near the upper limit is limited.
 * See docs/model-retraining.md.
 */
export const MAX_MODEL_CURRENT_AGE = 16;

/** Target for new adult-height predictions, where the growth reference ends. */
export const ADULT_PREDICTION_AGE = 20;

/** Keep accepting age 21 from older app builds and existing result links. */
export const MAX_TARGET_AGE = 21;

/**
 * Plausible ranges for a child's own measurements.
 *
 * The web got these for free from `<input type="number" min max>`. React Native
 * has no such thing — a TextInput accepts any string — so the bounds have to
 * live where both platforms can read them rather than as literals in one form's
 * markup. Like PARENT_LIMITS, they are deliberately wide: the point is to catch
 * a unit mix-up or a stray digit, not to police an unusual child.
 */
export const CHILD_LIMITS = {
  heightCm: { min: 40, max: 220 },
  weightKg: { min: 2, max: 150 },
} as const;

/** True when the ML model can be asked about a child of this age. */
export function isWithinModelDomain(currentAgeYears: number): boolean {
  return currentAgeYears <= MAX_MODEL_CURRENT_AGE;
}
