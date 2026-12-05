import Constants, { ExecutionEnvironment } from "expo-constants";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useI18n } from "@/components/i18n";
import { theme } from "@/components/ui";

type MobileAds = typeof import("react-native-google-mobile-ads");
type ConsentInfo = Awaited<ReturnType<MobileAds["AdsConsent"]["gatherConsent"]>>;

let initialization: Promise<unknown> | undefined;
let consentRequest: Promise<ConsentInfo> | undefined;

const bannerId = Platform.select({
  android: "ca-app-pub-9474045642112394/8900223689",
  ios: "ca-app-pub-9474045642112394/5602096178",
});
const enabled = Boolean(bannerId) &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  (!__DEV__ || process.env.EXPO_PUBLIC_ADMOB_TEST_BANNER === "true");

export function AdsBanner() {
  const { locale } = useI18n();
  const [ads, setAds] = useState<MobileAds | null>(null);
  const [consent, setConsent] = useState<ConsentInfo | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [editingPrivacy, setEditingPrivacy] = useState(false);
  const [width, setWidth] = useState(0);
  const canRequestAds = __DEV__ || consent?.canRequestAds === true;

  useEffect(() => {
    if (!enabled) return;

    let mounted = true;
    async function load() {
      try {
        const sdk: MobileAds = require("react-native-google-mobile-ads");
        const info = __DEV__ ? null : await (consentRequest ??= sdk.AdsConsent.gatherConsent().finally(() => {
          consentRequest = undefined;
        }));
        if (mounted) {
          setConsent(info);
          setAds(sdk);
        }
      } catch (error) {
        console.warn("Unable to prepare the AdMob banner", error);
      }
    }

    void load();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!ads || !canRequestAds) return;

    let mounted = true;
    initialization ??= ads.default().initialize().catch((error) => {
      initialization = undefined;
      throw error;
    });
    void initialization.then(() => {
      if (mounted) setInitialized(true);
    }).catch((error) => console.warn("Unable to initialize AdMob", error));
    return () => {
      mounted = false;
    };
  }, [ads, canRequestAds]);

  async function openPrivacyOptions() {
    if (!ads || editingPrivacy) return;

    setEditingPrivacy(true);
    try {
      setConsent(await ads.AdsConsent.showPrivacyOptionsForm());
    } catch (error) {
      console.warn("Unable to open ad privacy options", error);
    } finally {
      setEditingPrivacy(false);
    }
  }

  const showBanner = initialized && canRequestAds && !editingPrivacy;
  const showPrivacyOptions = consent?.privacyOptionsRequirementStatus === "REQUIRED";
  if (!ads || !bannerId || (!showBanner && !showPrivacyOptions)) return null;

  return (
    <View
      style={styles.wrap}
      onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width))}
    >
      {showBanner && width > 0 ? (
        <ads.BannerAd
          unitId={__DEV__ ? ads.TestIds.ADAPTIVE_BANNER : bannerId}
          size={ads.BannerAdSize.INLINE_ADAPTIVE_BANNER}
          width={width}
          maxHeight={60}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        />
      ) : null}
      {showPrivacyOptions ? (
        <Text accessibilityRole="button" onPress={openPrivacyOptions} style={styles.privacyLink}>
          {locale === "zh-CN" ? "广告隐私选项" : "Ad privacy options"}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", backgroundColor: theme.semantic.canvas },
  privacyLink: { padding: 12, textDecorationLine: "underline" },
});
