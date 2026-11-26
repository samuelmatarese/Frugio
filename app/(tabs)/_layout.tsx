import { Tabs } from 'expo-router';

import { de } from '@/strings/de';
import { colors, typography } from '@/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.basil,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.surfaceRaised, borderTopColor: colors.border },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink,
        headerTitleStyle: typography.title,
        tabBarLabelStyle: typography.caption,
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: de.tabs.home, headerTitle: de.appName }} />
    </Tabs>
  );
}
