import { Tabs } from 'expo-router';

import { de } from '@/strings/de';

export default function TabLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: de.tabs.home, headerTitle: de.appName }} />
    </Tabs>
  );
}
