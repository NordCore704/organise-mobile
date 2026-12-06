import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const asked = await Notifications.requestPermissionsAsync();
  if (!asked.granted) return false;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('tasks', {
      name: 'Task reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  return true;
}

export async function scheduleTaskReminder(params: {
  title: string;
  body?: string;
  when: Date;
}): Promise<string | null> {
  const ok = await ensureNotificationPermission();
  if (!ok) return null;

  const when = params.when.getTime();
  if (when <= Date.now() + 5_000) return null; // skip past / immediate

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body || 'Task reminder',
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: 'tasks' } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: params.when,
    },
  });

  return id;
}

export async function cancelTaskReminder(notificationId?: string | null) {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    /* already fired or missing */
  }
}