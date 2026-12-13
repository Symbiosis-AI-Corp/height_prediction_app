import { formatAgeYears } from "../age";
import type { Locale } from "./config";

/** Percentiles read as "N in 100", clamped so the tails never say 0 or 100. */
function clampPercentile(p: number): number {
  return Math.min(99, Math.max(1, Math.round(p)));
}

/**
 * English is the source of truth. `Dictionary` is derived from it, so every
 * other locale must supply every key with a matching signature or the build
 * fails. Strings that interpolate values are functions rather than templates
 * with placeholders, which keeps the substitution type-checked and lets each
 * language put the values where its grammar needs them.
 */
const en = {
  common: {
    appName: "Heightmaxxing AI",
    loading: "Loading…",
    cancel: "Cancel",
    edit: "Edit",
    delete: "Delete",
    view: "View",
    male: "Male",
    female: "Female",
    /** Lowercased inside prose, e.g. "a 5-year-old male measuring …". The
     *  explicit `string` return keeps this assignable across locales, which
     *  inference would otherwise narrow to the English literals. */
    sexNoun: (sex: number): string => (sex === 1 ? "male" : "female"),
    disclaimer: "For informational purposes only. Not medical advice.",
    years: (n: number) => `${formatAgeYears(n)} years`,
    /** Compact because it appears inline in chips and list rows. Months are
     *  dropped at a whole number of years rather than rendered as "0m". */
    ageYearsMonths: (years: number, months: number): string =>
      months === 0 ? `${years}y` : `${years}y ${months}m`,
    /** Joins inline lists; Chinese uses the ideographic comma. */
    listSeparator: ", ",
    egPlaceholder: (value: string) => `e.g. ${value}`,
  },

  header: {
    myChildren: "My children",
    myHistory: "My history",
    guestMode: "Guest mode",
    signIn: "Sign in",
    signUp: "Sign up",
    languageLabel: "Language",
    /** The gear menu holding language and units, with room for more. */
    settings: "Settings",
    settingsDone: "Done",
    /** The phone-width overflow menu holding the page links. */
    menu: "Menu",
  },

  /**
   * Unit words and the shapes that combine them with a number.
   *
   * Here rather than in units.ts because they are prose: Chinese writes a
   * height as "5 英尺 9 英寸", and a formatter that hardcoded `${feet}'${inches}"`
   * would leave that untranslatable.
   */
  units: {
    cm: "cm",
    kg: "kg",
    in: "in",
    ft: "ft",
    lb: "lb",
    heightImperial: (feet: number, inches: number) => `${feet}'${inches}"`,
    /** Field labels. The metric height is one field; the imperial one is two,
     *  so it takes a group label and two part labels instead. */
    heightLabel: (unit: string) => `Height (${unit})`,
    heightGroupLabel: "Height",
    heightFeetPart: "Feet",
    heightInchesPart: "Inches",
    weightLabel: (unit: string) => `Weight (${unit})`,
    mothersHeightLabel: (unit: string) => `Mother's height (${unit})`,
    fathersHeightLabel: (unit: string) => `Father's height (${unit})`,
    mothersHeightGroupLabel: "Mother's height",
    fathersHeightGroupLabel: "Father's height",
    mothersWeightLabel: (unit: string) => `Mother's weight (${unit})`,
    fathersWeightLabel: (unit: string) => `Father's weight (${unit})`,
    /** The header toggle. */
    settingLabel: "Units",
    metric: "Metric",
    imperial: "Imperial",
  },

  /**
   * The native apps build their own sign-in screens on Clerk's hooks, so unlike
   * the web — where Clerk's prebuilt components ship their own copy — these
   * strings have to exist here.
   */
  auth: {
    signInTitle: "Welcome back",
    signInSubtitle: "Sign in to save your predictions and keep a history for each child.",
    signUpTitle: "Create an account",
    signUpSubtitle: "Keep every prediction and follow each child's growth over time.",
    emailLabel: "Email",
    emailPlaceholder: "you@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "At least 8 characters",
    signInAction: "Sign in",
    continueWithGoogle: "Continue with Google",
    signUpAction: "Create account",
    verifyTitle: "Check your email",
    verifySubtitle: (email: string) => `Enter the code we sent to ${email}.`,
    codeLabel: "Verification code",
    codePlaceholder: "123456",
    verifyAction: "Verify email",
    resend: "Send a new code",
    resent: "New code sent",
    noAccountPrompt: "No account yet?",
    noAccountAction: "Create one",
    haveAccountPrompt: "Already have an account?",
    haveAccountAction: "Sign in",
    continueAsGuest: "Continue without an account",
    signOut: "Sign out",
    missingCredentials: "Enter your email and password.",
    missingCode: "Enter the code from your email.",
    signInFailed: "Could not sign you in. Check your details and try again.",
    signUpFailed: "Could not create your account.",
    verifyFailed: "That code was not accepted. Check it and try again.",
    /** Password reset, MFA and SSO are not built into the native flow yet. */
    unsupportedStep:
      "This account needs a step the app can't handle yet. Please sign in on the web to continue.",
    firstNameLabel: "First name",
    lastNameLabel: "Last name",
    namesRequired: "Enter a first and last name.",
    /**
     * Shown when Clerk's bot protection blocks native registration.
     * @clerk/clerk-expo ships no CAPTCHA widget, and SignUpCreateParams has no
     * field to pass a token through, so there is nothing the app can render to
     * satisfy it — the only paths are the browser or turning the setting off.
     */
    captchaBlockedTitle: "Finish signing up in your browser",
    captchaBlockedBody:
      "This account needs a security check that can't run inside the app. Create your account in the browser, then come back here and sign in.",
    continueInBrowser: "Open sign-up in browser",
    browserOpenFailed: "Could not open the browser.",
    returnToSignIn: "I've created my account — sign in",
  },

  form: {
    optionalDetails: (open: boolean): string => open ? "Hide parent details and ethnicity" : "Parent details and ethnicity (optional)",
    title: "Growth prediction",
    subtitle:
      "Enter your child's measurements for an ML prediction. Add parent heights to also get an LLM-based estimate.",
    guestNoticeLead: "Guest mode — predictions are not saved.",
    guestNoticeSignUp: "Sign up",
    guestNoticeTail: "to keep your history for each child.",
    signedInLead:
      "Signed in — select a child profile to auto-fill sex and age, or",
    signedInManage: "manage profiles",
    childProfileLegend: "Child profile",
    selectChild: "Select child",
    enterManually: "Enter details manually",
    noProfilesYet: "No profiles yet.",
    retryProfiles: "Reload child profiles",
    addAChild: "Add a child",
    toAutoFill: "to auto-fill the form.",
    aboutYourChild: "About your child",
    /** `age` arrives preformatted from common.ageYearsMonths — the caller knows
     *  the breakdown, and passing a number here would force this string to
     *  re-derive it. */
    bornAndAge: (date: string, age: string) => `Born ${date} · age ${age}`,
    sex: "Sex",

    ageEntryLabel: "How to enter age",
    ageModeYearsMonths: "Age",
    ageModeDateOfBirth: "Date of birth",
    currentAgeYears: "Current age (years)",
    currentAgeYearsPart: "Years",
    currentAgeMonthsPart: "Months",
    currentAgeHint: (maxAge: number) =>
      `Up to age ${maxAge}. Beyond that the model has too little data to be reliable.`,
    dateOfBirthLabel: "Date of birth",
    dateOfBirthHint: "Age is worked out from this date, to the month.",
    ageResolved: (age: string) => `That is ${age} today.`,
    dateOfBirthRequired:
      "Enter a date of birth, or switch to entering age directly.",
    dateOfBirthInvalid: "Enter a real date that is not in the future.",
    ageTooOld: (maxAge: number) =>
      `This child is over ${maxAge}, which is past what the model can predict from.`,
    monthsOutOfRange: "Months must be between 0 and 11.",
    childAgeNotSaved:
      "Age applies to this prediction only — it is not saved back to the profile.",
    currentMeasurements: "Current measurements",
    bmi: "BMI",
    parentsLegend: "Parents (optional)",
    parentHeightsLegend: "Parent heights (optional)",
    parentHeightsHelp:
      "Used for the LLM prediction only. Both heights are required if you fill one in.",
    parentHeightsAutoFilled:
      "Auto-filled from profile — edits are saved when you run a prediction.",
    parentHeightsWillSave:
      "Saved to the child profile when you run a prediction.",
    parentsFromAccount: "Filled in from your account.",
    parentsEditOnAccount: "Change them",
    parentWeightHelp: "Optional. Adds parental build to the LLM estimate.",
    ethnicityLegend: "Ethnicity (optional)",
    ethnicityHelp: "Select all that apply. Used for LLM predictions only.",
    ethnicityWillSave:
      "Saved to the child profile when you run a prediction.",
    predictionLegend: "Prediction",
    predictAtAgeYears: "Predict at age (years)",
    /** Native has no <input type="number">, so the bounds HTML enforced on the
     *  web are checked in code and reported with these. Age is not among them:
     *  the two entry modes have their own messages, shared with the web. */
    heightOutOfRange: (min: string, max: string) =>
      `Height must be between ${min} and ${max}.`,
    weightOutOfRange: (min: string, max: string) =>
      `Weight must be between ${min} and ${max}.`,
    targetAgeOutOfRange: (min: number, max: number) =>
      `Target age must be between ${min} and ${max} years.`,
    bothParentHeightsRequired:
      "Please enter both mother and father heights, or leave both blank.",
    llmFailed: "LLM prediction failed",
    somethingWentWrong: "Something went wrong",
    /** Shown for any 5xx from the prediction backend. Deliberately says what
     *  the user should do rather than what broke — the upstream's own message
     *  names internals and is not translated. */
    serviceUnavailable:
      "The prediction service is temporarily unavailable. Please try again in a few minutes.",
    calculating: "Calculating…",
    submit: "Get prediction",
  },

  childForm: {
    editTitle: "Edit child",
    addTitle: "Add child",
    subtitle: "Birth date and sex are used to auto-fill the prediction form.",
    profileLegend: "Profile",
    name: "Name",
    namePlaceholder: "e.g. Alex",
    /** Native has no `required` attribute to lean on. */
    nameRequired: "Enter a name for this child.",
    dateOfBirth: "Date of birth",
    ethnicityLabel: "Ethnicity (optional)",
    ethnicityHelp: "Select all that apply. Used for LLM predictions only.",
    parentHeightsLegend: "Parent heights (optional)",
    parentHeightsHelp:
      "Saved on the profile and auto-filled for LLM predictions.",
    parentHeightsOverrideHelp:
      "Leave blank to use the parent heights on your account. Fill these in only if they differ for this child.",
    accountDefaultPlaceholder: (value: string) => `${value} (from your account)`,
    bothParentHeightsRequired:
      "Please enter both parent heights, or leave both blank.",
    failedToLoad: "Failed to load child",
    failedToSave: "Failed to save",
    saving: "Saving…",
    saveChanges: "Save changes",
    addChild: "Add child",
  },

  children: {
    title: "My children",
    subtitle:
      "Manage child profiles. Selecting a profile on the prediction form auto-fills sex and age from their birth date.",
    addChild: "Add child",
    empty: "No child profiles yet.",
    emptyHelp:
      "Add a profile to track multiple children and auto-fill the prediction form.",
    confirmDelete:
      "Delete this child profile? Saved predictions will be kept.",
    failedToLoad: "Failed to load children",
    failedToDelete: "Failed to delete child",
    bornAndAge: (date: string, age: string) => `born ${date} · age ${age}`,
    parentsLabel: "Parents:",
    motherHeight: (height: string) => `mother ${height}`,
    fatherHeight: (height: string) => `father ${height}`,
    ethnicityLabel: (list: string) => `Ethnicity: ${list}`,
    predict: "Predict",
    growthEmpty: "Run a prediction for this child to start their growth chart.",
    /** Under the chart: where the points come from. */
    predictionChange: (age: string, previous: string, latest: string) =>
      `The height estimate at age ${age} changed from ${previous} to ${latest}.`,
    growthBasis: (count: number) =>
      `${count} ${count === 1 ? "measurement" : "measurements"} from saved predictions. The dashed lines run to the latest prediction.`,
  },

  measurements: {
    title: "Height measurements",
    child: "Child",
    empty: "No height measurements logged for this child yet.",
    addChild: "Add a child profile to log measurements.",
    date: "Measurement date",
    time: "Time of day (optional)",
    setting: "Measured at (optional)",
    unknown: "Not specified",
    times: { morning: "Morning", afternoon: "Afternoon", evening: "Evening" },
    settings: { home: "Home", clinic: "Doctor’s office", other: "Other" },
    save: "Log measurement",
    saveChanges: "Save changes",
    predict: "Predict from this measurement",
    predictionSource: (date: string) => `Using height measured on ${date}. Enter the child’s weight from around that date.`,
    predictionSourceFailed: "Couldn’t open this measurement. Go back to History and try again.",
    invalid: "Enter a valid height and a measurement date between birth and today.",
    failed: "Couldn’t update measurements. Try again.",
    loadFailed: "Couldn’t load measurements. Try again.",
    unavailable: "Height measurement logging is temporarily unavailable. Your saved predictions are still accessible below.",
    retry: "Try again",
    confirmDelete: "Delete this height measurement?",
  },

  history: {
    title: "My predictions",
    chartSubject: "Child or individual prediction",
    chartPredictionDate: "Projection from",
    chartUnlinked: (date: string) => `Individual prediction · ${date}`,
    subtitle:
      "Saved predictions and measurements from your account. Predictions made while signed out aren’t saved here.",
    guestPredictions: "Guest predictions",
    loading: "Loading history…",
    failedToLoad: "Failed to load history",
    empty: "No saved predictions yet.",
    runPrediction: "Run a prediction",
    ageTransition: (from: number, to: number) =>
      `age ${formatAgeYears(from)} → ${formatAgeYears(to)}`,
    measuredHeight: (height: string) => `Measured: ${height}`,
    exportCsv: "Download this child’s history (CSV)",
    predictedHeight: (height: string) => `Predicted: ${height}`,
    llmValue: (height: string) => `LLM: ${height}`,
  },

  results: {
    eyebrow: "Prediction results",
    chart: {
      title: "Height over time",
      inspectWeb: "Hover, tap, or use the arrow keys to explore heights by age.",
      inspectMobile: "Tap the chart to explore heights by age.",
      observed: "Measured",
      predicted: "ML prediction",
      llmPredicted: "LLM prediction",
      /** The shaded 10th–90th percentile corridor from the growth reference. */
      typicalBand: "Typical range for age",
      ageAxis: "age (years)",
      heightAxis: (unit: string) => `height (${unit})`,
    },
    atAge: (age: number) => `At age ${formatAgeYears(age)}`,
    adultHeightHeadline: (height: string) => `The predicted adult height is ${height}`,
    basedOn: (age: number, sexNoun: string, height: string, weight: string) =>
      `Based on a ${formatAgeYears(age)}-year-old ${sexNoun} measuring ${height} and ${weight}.`,
    savedToAccount: "Saved to your account",
    viewHistory: "View history",
    mlModel: "ML model",
    predictedHeight: "Predicted height",
    predictedWeight: "Predicted weight",
    predictedBmi: "Predicted BMI",
    modelLabel: (model: string) => `Model: ${model}`,
    /** The calibrated range beside a prediction. `confidence` arrives as a
     *  fraction from the model and is rendered as a percentage here. */
    predictedRange: (low: string, high: string) => `${low} – ${high}`,
    predictedRangeLabel: (confidence: number) =>
      `${Math.round(confidence * 100)}% likely range`,
    llmPrediction: "LLM prediction",
    llmLoading: "Preparing the AI estimate…",
    midParental: (height: string, model: string) =>
      `Mid-parental height: ${height} · Model: ${model}`,
    llmUnavailable: "LLM prediction unavailable",
    /** How the current height compares with peers of the same age and sex.
     *  None of the three bands is a finding — see StatureBand in api.ts. */
    statureLabel: "Height for age",
    stature: {
      below_average: "Below average",
      average: "Average",
      above_average: "Above average",
    },
    statureCaveat:
      "Compared with other children the same age and sex. Healthy children vary widely.",
    /** The height-for-age card: where the child sits against the CDC growth
     *  reference now, and where the prediction would put them at the target
     *  age. Percentiles here are computed from LMS tables, not LLM-judged —
     *  see stature-reference.ts. */
    heightForAge: {
      heading: "Height for age",
      nowColumn: (age: number) => `Now, at age ${formatAgeYears(age)}`,
      futureColumn: (age: number) =>
        `Predicted, at age ${formatAgeYears(age)}`,
      /** Clamped at the edges: past the 1st or 99th the rounded number stops
       *  meaning anything, and false precision alarms parents. */
      percentile: (p: number): string => {
        const rounded = Math.round(p);
        if (rounded < 1) return "Below the 1st percentile";
        if (rounded > 99) return "Above the 99th percentile";
        const tens = rounded % 100;
        const ones = rounded % 10;
        const suffix =
          tens >= 11 && tens <= 13
            ? "th"
            : ones === 1
              ? "st"
              : ones === 2
                ? "nd"
                : ones === 3
                  ? "rd"
                  : "th";
        return `${rounded}${suffix} percentile`;
      },
      percentileMeaning: (p: number): string => {
        const rounded = Math.min(99, Math.max(1, Math.round(p)));
        return `Taller than about ${rounded} in 100 peers`;
      },
      taller: (delta: string) => `${delta} taller than average`,
      shorter: (delta: string) => `${delta} shorter than average`,
      nearAverage: "Right around average",
      typicalRange: (low: string, high: string) => `Typical: ${low} – ${high}`,
      basis:
        "“Typical” is the middle 80% (10th–90th percentile) of the CDC growth reference for the same age and sex. Healthy children vary widely, and sitting outside the typical range is not by itself a problem.",
      futureBasis:
        "The predicted column reads the ML model's height estimate against the reference at that age.",
    },
    guidanceHeading: "Suggestions",
    guidanceDisclaimer:
      "General information only. Speak to your pediatrician about any concerns.",
    /** Only shown if the model returns no reasoning text at all. */
    llmFallbackReasoning:
      "Estimate based on child measurements and parent heights.",
    addParentHeightsHint:
      "Add parent heights on the form to get a separate LLM-based height prediction.",
    inputsUsed: "Inputs used",
    sex: "Sex",
    currentAge: "Current age",
    height: "Height",
    weight: "Weight",
    currentBmi: "Current BMI",
    targetAge: "Target age",
    motherHeight: "Mother height",
    fatherHeight: "Father height",
    editInputs: "Edit inputs",
    newPrediction: "New prediction",
    loading: "Loading results…",
    couldNotLoad: "Could not load results",
    backToForm: "Back to form",
    noResults: "No results yet",
    noResultsHelp: "Submit the prediction form first to see results here.",
    goToForm: "Go to form",
    savedNotFound: "Saved prediction not found",
    failedToLoadPrediction: "Failed to load prediction",
    predictionFailed: "Prediction failed",
  },

  account: {
    title: "Account",
    subtitle: "Manage your account and data.",
    dangerHeading: "Delete account",
    dangerBody:
      "This permanently deletes your account, every child profile, and every saved prediction. It cannot be undone.",
    /** Typed by the user to confirm. Localised so the prompt matches the UI. */
    confirmWord: "DELETE",
    confirmPrompt: (word: string) => `Type ${word} to confirm`,
    confirmPlaceholder: "DELETE",
    deleteButton: "Delete my account",
    deleting: "Deleting…",
    failed: "Could not delete your account",
  },

  footer: {
    support: "Support",
    privacy: "Privacy policy",
    terms: "Terms of use",
  },

  /**
   * The privacy policy and terms pages. Written from what the app actually
   * does — the service list, the guest-mode flag, deletion — so keep them in
   * step with the code: a policy that promises less than the app collects is a
   * compliance failure, and one that promises more scares people for nothing.
   * The App Store listing's privacy answers derive from the same facts (see
   * docs/ios-release.md in the repo).
   */
  legal: {
    lastUpdated: (date: string) => `Last updated: ${date}`,
    contactIntro: "Questions about any of this can go to",
    privacy: {
      title: "Privacy policy",
      intro:
        "Heightmaxxing AI estimates a child's future height, weight, and BMI from measurements you enter. This policy explains how we use information for predictions and accounts, how advertising on the website works, and how to delete your saved data.",
      sections: [
        {
          heading: "Information you provide",
          paragraphs: [
            "An account holds your email address, managed by our sign-in provider. Signing up is optional — predictions work without one.",
            "To make and save predictions you may enter: a child's name, sex, date of birth or age, height and weight measurements, and optionally their ethnicity; and the parents' heights and optionally weights. Predictions generated from these inputs are saved to your account alongside them.",
            "If you log a height in History, we save the height, measurement date, and any time of day or measurement setting you enter with the child's profile.",
          ],
        },
        {
          heading: "Guest mode",
          paragraphs: [
            "Without an account, predictions run without being saved to any profile, and we never ask for a name or date of birth. The service can be configured to record anonymized prediction inputs and results for model improvement — never names, account references, IP addresses, or device identifiers. This recording is switched off unless we say otherwise here.",
          ],
        },
        {
          heading: "How information is used",
          paragraphs: [
            "We use child profiles, measurements, and prediction inputs to calculate estimates, show your history, and run your account. We do not send those records to Google AdSense or use them to target website ads.",
          ],
        },
        {
          heading: "Website advertising and cookies",
          paragraphs: [
            "The Home and Support pages use Google AdSense. When the ad script loads, Google and participating ad providers may receive information such as your IP address, browser or device information, and interactions with ads. They may use cookies or similar technologies to serve and measure ads and prevent fraud.",
            "Google and its advertising partners may use advertising cookies to show personalized ads based on past visits to this or other websites, depending on your settings and consent choices. You can turn off personalized ads in Google’s ad settings, manage some participating providers through YourAdChoices, and manage cookies through your browser.",
          ],
          links: [
            { label: "Google’s ad settings", href: "https://myadcenter.google.com/" },
            { label: "How Google uses information from sites that use its services", href: "https://policies.google.com/technologies/partner-sites" },
            { label: "YourAdChoices", href: "https://optout.aboutads.info/" },
          ],
        },
        {
          heading: "Services that process data on our behalf",
          paragraphs: [
            "Like most apps, we run on infrastructure operated by others, each receiving only what its job needs:",
          ],
          bullets: [
            "Clerk — sign-in and account management (your email address).",
            "Supabase — the database holding profiles and saved predictions.",
            "Vercel — hosting for the app and its API.",
            "Google Cloud — runs the ML growth model; it receives measurements only, never names or account details.",
            "OpenAI — generates the LLM-based estimates and explanations; it receives measurements, parent heights, and ethnicity where provided, never names or account details.",
          ],
        },
        {
          heading: "Children's privacy",
          paragraphs: [
            "The service is for parents and guardians, who enter information about their own children. It is not directed at children, and accounts are for adults. A child's information exists in the service only because an account holder entered it, and the account holder can delete it at any time.",
          ],
        },
        {
          heading: "Retention and deletion",
          paragraphs: [
            "Saved data is kept while your account exists. Deleting your account (Account → Delete) permanently removes the account, every child profile, and every saved prediction. This is immediate and cannot be undone.",
          ],
        },
        {
          heading: "Security",
          paragraphs: [
            "Data moves over encrypted connections and is held by the providers above under access controls. No system is perfectly secure, which is one more reason we collect little.",
          ],
        },
        {
          heading: "Changes",
          paragraphs: [
            "If this policy changes, the date above changes with it. Material changes to what is collected would be announced in the app, not slipped into this page.",
          ],
        },
      ],
    },
    terms: {
      title: "Terms of use",
      intro:
        "These terms cover the Heightmaxxing AI website and app. They are short because the service is simple: you enter measurements, it estimates growth.",
      sections: [
        {
          heading: "Not medical advice",
          paragraphs: [
            "Everything the service produces is an informational estimate for education and curiosity. It is not medical advice, diagnosis, or treatment, and it is no substitute for a pediatrician. If you have any concern about a child's growth, talk to a clinician — not an app.",
          ],
        },
        {
          heading: "Estimates, not promises",
          paragraphs: [
            "Predictions are statistical. Healthy children vary enormously, models carry error, and no number here is a guarantee of anything. The service is provided as-is, without warranties, and we are not liable for decisions made on the basis of an estimate.",
          ],
        },
        {
          heading: "Your account",
          paragraphs: [
            "Accounts are for adults — parents and guardians entering information about their own children. You are responsible for what you enter and for keeping your sign-in to yourself. You can delete your account, and everything in it, at any time.",
          ],
        },
        {
          heading: "Fair use",
          paragraphs: [
            "Do not abuse the service: no scraping, no probing for other people's data, no using it for anything unlawful. We may suspend access that does.",
          ],
        },
        {
          heading: "Changes",
          paragraphs: [
            "The service and these terms may change; the date above tracks the terms. Continuing to use the service after a change means accepting it.",
          ],
        },
      ],
    },
  },

  /**
   * The newborn / not-yet-born page. A separate estimate from a separate
   * method: parental height, not the growth model, which cannot answer this.
   */
  birth: {
    navLabel: "Baby",
    title: "My baby's adult height",
    subtitle:
      "Estimate how tall a newborn — or a baby not yet born — is likely to be as an adult, from the parents' heights.",
    statusLegend: "Is the baby born?",
    statusBorn: "Born",
    statusExpecting: "Not yet born",
    babyLegend: "About the baby",
    sexHint: "Boys and girls differ by about 13 cm as adults, so this is needed.",
    measurementsLegend: "Birth measurements (optional)",
    lengthLabel: (unit: string) => `Birth length (${unit})`,
    weightLabel: (unit: string) => `Birth weight (${unit})`,
    /** Said plainly, because collecting a field and then barely using it is
     *  worse than not collecting it. */
    measurementsHelp:
      "Recorded with the estimate. Birth size barely predicts adult height — the parents' heights carry almost all of it.",
    expectingHelp:
      "Without the baby there is nothing to measure, so the estimate rests entirely on the parents.",
    parentsLegend: "Parents",
    parentsHelp: "Both heights are required — they are what this estimate is built from.",
    /** Same picker as the main form, but the promise is narrower: here it can
     *  only colour the explanation, since the number is a formula. */
    ethnicityHelp:
      "Select all that apply. Used only to add context to the explanation — the estimate itself comes from the parents' heights.",
    submit: "Estimate adult height",
    parentsRequired: "Enter both parents' heights.",
    lengthOutOfRange: (min: string, max: string) =>
      `Birth length must be between ${min} and ${max}.`,
    weightOutOfRange: (min: string, max: string) =>
      `Birth weight must be between ${min} and ${max}.`,
    resultTitle: "As an adult",
    predictedHeight: "Predicted adult height",
    methodLabel: "Mid-parental height (Tanner)",
    methodNote:
      "The parents' heights averaged, then adjusted for sex. It is the method a pediatrician uses for this question, and adult height is roughly 80% heritable — but it describes a range of outcomes, not a destiny.",
    recordedLabel: "Recorded at birth",
    startOver: "Start over",
    /** Shown instead of the growth chart, which needs measurements over time. */
    noChartNote:
      "No growth curve yet — that needs measurements taken over time. Come back once the baby has been measured.",
    /** The explanation card. It carries no number of its own — see
     *  BirthExplanation in birth-prediction.ts. */
    explanationTitle: "What this means",
    explaining: "Writing an explanation…",
    /** The percentile card. Computed from published references
     *  (birth-reference.ts), so it shows numbers, not the LLM's bands. */
    percentilesTitle: "Compared with others",
    adultColumn: "As an adult",
    lengthColumn: "Birth length",
    weightColumn: "Birth weight",
    adultMeaning: (p: number, sex: number) =>
      `Taller than about ${clampPercentile(p)} in 100 adult ${sex === 1 ? "men" : "women"}`,
    lengthMeaning: (p: number) =>
      `Longer than about ${clampPercentile(p)} in 100 newborns`,
    weightMeaning: (p: number) =>
      `Heavier than about ${clampPercentile(p)} in 100 newborns`,
    /** The term-baby caveat only appears when birth size is shown. */
    percentilesBasis:
      "Adult height is compared with the CDC reference for 20-year-olds of the same sex.",
    birthPercentilesBasis:
      "Birth size is compared with the WHO standard for full-term newborns of the same sex. A baby born early is naturally smaller, so its birth percentiles will read low.",
    explanationUnavailable: "Explanation unavailable",
  },
  /** The account-level parent measurements, shared by onboarding and account. */
  parents: {
    legend: "Parent details",
    accountHelp:
      "Used to fill in the prediction form. Adult height doesn't change, so this is asked once. All fields are optional.",
    optionalPlaceholder: "Optional",
    save: "Save",
    saving: "Saving…",
    saved: "Saved",
    failedToSave: "Could not save your details",
    heightOutOfRange: (min: string, max: string) =>
      `Height must be between ${min} and ${max}.`,
    weightOutOfRange: (min: string, max: string) =>
      `Weight must be between ${min} and ${max}.`,
    ethnicityLabel: "Family ethnicity (optional)",
    ethnicityHelp:
      "Select all that apply. Filled in on every prediction and used for the LLM estimate only.",
  },

  onboarding: {
    title: "A couple of details",
    subtitle:
      "Parent height and weight help with the LLM prediction. Enter them once and every prediction is pre-filled. You can skip this and add them later.",
    saveAndContinue: "Save and continue",
    skip: "Skip for now",
    editLater: "You can change these any time from your account page.",
  },

  ethnicity: {
    east_asian: "East Asian",
    south_asian: "South Asian",
    black_african: "Black / African",
    hispanic_latino: "Hispanic / Latino",
    mena: "Middle Eastern / North African",
    white_european: "White / European",
    indigenous: "Indigenous",
    mixed_other: "Mixed / Other",
  },

  metadata: {
    // The brand carries the tab and the store listing; searchable keywords go in
    // the description and, on the App Store, the subtitle field — not the name.
    title: "Heightmaxxing AI — Child growth tracker",
    description:
      "Track your child's growth and estimate their future height, weight, and BMI.",
    resultsTitle: "Results | Heightmaxxing AI",
    resultsDescription: "Estimated height, weight, and BMI at your target age",
  },

  tabs: {
    predict: "Predict",
    birth: "Birth",
    children: "Children",
    history: "History",
    account: "Account",
  },

  paywall: {
    title: "Go Premium",
    subtitle:
      "Unlock AI height insight, unlimited history, and multiple child profiles.",
    featureAi: "AI insight on every prediction",
    featureHistory: "Unlimited prediction history",
    featureChildren: "Multiple child profiles",
    cta: "Start Premium",
    restore: "Restore purchases",
    later: "Not now",
    active: "Premium active",
    freePlan: "Free plan",
    manage: "Manage subscription",
    upgrade: "Upgrade to Premium",
    lockedAi: "AI insight is a Premium feature.",
    lockedHistory: "You've reached the free history limit. Upgrade for unlimited history.",
    lockedChildren: "Free accounts include one child profile. Upgrade to add more.",
    restoring: "Restoring…",
    purchaseFailed: "Purchase could not be completed.",
    restoreFailed: "No purchases to restore.",
    restoreOk: "Purchases restored.",
  },
};

