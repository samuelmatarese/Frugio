// Bottom bar (kept from Figma, restyled for the redesign): Home, Kühlschrank, Erfassen (camera, centre),
// Rezepte, Sprechen. Active tab cream, others muted; the camera is a cream dab.
// «Erfassen» opens the camera screen instead of a tab.

import { Image } from 'expo-image';
import { router, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PAINT_UI } from '@/components/assets';
import { useTabBarZoomStyle } from '@/components/CompartmentZoom';
import { Icon, type IconName } from '@/components/Icon';
import { de } from '@/strings/de';
import { colors, radius, typography } from '@/theme';

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return <Icon name={name} size={22} color={focused ? colors.ink : colors.inkFaint} />;
}

const tabIcon = (name: IconName) => {
  const render = ({ focused }: { focused: boolean }) => <TabIcon name={name} focused={focused} />;
  render.displayName = `TabIcon(${name})`;
  return render;
};

export default function TabLayout() {
  // Slides away while the fridge zooms into a compartment (CompartmentZoom).
  const zoomStyle = useTabBarZoomStyle();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.inkFaint,
        tabBarStyle: [
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            paddingTop: 8,
            height: 84,
          },
          zoomStyle,
        ],
        tabBarLabelStyle: [typography.caption, { fontSize: 11, marginTop: 4 }],
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: de.tabs.home, tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="inventory" options={{ title: de.tabs.inventory, tabBarIcon: tabIcon('fridge') }} />
      <Tabs.Screen
        name="capture"
        options={{
          title: de.tabs.capture,
          tabBarIcon: () => (
            <View style={styles.captureButton}>
              <Image source={PAINT_UI.buttonCream} style={StyleSheet.absoluteFill} contentFit="fill" loading="eager" />
              <Icon name="camera" size={24} color={colors.onBasil} />
            </View>
          ),
        }}
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push('/capture/photo');
          },
        }}
      />
      <Tabs.Screen name="recipes" options={{ title: de.tabs.recipes, tabBarIcon: tabIcon('book') }} />
      <Tabs.Screen name="voice" options={{ title: de.tabs.voice, tabBarIcon: tabIcon('mic') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Capture: a cream dab, lifted so its bottom stays above the label, no shadow. Its label is muted like the other
  // tabs, so it never looks selected next to the active tab.
  captureButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    marginTop: -14,
    overflow: 'hidden',
    backgroundColor: colors.basil,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
