import Constants, { ExecutionEnvironment } from "expo-constants";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { theme } from "@/components/ui";

type MobileAds = typeof import("react-native-google-mobile-ads");

let initialization: Promise<unknown> | undefined;

const previewEnabled =
  __DEV__ &&
  process.env.EXPO_PUBLIC_ADMOB_TEST_BANNER === "true" &&
  (Platform.OS === "android" || Platform.OS === "ios") &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export function AdsBanner() {
  const [ads, setAds] = useState<MobileAds | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!previewEnabled) return;

    let mounted = true;
    async function load() {
      try {
        const sdk: MobileAds = require("react-native-google-mobile-ads");
        initialization ??= sdk.default().initialize().catch((error) => {
          initialization = undefined;
          throw error;
        });
        await initialization;
        if (mounted) setAds(sdk);
      } catch (error) {
        console.warn("Unable to initialize the AdMob test banner", error);
      }
    }

    void load();
    return () => {
      mounted = false;
    };
  }, []);

  if (!ads) return null;

  return (
    <View
      style={styles.wrap}
      onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width))}
    >
      {width > 0 ? (
        <ads.BannerAd
          unitId={ads.TestIds.ADAPTIVE_BANNER}
          size={ads.BannerAdSize.INLINE_ADAPTIVE_BANNER}
          width={width}
          maxHeight={60}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", backgroundColor: theme.semantic.canvas },
});
