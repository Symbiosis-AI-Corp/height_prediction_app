import { useAuth, useClerk } from "@clerk/clerk-expo";
import { Link } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "@/components/i18n";
import { GearIcon, SettingsSheet } from "@/components/SettingsSheet";
import { Badge, fontSize, theme } from "@/components/ui";

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  showGuestBadge?: boolean;
};

/**
 * Brand + title block for tab screens (native header is hidden there).
 */
export function ScreenHeader({
  title,
  subtitle,
  showGuestBadge = false,
}: ScreenHeaderProps) {
  const { t } = useI18n();
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.brandGroup}>
          <Image source={require("../assets/icon.png")} style={styles.brandMark} />
          <Text style={styles.brand}>{t.common.appName}</Text>
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={() => setSettingsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t.header.settings}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <GearIcon color={theme.color.primary[700]} />
          </Pressable>
          {isSignedIn ? (
            <Pressable
              onPress={() => signOut()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>{t.auth.signOut}</Text>
            </Pressable>
          ) : (
            <Link href="/sign-in" asChild>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              >
                <Text style={styles.linkText}>{t.header.signIn}</Text>
              </Pressable>
            </Link>
          )}
        </View>
      </View>

      <SettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {showGuestBadge && !isSignedIn ? (
          <Badge tone="warning">{t.header.guestMode}</Badge>
        ) : null}
        <View style={styles.ruler} accessible={false}>
          {Array.from({ length: 31 }, (_, index) => (
            <View
              key={index}
              style={[
                styles.tick,
                index % 5 === 0 && styles.majorTick,
                index === 22 && styles.marker,
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: theme.space[3] },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.space[3],
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: theme.space[2],
  },
  brandMark: { width: 32, height: 32, borderRadius: theme.radius.md },
  brand: {
    flexShrink: 1,
    fontSize: fontSize.base,
    fontWeight: "700",
    color: theme.semantic.textPrimary,
  },
  actions: { flexDirection: "row", alignItems: "center", gap: theme.space[2] },
  link: {
    minWidth: theme.control.md,
    minHeight: theme.control.md,
    paddingHorizontal: theme.space[2],
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
  linkText: {
    fontSize: fontSize.sm,
    fontWeight: "500",
    color: theme.color.primary[700],
  },
  intro: {
    overflow: "hidden",
    backgroundColor: theme.color.primary[900],
    borderRadius: theme.radius.xl,
    padding: theme.space[5],
    gap: theme.space[3],
  },
  ruler: {
    height: 16,
    marginTop: theme.space[1],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.color.primary[300],
    flexDirection: "row",
    justifyContent: "space-between",
  },
  tick: {
    width: StyleSheet.hairlineWidth,
    height: 5,
    backgroundColor: theme.color.primary[400],
  },
  majorTick: { height: 11, backgroundColor: theme.color.primary[300] },
  marker: { width: 3, height: 16, backgroundColor: theme.color.highlight[300] },
  title: {
    fontSize: fontSize["3xl"],
    fontWeight: "700",
    letterSpacing: -0.7,
    color: theme.semantic.textOnPrimary,
  },
  subtitle: {
    fontSize: fontSize.base,
    lineHeight: 24,
    color: theme.color.primary[100],
  },
});
