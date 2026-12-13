// Menu as side panel from the right (Figma «14 · Menü», «Sidebar»): account, reminder time (Phase 4),
// test switches, sign out (Phase 1). Rows for screens that do not exist (shopping list, «Meine Bilanz»,
// help) are not shown.

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiStatusBanner } from '@/components/AiStatusBanner';
import { Icon } from '@/components/Icon';
import { Button, Field, Input, Notice, Segmented, Toggle } from '@/components/ui';
import { BACKEND_KIND } from '@/data';
import { formatTime, parseTime } from '@/domain';
import { getDevSettings, updateDevSettings, type DevSettings } from '@/services/devSettings';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type PermissionState,
} from '@/services/notifications';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { NATIVE_DRIVER } from '@/components/motion';

export default function MenuScreen() {
  const { user, updateUser, signOut, refreshReminders } = useApp();
  const [time, setTime] = useState(user?.reminderTime ?? '18:00');
  const [timeMessage, setTimeMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [dev, setDev] = useState<DevSettings | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(320));

  useEffect(() => {
    Animated.timing(slide, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [slide]);

  useEffect(() => {
    getNotificationPermission().then(setPermission);
    getDevSettings().then(setDev);
  }, []);

  if (!user) return null;

  const saveTime = async () => {
    const parsed = parseTime(time);
    if (!parsed) return setTimeMessage({ text: de.menu.reminderTimeInvalid, ok: false });
    await updateUser({ reminderTime: formatTime(parsed) });
    setTime(formatTime(parsed));
    setTimeMessage({ text: de.menu.reminderSaved, ok: true });
  };

  const allow = async () => {
    setPermission(await requestNotificationPermission());
    await refreshReminders();
  };

  const changeDev = async (patch: Partial<DevSettings>) => setDev(await updateDevSettings(patch));

  const initials = user.name.slice(0, 2).toUpperCase();

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.scrim} onPress={() => router.back()} accessibilityLabel={de.common.close} />
      <Animated.View style={[styles.panel, { paddingTop: insets.top + 20, transform: [{ translateX: slide }] }]}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={[typography.title, { color: colors.basil }]}>{initials}</Text>
            </View>
            <Text style={[typography.title, styles.ink]}>{user.name}</Text>
            <Text style={[typography.caption, styles.muted]}>{user.email}</Text>
          </View>
          <View style={styles.divider} />

          <View style={styles.section}>
            <View style={styles.menuRow}>
              <Icon name="clock" size={22} />
              <Text style={[typography.body, styles.ink, styles.flex]}>{de.menu.reminder}</Text>
            </View>
            <Field label={de.menu.reminderTime} hint={de.menu.reminderTimeHint}>
              <View style={styles.row}>
                <Input
                  value={time}
                  onChangeText={(t) => {
                    setTime(t);
                    setTimeMessage(null);
                  }}
                  keyboardType="numbers-and-punctuation"
                  style={styles.timeInput}
                />
                <Button label={de.common.save} small onPress={saveTime} />
              </View>
            </Field>
            {timeMessage && (
              <Notice
                text={timeMessage.text}
                tone={timeMessage.ok ? 'basil' : 'tomato'}
                icon={timeMessage.ok ? 'check' : 'alert'}
              />
            )}
            {permission === 'undetermined' && (
              <>
                <Text style={[typography.caption, styles.muted]}>{de.notifications.permissionText}</Text>
                <Button label={de.notifications.allow} variant="secondary" small onPress={allow} />
              </>
            )}
            {permission === 'denied' && <Notice text={de.notifications.denied} tone="neutral" icon="info" />}
          </View>
          <View style={styles.divider} />

          <View style={styles.section}>
            <View style={styles.menuRow}>
              <Icon name="settings" size={22} />
              <Text style={[typography.body, styles.ink, styles.flex]}>{de.menu.testing}</Text>
            </View>
            <AiStatusBanner />
            <Text style={[typography.caption, styles.muted]}>{de.menu.backend(BACKEND_KIND)}</Text>
            {dev && (
              <>
                <View style={styles.switchRow}>
                  <Text style={[typography.bodySmall, styles.flex, styles.ink]}>{de.menu.simulateAiOffline}</Text>
                  <Toggle
                    value={dev.simulateAiOffline}
                    onValueChange={(value) => changeDev({ simulateAiOffline: value })}
                    label={de.menu.simulateAiOffline}
                  />
                </View>
                <Field label={de.menu.speechVariant}>
                  <Segmented
                    options={[
                      { value: 'device' as const, label: de.menu.speechDevice },
                      { value: 'apertus' as const, label: de.menu.speechApertus },
                    ]}
                    value={dev.speechVariant}
                    onChange={(value) => changeDev({ speechVariant: value })}
                  />
                </Field>
              </>
            )}
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
          <View style={styles.divider} />
          <Pressable
            onPress={async () => {
              if (signingOut) return;
              setSigningOut(true);
              await signOut();
            }}
            accessibilityRole="button"
            style={styles.menuRow}
          >
            <Icon name="logout" size={22} color={colors.tomato} />
            <Text style={[typography.body, { color: colors.tomato }]}>{de.menu.signOut}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const PANEL_WIDTH = 320;

const styles = StyleSheet.create({
  overlay: { flex: 1, flexDirection: 'row' },
  scrim: { flex: 1, backgroundColor: 'rgba(28, 38, 33, 0.45)' },
  // Figma «Sidebar»: 320 px from the right, rounded left corners, 20 px padding.
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: PANEL_WIDTH,
    maxWidth: '88%',
    backgroundColor: colors.surfaceRaised,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
  },
  content: { paddingHorizontal: 20, gap: space[1], paddingBottom: space[4] },
  profile: { gap: space[2], paddingHorizontal: space[1], paddingBottom: space[4] },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  flex: { flex: 1 },
  divider: { height: 1, backgroundColor: colors.border },
  section: { gap: 12, paddingVertical: space[2] },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
    paddingHorizontal: space[1],
    paddingVertical: 12,
  },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  timeInput: { flex: 1, minWidth: 0 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  footer: { paddingHorizontal: 20 },
});
