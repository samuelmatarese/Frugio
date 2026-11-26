// Menu: account, reminder time (Phase 4), sign out (Phase 1), test switches.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AiStatusBanner } from '@/components/AiStatusBanner';
import { Button, Card, Field, Header, Input, Notice, Screen, Segmented } from '@/components/ui';
import { BACKEND_KIND } from '@/data';
import { formatTime, parseTime } from '@/domain';
import { getDevSettings, updateDevSettings, type DevSettings } from '@/services/devSettings';
import { getNotificationPermission, requestNotificationPermission, type PermissionState } from '@/services/notifications';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, space, typography } from '@/theme';

export default function MenuScreen() {
  const { user, updateUser, signOut, refreshReminders } = useApp();
  const [time, setTime] = useState(user?.reminderTime ?? '18:00');
  const [timeMessage, setTimeMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [dev, setDev] = useState<DevSettings | null>(null);
  const [signingOut, setSigningOut] = useState(false);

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

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={de.menu.title} onBack />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={[typography.bodyStrong, { color: colors.ink }]}>{user.name}</Text>
          <Text style={[typography.bodySmall, styles.muted]}>{user.email}</Text>
        </Card>

        <Card>
          <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.menu.reminder}</Text>
          <Field label={de.menu.reminderTime} hint={de.menu.reminderTimeHint}>
            <View style={styles.row}>
              <Input
                value={time}
                onChangeText={(t) => {
                  setTime(t);
                  setTimeMessage(null);
                }}
                keyboardType="numbers-and-punctuation"
                style={styles.flex}
              />
              <Button label={de.common.save} small onPress={saveTime} />
            </View>
          </Field>
          {timeMessage && (
            <Notice
              text={timeMessage.text}
              tone={timeMessage.ok ? 'basil' : 'tomato'}
              icon={timeMessage.ok ? 'check' : 'alert-circle'}
            />
          )}
          {permission === 'undetermined' && (
            <>
              <Text style={[typography.bodySmall, styles.muted]}>{de.notifications.permissionText}</Text>
              <Button label={de.notifications.allow} variant="secondary" small onPress={allow} />
            </>
          )}
          {permission === 'denied' && <Notice text={de.notifications.denied} tone="neutral" icon="bell-off" />}
        </Card>

        <Button
          label={de.menu.signOut}
          icon="log-out"
          variant="danger"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
          }}
        />

        <Text style={[typography.label, styles.muted, styles.sectionLabel]}>{de.menu.testing}</Text>
        <AiStatusBanner />
        <Card>
          <Text style={[typography.bodySmall, styles.muted]}>{de.menu.backend(BACKEND_KIND)}</Text>
          {dev && (
            <>
              <View style={styles.switchRow}>
                <Text style={[typography.body, styles.flex, { color: colors.ink }]}>{de.menu.simulateAiOffline}</Text>
                <Switch
                  value={dev.simulateAiOffline}
                  onValueChange={(value) => changeDev({ simulateAiOffline: value })}
                  trackColor={{ true: colors.basil, false: colors.border }}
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
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4], paddingBottom: space[6] * 2 },
  muted: { color: colors.inkMuted },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  sectionLabel: { marginTop: space[4] },
});
