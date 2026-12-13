// Daily reminder (Phase 4, Nr. 6): planned locally with expo-notifications.
// The plan is recomputed on every app start and after every inventory change.
// Known limit: if the app is not opened for days, the planned list can be out of date.

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { planReminders, type Product } from '@/domain';
import { de } from '@/strings/de';

const CHANNEL_ID = 'daily-reminder';
// The web build (the presentation) has no local notifications: expo-notifications only warns there, so it is
// left alone; the reminder in the presentation is drawn by the page itself.
const SUPPORTED = Platform.OS !== 'web';

if (SUPPORTED) Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermission(): Promise<PermissionState> {
  if (!SUPPORTED) return 'denied';
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'denied';
  }
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (!SUPPORTED) return 'denied';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: de.notifications.channelName,
        importance: AndroidImportance.HIGH,
      });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Replaces all planned reminders. Never throws: reminders must not break the app. */
export async function rescheduleReminders(products: readonly Product[], reminderTime: string): Promise<void> {
  if (!SUPPORTED) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if ((await getNotificationPermission()) !== 'granted') return;
    for (const reminder of planReminders(products, new Date(), reminderTime)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: de.notifications.title,
          body: reminder.items.map((i) => de.notifications.item(i.name, i.daysLeft, i.checkDate)).join(', '),
          data: { url: '/' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.fireAt,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (error) {
    console.warn('rescheduleReminders failed', error);
  }
}

export async function cancelReminders(): Promise<void> {
  if (!SUPPORTED) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // nothing planned
  }
}
