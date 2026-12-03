import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTranslations } from "@/components/i18n";
import { fontSize, theme } from "@/components/ui";

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  return (
    <View style={[styles.icon, focused && styles.iconFocused]}>
      <Text style={[styles.iconGlyph, focused && styles.iconGlyphFocused]}>
        {label}
      </Text>
    </View>
  );
}

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

function TabBar({
  state,
  descriptors,
  navigation,
}: TabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={{ paddingBottom: insets.bottom, backgroundColor: theme.semantic.surface }}>
      <View style={styles.tabBar}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const color = focused
            ? theme.color.primary[700]
            : theme.semantic.textMuted;
          const label = typeof options.tabBarLabel === "string"
            ? options.tabBarLabel
            : options.title ?? route.name;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              onPress={() => navigation.navigate(route.name)}
              style={styles.tab}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const t = useTranslations();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.primary[700],
        tabBarInactiveTintColor: theme.semantic.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.predict,
          tabBarIcon: ({ focused }) => <TabIcon label="◎" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="birth"
        options={{
          title: t.tabs.birth,
          tabBarIcon: ({ focused }) => <TabIcon label="✦" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="children"
        options={{
          title: t.tabs.children,
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon label="☰" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t.tabs.history,
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon label="◷" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t.tabs.account,
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon label="☺" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.semantic.border,
    backgroundColor: theme.semantic.surface,
    paddingTop: theme.space[2],
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: theme.space[1],
  },
  tabLabel: {
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  icon: {
    width: 44,
    height: 28,
    borderRadius: theme.radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  iconFocused: { backgroundColor: theme.color.primary[100] },
  iconGlyph: {
    fontSize: 14,
    color: theme.semantic.textMuted,
  },
  iconGlyphFocused: { color: theme.color.primary[700] },
});
