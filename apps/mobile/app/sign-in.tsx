import { useSignIn, useSignUp, useSSO } from "@clerk/clerk-expo";
import * as AppleAuthentication from "expo-apple-authentication";
import { randomUUID } from "expo-crypto";
import { createURL } from "expo-linking";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { AuthScreen, authErrorMessage } from "@/components/AuthScreen";
import { useTranslations } from "@/components/i18n";
import { Button, Field, Input, fontSize, theme } from "@/components/ui";

/**
 * Sign-in, built by hand on Clerk's hooks.
 *
 * The web renders Clerk's `<SignIn>` component, which does not exist for React
 * Native — @clerk/clerk-expo ships hooks and control components only.
 *
 * The factor is chosen by the instance, not by this screen. An earlier version
 * assumed a password and could never sign anyone in: this Clerk instance has
 * `password.used_for_first_factor = false` and verifies `email_address` with an
 * emailed code, so every attempt came back `needs_first_factor` and hit the
 * "unsupported step" branch below. So the email is submitted first, Clerk is
 * asked what it supports, and the matching second screen is shown — password
 * where a password is accepted, a six-digit code where it is not. That works
 * against either configuration rather than betting on one.
 *
 * A correct first factor is not always the end. With Clerk's Device Trust on, a
 * password sign-in from a device Clerk hasn't seen comes back
 * `needs_second_factor` (newer API versions call it `needs_client_trust`) and
 * wants an emailed code too. That lands on the same code screen, as a second
 * factor.
 */
