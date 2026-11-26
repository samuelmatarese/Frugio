import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { de } from '@/strings/de';
import { colors, typography } from '@/theme';

// Bottom bar as in Figma: Home, Kühlschrank, Erfassen (camera, centre), Rezepte, Sprechen.
// «Erfassen» and «Sprechen» open the capture screens instead of a tab.
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.basil,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.surfaceRaised, borderTopColor: colors.border, height: 88, paddingTop: 6 },
        tabBarLabelStyle: typography.caption,
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: de.tabs.home, tabBarIcon: ({ focused }) => <Feather name="home" size={22} color={focused ? colors.basil : colors.inkMuted} /> }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: de.tabs.inventory,
          tabBarIcon: ({ focused }) => <MaterialCommunityIcons name="fridge-outline" size={24} color={focused ? colors.basil : colors.inkMuted} />,
        }}
      />
      <Tabs.Screen
        name="capture"
        options={{
          title: de.tabs.capture,
          tabBarIcon: () => (
            <View style={styles.captureButton}>
              <Feather name="camera" size={26} color={colors.onBasil} />
            </View>
          ),
          tabBarLabelStyle: [typography.caption, { color: colors.ink }],
        }}
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push('/capture/photo');
          },
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{ title: de.tabs.recipes, tabBarIcon: ({ focused }) => <Feather name="book-open" size={22} color={focused ? colors.basil : colors.inkMuted} /> }}
      />
      <Tabs.Screen
        name="voice"
        options={{ title: de.tabs.voice, tabBarIcon: ({ focused }) => <Feather name="mic" size={22} color={focused ? colors.basil : colors.inkMuted} /> }}
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push('/capture/voice');
          },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  captureButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginTop: -26,
    backgroundColor: colors.basil,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.surfaceRaised,
  },
});