export type Dictionary = typeof en;

const zhCN: Dictionary = {
  common: {
    appName: "Heightmaxxing AI",
    loading: "加载中…",
    cancel: "取消",
    edit: "编辑",
    delete: "删除",
    view: "查看",
    male: "男",
    female: "女",
    sexNoun: (sex: number) => (sex === 1 ? "男孩" : "女孩"),
    disclaimer: "仅供参考，不构成医疗建议。",
    years: (n: number) => `${formatAgeYears(n)} 岁`,
    ageYearsMonths: (years: number, months: number): string =>
      months === 0 ? `${years} 岁` : `${years} 岁 ${months} 个月`,
    listSeparator: "、",
    egPlaceholder: (value: string) => `例如 ${value}`,
  },

  header: {
    myChildren: "我的孩子",
    myHistory: "历史记录",
    guestMode: "访客模式",
    signIn: "登录",
    signUp: "注册",
    languageLabel: "语言",
    settings: "设置",
    settingsDone: "完成",
    menu: "菜单",
  },

  units: {
    cm: "厘米",
    kg: "公斤",
    in: "英寸",
    ft: "英尺",
    lb: "磅",
    heightImperial: (feet: number, inches: number) =>
      inches === 0 ? `${feet} 英尺` : `${feet} 英尺 ${inches} 英寸`,
    heightLabel: (unit: string) => `身高（${unit}）`,
    heightGroupLabel: "身高",
    heightFeetPart: "英尺",
    heightInchesPart: "英寸",
    weightLabel: (unit: string) => `体重（${unit}）`,
    mothersHeightLabel: (unit: string) => `母亲身高（${unit}）`,
    fathersHeightLabel: (unit: string) => `父亲身高（${unit}）`,
    mothersHeightGroupLabel: "母亲身高",
    fathersHeightGroupLabel: "父亲身高",
    mothersWeightLabel: (unit: string) => `母亲体重（${unit}）`,
    fathersWeightLabel: (unit: string) => `父亲体重（${unit}）`,
    settingLabel: "单位",
    metric: "公制",
    imperial: "英制",
  },

  auth: {
    signInTitle: "欢迎回来",
    signInSubtitle: "登录后即可保存预测结果，并为每个孩子保留历史记录。",
    signUpTitle: "创建账户",
    signUpSubtitle: "保存每一次预测，持续记录孩子的成长。",
    emailLabel: "邮箱",
    emailPlaceholder: "you@example.com",
    passwordLabel: "密码",
    passwordPlaceholder: "至少 8 个字符",
    signInAction: "登录",
    continueWithGoogle: "使用 Google 账号继续",
    signUpAction: "创建账户",
    verifyTitle: "查收邮件",
    verifySubtitle: (email: string) => `请输入我们发送到 ${email} 的验证码。`,
    codeLabel: "验证码",
    codePlaceholder: "123456",
    verifyAction: "验证邮箱",
    resend: "重新发送验证码",
    resent: "验证码已重新发送",
    noAccountPrompt: "还没有账户？",
    noAccountAction: "立即注册",
    haveAccountPrompt: "已有账户？",
    haveAccountAction: "登录",
    continueAsGuest: "不登录，继续使用",
    signOut: "退出登录",
    missingCredentials: "请输入邮箱和密码。",
    missingCode: "请输入邮件中的验证码。",
    signInFailed: "登录失败。请检查信息后重试。",
    signUpFailed: "无法创建账户。",
    verifyFailed: "验证码无效。请检查后重试。",
    unsupportedStep: "该账户需要应用暂不支持的验证步骤。请在网页版登录。",
    firstNameLabel: "名字",
    lastNameLabel: "姓氏",
    namesRequired: "请填写名字和姓氏。",
    captchaBlockedTitle: "请在浏览器中完成注册",
    captchaBlockedBody:
      "此账户需要完成应用内无法进行的安全验证。请在浏览器中创建账户，然后返回这里登录。",
    continueInBrowser: "在浏览器中打开注册页",
    browserOpenFailed: "无法打开浏览器。",
    returnToSignIn: "我已创建账户——前往登录",
  },

  form: {
    optionalDetails: (open: boolean) => open ? "隐藏父母资料和族裔" : "父母资料和族裔（可选）",
    title: "成长预测",
    subtitle:
      "输入孩子的身体数据以获得机器学习预测。填写父母身高还可获得基于大语言模型的估算。",
    guestNoticeLead: "访客模式——预测结果不会保存。",
    guestNoticeSignUp: "注册",
    guestNoticeTail: "即可为每个孩子保存历史记录。",
    signedInLead: "已登录——选择孩子档案可自动填写性别和年龄，或",
    signedInManage: "管理档案",
    childProfileLegend: "孩子档案",
    selectChild: "选择孩子",
    enterManually: "手动输入信息",
    noProfilesYet: "还没有档案。",
    retryProfiles: "重新加载孩子档案",
    addAChild: "添加孩子",
    toAutoFill: "以自动填写表单。",
    aboutYourChild: "孩子信息",
    bornAndAge: (date: string, age: string) => `出生日期 ${date} · ${age}`,
    sex: "性别",

    ageEntryLabel: "年龄输入方式",
    ageModeYearsMonths: "年龄",
    ageModeDateOfBirth: "出生日期",
    currentAgeYears: "当前年龄（岁）",
    currentAgeYearsPart: "岁",
    currentAgeMonthsPart: "个月",
    currentAgeHint: (maxAge: number) =>
      `最大 ${maxAge} 岁。超过该年龄，模型的数据不足，结果不可靠。`,
    dateOfBirthLabel: "出生日期",
    dateOfBirthHint: "系统会根据该日期精确到月计算年龄。",
    ageResolved: (age: string) => `今天是 ${age}。`,
    dateOfBirthRequired: "请填写出生日期，或改为直接输入年龄。",
    dateOfBirthInvalid: "请输入真实且不晚于今天的日期。",
    ageTooOld: (maxAge: number) =>
      `该孩子已超过 ${maxAge} 岁，超出模型可预测的范围。`,
    monthsOutOfRange: "月份需在 0 至 11 之间。",
    childAgeNotSaved: "此处的年龄仅用于本次预测，不会保存到档案。",
    currentMeasurements: "当前身体数据",
    bmi: "BMI",
    parentsLegend: "父母信息（可选）",
    parentHeightsLegend: "父母身高（可选）",
    parentHeightsHelp:
      "仅用于大语言模型预测。填写其中一项身高时，两项都需填写。",
    parentHeightsAutoFilled: "已根据档案自动填写——运行预测时会保存修改。",
    parentHeightsWillSave: "运行预测时会保存到孩子档案。",
    parentsFromAccount: "已根据账户信息填写。",
    parentsEditOnAccount: "修改",
    parentWeightHelp: "可选。为大语言模型预测提供父母体型参考。",
    ethnicityLegend: "族裔（可选）",
    ethnicityHelp: "可多选。仅用于大语言模型预测。",
    ethnicityWillSave: "运行预测时会保存到孩子档案。",
    predictionLegend: "预测",
    predictAtAgeYears: "预测年龄（岁）",
    heightOutOfRange: (min: string, max: string) =>
      `身高需在 ${min} 至 ${max} 之间。`,
    weightOutOfRange: (min: string, max: string) =>
      `体重需在 ${min} 至 ${max} 之间。`,
    targetAgeOutOfRange: (min: number, max: number) =>
      `目标年龄需在 ${min} 至 ${max} 岁之间。`,
    bothParentHeightsRequired: "请同时填写父亲和母亲的身高，或两项都留空。",
    llmFailed: "大语言模型预测失败",
    somethingWentWrong: "出现错误",
    serviceUnavailable: "预测服务暂时不可用，请稍后再试。",
    calculating: "计算中…",
    submit: "获取预测",
  },

  childForm: {
    editTitle: "编辑孩子",
    addTitle: "添加孩子",
    subtitle: "出生日期和性别用于自动填写预测表单。",
    profileLegend: "档案",
    name: "姓名",
    namePlaceholder: "例如：小明",
    nameRequired: "请填写孩子的姓名。",
    dateOfBirth: "出生日期",
    ethnicityLabel: "族裔（可选）",
    ethnicityHelp: "可多选。仅用于大语言模型预测。",
    parentHeightsLegend: "父母身高（可选）",
    parentHeightsHelp: "保存在档案中，并自动用于大语言模型预测。",
    parentHeightsOverrideHelp:
      "留空则使用账户中的父母身高。仅当这个孩子的情况不同时才需填写。",
    accountDefaultPlaceholder: (value: string) => `${value}（来自账户）`,
    bothParentHeightsRequired: "请同时填写父母双方的身高，或两项都留空。",
    failedToLoad: "加载孩子信息失败",
    failedToSave: "保存失败",
    saving: "保存中…",
    saveChanges: "保存修改",
    addChild: "添加孩子",
  },

  children: {
    title: "我的孩子",
    subtitle:
      "管理孩子档案。在预测表单中选择档案后，会根据出生日期自动填写性别和年龄。",
    addChild: "添加孩子",
    empty: "还没有孩子档案。",
    emptyHelp: "添加档案可管理多个孩子，并自动填写预测表单。",
    confirmDelete: "确定删除该孩子档案吗？已保存的预测记录会保留。",
    failedToLoad: "加载孩子列表失败",
    failedToDelete: "删除孩子失败",
    bornAndAge: (date: string, age: string) => `出生日期 ${date} · ${age}`,
    parentsLabel: "父母：",
    motherHeight: (height: string) => `母亲 ${height}`,
    fatherHeight: (height: string) => `父亲 ${height}`,
    ethnicityLabel: (list: string) => `族裔：${list}`,
    predict: "预测",
    growthEmpty: "为这个孩子运行一次预测，即可开始记录生长曲线。",
    predictionChange: (age: string, previous: string, latest: string) =>
      `${age} 岁时的身高估计从 ${previous} 更新为 ${latest}。`,
    growthBasis: (count: number) =>
      `共 ${count} 次测量，来自已保存的预测。虚线延伸至最近一次预测。`,
  },

  measurements: {
    title: "身高测量记录",
    child: "孩子",
    empty: "还没有为这个孩子记录身高。",
    addChild: "请先添加孩子档案，再记录身高。",
    date: "测量日期",
    time: "测量时段（选填）",
    setting: "测量地点（选填）",
    unknown: "未填写",
    times: { morning: "上午", afternoon: "下午", evening: "晚上" },
    settings: { home: "家中", clinic: "诊所", other: "其他" },
    save: "记录身高",
    saveChanges: "保存修改",
    predict: "用这条测量记录预测",
    predictionSource: (date: string) => `正在使用 ${date} 测量的身高。请输入孩子在该日期前后的体重。`,
    predictionSourceFailed: "无法打开这条测量记录。请返回历史记录重试。",
    invalid: "请输入有效身高，并选择从出生到今天之间的测量日期。",
    failed: "无法更新测量记录，请重试。",
    loadFailed: "无法加载测量记录，请重试。",
    unavailable: "身高记录暂时无法使用。您仍可在下方查看已保存的预测。",
    retry: "重试",
    confirmDelete: "删除这条身高测量记录？",
  },

  history: {
    title: "我的预测记录",
    chartSubject: "儿童档案或单次预测",
    chartPredictionDate: "预测日期",
    chartUnlinked: (date: string) => `单次预测 · ${date}`,
    subtitle: "您账户中已保存的预测和测量记录。未登录时进行的预测不会保存在这里。",
    guestPredictions: "访客预测",
    loading: "正在加载历史记录…",
    failedToLoad: "加载历史记录失败",
    empty: "还没有保存的预测记录。",
    runPrediction: "开始预测",
    ageTransition: (from: number, to: number) =>
      `${formatAgeYears(from)} 岁 → ${formatAgeYears(to)} 岁`,
    measuredHeight: (height: string) => `实测身高：${height}`,
    exportCsv: "下载该儿童的历史记录（CSV）",
    predictedHeight: (height: string) => `预测身高：${height}`,
    llmValue: (height: string) => `大语言模型：${height}`,
  },

  results: {
    eyebrow: "预测结果",
    chart: {
      title: "身高变化",
      inspectWeb: "悬停、轻点或使用方向键查看各年龄的身高。",
      inspectMobile: "轻点图表查看各年龄的身高。",
      observed: "实测",
      predicted: "机器学习预测",
      llmPredicted: "大语言模型预测",
      typicalBand: "同龄典型范围",
      ageAxis: "年龄（岁）",
      heightAxis: (unit: string) => `身高（${unit}）`,
    },
    atAge: (age: number) => `${formatAgeYears(age)} 岁时`,
    adultHeightHeadline: (height: string) => `预测成年身高为 ${height}`,
    basedOn: (age: number, sexNoun: string, height: string, weight: string) =>
      `基于一名 ${formatAgeYears(age)} 岁${sexNoun}，身高 ${height}，体重 ${weight}。`,
    savedToAccount: "已保存到您的账户",
    viewHistory: "查看历史记录",
    mlModel: "机器学习模型",
    predictedHeight: "预测身高",
    predictedWeight: "预测体重",
    predictedBmi: "预测 BMI",
    modelLabel: (model: string) => `模型：${model}`,
    predictedRange: (low: string, high: string) => `${low} – ${high}`,
    predictedRangeLabel: (confidence: number) =>
      `${Math.round(confidence * 100)}% 可能区间`,
    llmPrediction: "大语言模型预测",
    llmLoading: "正在生成 AI 预测…",
    midParental: (height: string, model: string) =>
      `父母平均身高：${height} · 模型：${model}`,
    llmUnavailable: "大语言模型预测不可用",
    statureLabel: "同龄身高对比",
    stature: {
      below_average: "低于平均",
      average: "处于平均水平",
      above_average: "高于平均",
    },
    statureCaveat: "与同龄同性别的孩子相比。健康儿童之间差异很大。",
    heightForAge: {
      heading: "同龄身高对比",
      nowColumn: (age: number) => `现在（${formatAgeYears(age)} 岁）`,
      futureColumn: (age: number) =>
        `预测（${formatAgeYears(age)} 岁）`,
      percentile: (p: number): string => {
        const rounded = Math.round(p);
        if (rounded < 1) return "低于第 1 百分位";
        if (rounded > 99) return "高于第 99 百分位";
        return `第 ${rounded} 百分位`;
      },
      percentileMeaning: (p: number): string => {
        const rounded = Math.min(99, Math.max(1, Math.round(p)));
        return `约高于 100 名同龄孩子中的 ${rounded} 名`;
      },
      taller: (delta: string) => `比平均身高高 ${delta}`,
      shorter: (delta: string) => `比平均身高矮 ${delta}`,
      nearAverage: "与平均身高相当",
      typicalRange: (low: string, high: string) => `典型范围：${low} – ${high}`,
      basis:
        "“典型范围”指 CDC 生长参考标准中同龄同性别孩子的中间 80%（第 10 至第 90 百分位）。健康儿童之间差异很大，超出典型范围本身并不代表有问题。",
      futureBasis: "“预测”一栏将机器学习模型的身高估算与该年龄的参考标准对比。",
    },
    guidanceHeading: "建议",
    guidanceDisclaimer: "仅供一般参考。如有疑虑，请咨询儿科医生。",
    llmFallbackReasoning: "该估算基于孩子的身体数据和父母身高。",
    addParentHeightsHint:
      "在表单中填写父母身高，即可获得独立的大语言模型身高预测。",
    inputsUsed: "使用的输入数据",
    sex: "性别",
    currentAge: "当前年龄",
    height: "身高",
    weight: "体重",
    currentBmi: "当前 BMI",
    targetAge: "目标年龄",
    motherHeight: "母亲身高",
    fatherHeight: "父亲身高",
    editInputs: "修改输入",
    newPrediction: "重新预测",
    loading: "正在加载结果…",
    couldNotLoad: "无法加载结果",
    backToForm: "返回表单",
    noResults: "暂无结果",
    noResultsHelp: "请先提交预测表单以查看结果。",
    goToForm: "前往表单",
    savedNotFound: "未找到已保存的预测",
    failedToLoadPrediction: "加载预测失败",
    predictionFailed: "预测失败",
  },

  account: {
    title: "账户",
    subtitle: "管理您的账户和数据。",
    dangerHeading: "删除账户",
    dangerBody:
      "这将永久删除您的账户、所有孩子档案以及所有已保存的预测记录，且无法恢复。",
    confirmWord: "删除",
    confirmPrompt: (word: string) => `请输入“${word}”以确认`,
    confirmPlaceholder: "删除",
    deleteButton: "删除我的账户",
    deleting: "正在删除…",
    failed: "无法删除您的账户",
  },

  footer: {
    support: "帮助与支持",
    privacy: "隐私政策",
    terms: "使用条款",
  },

  legal: {
    lastUpdated: (date: string) => `最近更新：${date}`,
    contactIntro: "如对以上内容有任何疑问，请联系",
    privacy: {
      title: "隐私政策",
      intro:
        "Heightmaxxing AI 根据您输入的测量数据估算孩子未来的身高、体重和 BMI。本政策说明我们如何使用信息来提供预测和账户功能、网站广告如何运作，以及如何删除已保存的数据。",
      sections: [
        {
          heading: "您提供的信息",
          paragraphs: [
            "账户保存您的电子邮箱地址，由我们的登录服务商管理。注册是可选的——不注册也可以使用预测功能。",
            "进行并保存预测时，您可能输入：孩子的姓名、性别、出生日期或年龄、身高体重测量值，以及可选的族裔信息；还有父母的身高和可选的体重。由这些输入生成的预测结果会与输入一起保存到您的账户。",
            "如果您在历史记录中记录身高，我们会将身高、测量日期以及您选填的测量时段和地点保存在孩子的档案中。",
          ],
        },
        {
          heading: "访客模式",
          paragraphs: [
            "未登录时，预测不会保存到任何档案，我们也不会询问姓名或出生日期。本服务可配置为记录匿名化的预测输入和结果用于改进模型——绝不包含姓名、账户信息、IP 地址或设备标识符。除非本页另有说明，该记录功能处于关闭状态。",
          ],
        },
        {
          heading: "信息的用途",
          paragraphs: [
            "我们使用儿童档案、测量数据和预测输入来计算估算结果、展示历史记录并管理您的账户。我们不会将这些记录发送给 Google AdSense，也不会用这些记录来定向投放网站广告。",
          ],
        },
        {
          heading: "网站广告和 Cookie",
          paragraphs: [
            "首页和支持页面使用 Google AdSense。加载广告脚本时，Google 和参与广告投放的服务商可能会收到您的 IP 地址、浏览器或设备信息，以及您与广告互动的信息。他们可能会使用 Cookie 或类似技术来投放广告、衡量广告效果和防止欺诈。",
            "根据您的设置和同意选项，Google 及其广告合作伙伴可能会使用广告 Cookie，根据您以往访问本网站或其他网站的情况展示个性化广告。您可以在 Google 广告设置中关闭个性化广告，通过 YourAdChoices 管理部分参与服务商的广告偏好，也可以通过浏览器管理 Cookie。",
          ],
          links: [
            { label: "Google 广告设置", href: "https://myadcenter.google.com/" },
            { label: "Google 如何使用采用其服务的网站所提供的信息", href: "https://policies.google.com/technologies/partner-sites?hl=zh-CN" },
            { label: "YourAdChoices", href: "https://optout.aboutads.info/" },
          ],
        },
        {
          heading: "代表我们处理数据的服务商",
          paragraphs: [
            "与大多数应用一样，我们运行在第三方基础设施上，每家服务商只接收其职能所需的数据：",
          ],
          bullets: [
            "Clerk——登录与账户管理（您的邮箱地址）。",
            "Supabase——存放档案和已保存预测的数据库。",
            "Vercel——应用及其 API 的托管。",
            "Google Cloud——运行机器学习生长模型；只接收测量数据，绝不接收姓名或账户信息。",
            "OpenAI——生成基于大语言模型的估算和说明；接收测量数据、父母身高以及（如提供的）族裔信息，绝不接收姓名或账户信息。",
          ],
        },
        {
          heading: "儿童隐私",
          paragraphs: [
            "本服务面向父母和监护人，由他们输入自己孩子的信息。本服务不面向儿童，账户仅供成年人使用。孩子的信息之所以存在于本服务中，仅因为账户持有人输入了它，且账户持有人可以随时删除。",
          ],
        },
        {
          heading: "保存与删除",
          paragraphs: [
            "已保存的数据在您的账户存续期间保留。删除账户（账户 → 删除）将永久移除账户、所有孩子档案和所有已保存的预测。删除立即生效且无法撤销。",
          ],
        },
        {
          heading: "安全",
          paragraphs: [
            "数据通过加密连接传输，由上述服务商在访问控制下保存。没有绝对安全的系统——这也是我们尽量少收集的又一个理由。",
          ],
        },
        {
          heading: "变更",
          paragraphs: [
            "如本政策有变，上方的日期会随之更新。对收集内容的重大变更会在应用内公告，而不是悄悄改动本页。",
          ],
        },
      ],
    },
    terms: {
      title: "使用条款",
      intro:
        "本条款适用于 Heightmaxxing AI 网站和应用。条款很短，因为服务很简单：您输入测量数据，它估算成长。",
      sections: [
        {
          heading: "不构成医疗建议",
          paragraphs: [
            "本服务产出的一切内容都是用于学习和了解的参考性估算，不构成医疗建议、诊断或治疗，也不能替代儿科医生。如对孩子的成长有任何疑虑，请咨询医生——而不是一款应用。",
          ],
        },
        {
          heading: "是估算，不是承诺",
          paragraphs: [
            "预测是统计性的。健康儿童之间差异巨大，模型存在误差，这里的任何数字都不构成保证。本服务按现状提供，不附带任何担保；对基于估算做出的决定，我们不承担责任。",
          ],
        },
        {
          heading: "您的账户",
          paragraphs: [
            "账户仅供成年人使用——由父母和监护人输入自己孩子的信息。您对所输入的内容负责，并应妥善保管登录凭证。您可以随时删除账户及其中的一切。",
          ],
        },
        {
          heading: "合理使用",
          paragraphs: [
            "请勿滥用本服务：不得抓取数据、试探他人数据，或将其用于任何违法用途。违者可能被中止访问。",
          ],
        },
        {
          heading: "变更",
          paragraphs: [
            "服务和本条款可能变更；上方日期对应条款版本。变更后继续使用即视为接受。",
          ],
        },
      ],
    },
  },

  birth: {
    navLabel: "婴儿",
    title: "我宝宝的成年身高",
    subtitle:
      "根据父母的身高，估算新生儿——或尚未出生的宝宝——成年后的大致身高。",
    statusLegend: "宝宝出生了吗？",
    statusBorn: "已出生",
    statusExpecting: "尚未出生",
    babyLegend: "宝宝信息",
    sexHint: "男女成年身高平均相差约 13 厘米，因此需要填写。",
    measurementsLegend: "出生时的测量（可选）",
    lengthLabel: (unit: string) => `出生身长（${unit}）`,
    weightLabel: (unit: string) => `出生体重（${unit}）`,
    measurementsHelp:
      "会与估算结果一并记录。出生时的体型对成年身高的预测作用很小——父母的身高几乎决定了全部。",
    expectingHelp: "宝宝尚未出生，无法测量，因此估算完全依据父母的身高。",
    parentsLegend: "父母",
    parentsHelp: "两项身高均为必填——本估算正是基于这两个数值。",
    ethnicityHelp:
      "可多选。仅用于为说明提供背景——估算结果本身来自父母身高。",
    submit: "估算成年身高",
    parentsRequired: "请填写父母双方的身高。",
    lengthOutOfRange: (min: string, max: string) =>
      `出生身长需在 ${min} 至 ${max} 之间。`,
    weightOutOfRange: (min: string, max: string) =>
      `出生体重需在 ${min} 至 ${max} 之间。`,
    resultTitle: "成年时",
    predictedHeight: "预测成年身高",
    methodLabel: "父母平均身高法（Tanner）",
    methodNote:
      "取父母身高的平均值，再按性别调整。这是儿科医生回答该问题时使用的方法，成年身高的遗传度约为 80%——但它给出的是一个范围，而非定数。",
    recordedLabel: "出生时记录",
    startOver: "重新开始",
    noChartNote: "暂无生长曲线——那需要一段时间内的多次测量。等宝宝有了测量记录再回来查看。",
    explanationTitle: "结果解读",
    explaining: "正在生成解读…",
    percentilesTitle: "与他人相比",
    adultColumn: "成年时",
    lengthColumn: "出生身长",
    weightColumn: "出生体重",
    adultMeaning: (p: number, sex: number) =>
      `约高于 100 名成年${sex === 1 ? "男性" : "女性"}中的 ${clampPercentile(p)} 名`,
    lengthMeaning: (p: number) =>
      `身长约超过 100 名新生儿中的 ${clampPercentile(p)} 名`,
    weightMeaning: (p: number) =>
      `体重约超过 100 名新生儿中的 ${clampPercentile(p)} 名`,
    percentilesBasis: "成年身高与 CDC 参考标准中同性别 20 岁人群相比。",
    birthPercentilesBasis:
      "出生体型与 WHO 足月新生儿标准中的同性别婴儿相比。早产的宝宝本来就较小，因此出生百分位会偏低。",
    explanationUnavailable: "暂时无法生成解读",
  },
  parents: {
    legend: "父母信息",
    accountHelp:
      "用于自动填写预测表单。成人身高不会变化，因此只需填写一次。所有项均为可选。",
    optionalPlaceholder: "可选",
    save: "保存",
    saving: "保存中…",
    saved: "已保存",
    failedToSave: "无法保存您的信息",
    heightOutOfRange: (min: string, max: string) =>
      `身高需在 ${min} 至 ${max} 之间。`,
    weightOutOfRange: (min: string, max: string) =>
      `体重需在 ${min} 至 ${max} 之间。`,
    ethnicityLabel: "家庭族裔（可选）",
    ethnicityHelp: "可多选。会自动填入每次预测，仅用于大语言模型预测。",
  },

  onboarding: {
    title: "补充几项信息",
    subtitle:
      "父母的身高和体重有助于大语言模型预测。填写一次后，每次预测都会自动填入。您也可以跳过，稍后再补充。",
    saveAndContinue: "保存并继续",
    skip: "暂时跳过",
    editLater: "您可以随时在账户页面修改这些信息。",
  },

  ethnicity: {
    east_asian: "东亚",
    south_asian: "南亚",
    black_african: "非洲裔",
    hispanic_latino: "拉丁裔",
    mena: "中东 / 北非",
    white_european: "欧洲裔",
    indigenous: "原住民",
    mixed_other: "混合 / 其他",
  },

  metadata: {
    title: "Heightmaxxing AI — 儿童成长记录",
    description: "记录孩子的成长，并估算未来的身高、体重和 BMI。",
    resultsTitle: "预测结果 | Heightmaxxing AI",
    resultsDescription: "目标年龄的身高、体重和 BMI 估算",
  },

  tabs: {
    predict: "预测",
    birth: "出生",
    children: "孩子",
    history: "历史",
    account: "账户",
  },

  paywall: {
    title: "升级 Premium",
    subtitle: "解锁 AI 身高解读、无限历史记录，以及多个孩子档案。",
    featureAi: "每次预测附带 AI 解读",
    featureHistory: "无限预测历史",
    featureChildren: "多个孩子档案",
    cta: "开通 Premium",
    restore: "恢复购买",
    later: "暂不",
    active: "已开通 Premium",
    freePlan: "免费方案",
    manage: "管理订阅",
    upgrade: "升级到 Premium",
    lockedAi: "AI 解读是 Premium 功能。",
    lockedHistory: "已达到免费历史记录上限。升级后可无限保存。",
    lockedChildren: "免费账户可创建 1 个孩子档案。升级后可添加更多。",
    restoring: "正在恢复…",
    purchaseFailed: "购买未能完成。",
    restoreFailed: "没有可恢复的购买。",
    restoreOk: "购买已恢复。",
  },
};

export const dictionaries: Record<Locale, Dictionary> = {
  en,
  "zh-CN": zhCN,
};

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