export default function SignInScreen() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const { signUp, isLoaded: isSignUpLoaded } = useSignUp();
  const { startSSOFlow } = useSSO();
  const router = useRouter();
  const t = useTranslations();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  /** Which step the instance asked for, once it has been asked. */
  const [factor, setFactor] = useState<
    "password" | "email_code" | "second_email_code" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [socialSubmitting, setSocialSubmitting] = useState<"google" | "apple" | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [socialSignUp, setSocialSignUp] = useState<NonNullable<Awaited<ReturnType<typeof startSSOFlow>>["signUp"]> | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const canUseSocial = (Platform.OS === "ios" || Platform.OS === "android")
    && isLoaded && isSignUpLoaded && !submitting && !socialSubmitting;

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let active = true;
    AppleAuthentication.isAvailableAsync()
      .then(available => { if (active) setAppleAvailable(available); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  function finish() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function startGoogleSignIn() {
    if (!canUseSocial) return;

    setSocialSubmitting("google");
    setError(null);
    try {
      const result = await startSSOFlow({ strategy: "oauth_google", redirectUrl: createURL("sign-in") });
      if (result.authSessionResult?.type !== "success") return;

      if (result.createdSessionId && result.setActive) {
        await result.setActive({ session: result.createdSessionId });
        if (result.signUp?.createdSessionId === result.createdSessionId) {
          router.replace("/onboarding");
        } else {
          finish();
        }
        return;
      }

      if (prepareSocialNames(result.signUp)) return;

      if (!(await prepareSecondEmailCode(result.signIn))) setError(t.auth.unsupportedStep);
    } catch (err) {
      setError(authErrorMessage(err, t.auth.signInFailed));
    } finally {
      setSocialSubmitting(null);
    }
  }

  async function startAppleSignIn() {
    if (!appleAvailable || !canUseSocial || !isLoaded || !isSignUpLoaded) return;

    setSocialSubmitting("apple");
    setError(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        nonce: randomUUID(),
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        setError(t.auth.signInFailed);
        return;
      }

      const result = await signIn.create({ strategy: "oauth_token_apple", token: credential.identityToken });
      if (result.createdSessionId && result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        finish();
        return;
      }
      if (result.firstFactorVerification.status === "transferable") {
        const pending = await signUp.create({
          transfer: true,
          firstName: credential.fullName?.givenName ?? undefined,
          lastName: credential.fullName?.familyName ?? undefined,
        });
        if (pending.createdSessionId && pending.status === "complete") {
          await setActive({ session: pending.createdSessionId });
          router.replace("/onboarding");
          return;
        }
        if (prepareSocialNames(pending)) return;
      }
      if (!(await prepareSecondEmailCode(result))) setError(t.auth.unsupportedStep);
    } catch (err) {
      if (!(err && typeof err === "object" && "code" in err && err.code === "ERR_REQUEST_CANCELED")) {
        setError(authErrorMessage(err, t.auth.signInFailed));
      }
    } finally {
      setSocialSubmitting(null);
    }
  }

  function prepareSocialNames(pending: typeof signUp | null) {
    if (pending?.status !== "missing_requirements" || pending.missingFields.length === 0 ||
        pending.missingFields.some(field => field !== "first_name" && field !== "last_name")) {
      return false;
    }
    setFirstName(pending.firstName ?? "");
    setLastName(pending.lastName ?? "");
    setSocialSignUp(pending);
    return true;
  }

  async function completeSocialSignUp() {
    if (!isLoaded || !socialSignUp || submitting) return;
    if (!firstName.trim() || !lastName.trim()) {
      setError(t.auth.namesRequired);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await socialSignUp.update({ firstName: firstName.trim(), lastName: lastName.trim() });
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.replace("/onboarding");
      } else {
        setError(t.auth.unsupportedStep);
      }
    } catch (err) {
      setError(authErrorMessage(err, t.auth.signUpFailed));
    } finally {
      setSubmitting(false);
    }
  }

  async function prepareSecondEmailCode(attempt: typeof signIn) {
    if (!attempt) return false;

    const status: string = attempt.status ?? "";
    const secondCode = attempt.supportedSecondFactors?.find((f) => f.strategy === "email_code");
    if ((status !== "needs_second_factor" && status !== "needs_client_trust") || !secondCode) {
      return false;
    }

    await attempt.prepareSecondFactor({
      strategy: "email_code",
      emailAddressId: "emailAddressId" in secondCode ? secondCode.emailAddressId : undefined,
    });
    setCode("");
    setFactor("second_email_code");
    return true;
  }

  /** Step one: hand Clerk the email and see what it will accept. */
  async function identify() {
    if (!isLoaded || submitting || socialSubmitting) return;
    if (!email.trim()) {
      setError(t.auth.missingCredentials);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const attempt = await signIn.create({ identifier: email.trim() });

      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        finish();
        return;
      }

      const supported = attempt.supportedFirstFactors ?? [];
      const emailCode = supported.find((f) => f.strategy === "email_code");

      if (supported.some((f) => f.strategy === "password")) {
        setFactor("password");
      } else if (emailCode) {
        await signIn.prepareFirstFactor({
          strategy: "email_code",
          // The address Clerk matched, which is not necessarily the only one
          // on the account.
          emailAddressId: emailCode.emailAddressId,
        });
        setFactor("email_code");
      } else {
        // Something this screen does not implement — SSO, a passkey, a forced
        // password reset. Say so rather than failing silently.
        setError(t.auth.unsupportedStep);
      }
    } catch (err) {
      setError(authErrorMessage(err, t.auth.signInFailed));
    } finally {
      setSubmitting(false);
    }
  }

  /** Step two: whichever factor the instance named. */
  async function attempt() {
    if (!isLoaded || submitting || !factor) return;

    const secret = factor === "password" ? password : code.trim();
    if (!secret) {
      setError(
        factor === "password" ? t.auth.missingCredentials : t.auth.missingCode,
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result =
        factor === "password"
          ? await signIn.attemptFirstFactor({ strategy: "password", password })
          : factor === "email_code"
            ? await signIn.attemptFirstFactor({ strategy: "email_code", code: secret })
            : await signIn.attemptSecondFactor({ strategy: "email_code", code: secret });

      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        // Back to whatever was underneath — normally the prediction form, with
        // anything already typed into it still there.
        finish();
        return;
      }

      // Device Trust (or email 2FA): one more emailed code. The status string is
      // widened because SDK 2.x's types predate `needs_client_trust`.
      if (factor !== "second_email_code" && await prepareSecondEmailCode(result)) return;

      setError(t.auth.unsupportedStep);
    } catch (err) {
      setError(
        authErrorMessage(
          err,
          factor === "password" ? t.auth.signInFailed : t.auth.verifyFailed,
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      title={t.auth.signInTitle}
      subtitle={
        (factor === "email_code" || factor === "second_email_code") && email.trim()
          ? t.auth.verifySubtitle(email.trim())
          : t.auth.signInSubtitle
      }
      error={error}
      footerPrompt={t.auth.noAccountPrompt}
      footerAction={t.auth.noAccountAction}
      footerHref="/sign-up"
    >
      {socialSignUp ? (
        <>
          <Field label={t.auth.firstNameLabel}>
            {() => <Input value={firstName} onChangeText={setFirstName} autoComplete="given-name" />}
          </Field>
          <Field label={t.auth.lastNameLabel}>
            {() => <Input value={lastName} onChangeText={setLastName} autoComplete="family-name" />}
          </Field>
          <Button size="lg" fullWidth loading={submitting} onPress={completeSocialSignUp}>
            {t.auth.signUpAction}
          </Button>
          <Button variant="ghost" disabled={submitting} onPress={() => {
            setSocialSignUp(null);
            setError(null);
          }}>
            {t.auth.signInAction}
          </Button>
        </>
      ) : factor === null ? (
        <>
          <Field label={t.auth.emailLabel}>
            {() => (
              <Input
                value={email}
                onChangeText={setEmail}
                placeholder={t.auth.emailPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="go"
                onSubmitEditing={identify}
              />
            )}
          </Field>
          <Button
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!isLoaded || !!socialSubmitting}
            onPress={identify}
          >
            {t.auth.signInAction}
          </Button>
          {Platform.OS === "android" || Platform.OS === "ios" ? (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              loading={socialSubmitting === "google"}
              disabled={!canUseSocial}
              onPress={startGoogleSignIn}
            >
              {t.auth.continueWithGoogle}
            </Button>
          ) : null}
          {appleAvailable && (
            <View pointerEvents={canUseSocial ? "auto" : "none"} style={!canUseSocial && styles.disabled}>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={8}
                style={styles.appleButton}
                onPress={startAppleSignIn}
              />
            </View>
          )}
        </>
      ) : factor === "password" ? (
        <>
          <Field label={t.auth.passwordLabel}>
            {() => (
              <Input
                value={password}
                onChangeText={setPassword}
                placeholder={t.auth.passwordPlaceholder}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={attempt}
              />
            )}
          </Field>
          <Button size="lg" fullWidth loading={submitting} onPress={attempt}>
            {t.auth.signInAction}
          </Button>
        </>
      ) : (
        <>
          <Field label={t.auth.codeLabel}>
            {() => (
              <Input
                autoFocus
                value={code}
                onChangeText={value => setCode(value.replace(/\D/g, "").slice(0, 6))}
                placeholder={t.auth.codePlaceholder}
                keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "number-pad"}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                returnKeyType="go"
                onSubmitEditing={attempt}
              />
            )}
          </Field>
          <Button size="lg" fullWidth loading={submitting} onPress={attempt}>
            {t.auth.verifyAction}
          </Button>
          <Pressable
            onPress={() => {
              setFactor(null);
              setCode("");
              setError(null);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Text style={styles.backText}>{t.auth.emailLabel}</Text>
          </Pressable>
        </>
      )}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  appleButton: { width: "100%", height: 48 },
  disabled: { opacity: 0.5 },
  back: { alignSelf: "center", paddingVertical: theme.space[2] },
  pressed: { opacity: 0.6 },
  backText: {
    fontSize: fontSize.sm,
    fontWeight: "500",
    color: theme.color.primary[700],
  },
});
