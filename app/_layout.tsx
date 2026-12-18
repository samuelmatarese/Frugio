import {
  EBGaramond_400Regular_Italic,
  EBGaramond_500Medium,
  EBGaramond_500Medium_Italic,
} from '@expo-google-fonts/eb-garamond';
import {
  SchibstedGrotesk_400Regular,
  SchibstedGrotesk_500Medium,
  SchibstedGrotesk_600SemiBold,
  SchibstedGrotesk_700Bold,
} from '@expo-google-fonts/schibsted-grotesk';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CompartmentZoomProvider } from '@/components/CompartmentZoom';
import { EmbedBridge } from '@/components/EmbedBridge';
import { AppProvider, useApp } from '@/state/AppProvider';
import { ReviewDraftProvider } from '@/state/ReviewDraft';
import { useStableOpen } from '@/state/secretStable';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SchibstedGrotesk_400Regular,
    SchibstedGrotesk_500Medium,
    SchibstedGrotesk_600SemiBold,
    SchibstedGrotesk_700Bold,
    EBGaramond_500Medium,
    EBGaramond_500Medium_Italic,
    EBGaramond_400Regular_Italic,
  });
  // A font error must not block the app: fall back to the system font.
  const fontsReady = fontsLoaded || fontError !== null;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <ReviewDraftProvider>
          {fontsReady ? <RootNavigator /> : null}
          <StatusBar style="light" />
        </ReviewDraftProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { user } = useApp();
  const stableOpen = useStableOpen();
  const ready = user !== undefined;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <CompartmentZoomProvider>
      {user && Platform.OS !== 'web' && <ReminderTapHandler />}
      {Platform.OS === 'web' && <EmbedBridge />}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.surface },
        }}
      >
        <Stack.Protected guard={user !== null}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="capture" options={{ presentation: 'fullScreenModal' }} />
          {/* The compartment grows into this page itself (CompartmentZoom), so no slide from the stack. */}
          <Stack.Screen name="inventory/[category]" options={{ animation: 'none' }} />
          <Stack.Screen name="recipes/[index]" />
          <Stack.Screen name="menu" options={{ presentation: 'transparentModal', animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={user === null}>
          <Stack.Screen name="(auth)/login" />
        </Stack.Protected>
        {/* Easter egg: only reachable after signing in as «horse» (src/state/secretStable.ts). */}
        <Stack.Protected guard={user === null && stableOpen}>
          <Stack.Screen name="(auth)/stable" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </CompartmentZoomProvider>
  );
}

/** Tapping the daily reminder opens Home (Phase 4). Not available on web (only used for screenshots). */
function ReminderTapHandler() {
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (lastResponse) router.navigate('/');
  }, [lastResponse]);
  return null;
}
