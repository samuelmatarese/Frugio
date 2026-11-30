// Bottom bar as in Figma «Bottom Bar» (Design System): Home, Kühlschrank, Erfassen (camera, centre),
// Rezepte, Sprechen. Icons 24 px, labels Caption; active tab basil, others ink-muted.
// «Erfassen» opens the camera screen instead of a tab.

import { router, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useTabBarZoomStyle } from '@/components/CompartmentZoom';
import { Icon, type IconName } from '@/components/Icon';
import { de } from '@/strings/de';
import { colors, radius, typography } from '@/theme';

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return <Icon name={name} size={24} color={focused ? colors.basil : colors.inkMuted} />;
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
        tabBarActiveTintColor: colors.basil,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: [
          {
            backgroundColor: colors.surfaceRaised,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            paddingTop: 10,
            height: 92,
          },
          zoomStyle,
        ],
        tabBarLabelStyle: [typography.caption, { marginTop: 4 }],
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
              <Icon name="camera" size={28} color={colors.onBasil} />
            </View>
          ),
          tabBarLabelStyle: [typography.caption, { color: colors.ink, marginTop: 4 }],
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
  // Figma «Capture button»: 64 px, basil, 4 px white border, soft green shadow, lifted by 26 px.
  captureButton: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    marginTop: -30,
    backgroundColor: colors.basil,
    borderWidth: 4,
    borderColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.basil,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
