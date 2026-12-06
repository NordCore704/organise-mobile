/**
 * Per-user, per-device record of which calendar event belongs to which task.
 * Calendar event IDs only mean something on the device that created them,
 * so they are kept in local storage instead of on the shared task document.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

export type CalendarLink = { eventId: string; calendarId: string };

const key = (userId: string, taskId: string) =>
  `calendarLink:${userId}:${taskId}`;

export async function saveCalendarLink(
  userId: string,
  taskId: string,
  link: CalendarLink,
): Promise<void> {
  await AsyncStorage.setItem(key(userId, taskId), JSON.stringify(link));
}

export async function getCalendarLink(
  userId: string,
  taskId: string,
): Promise<CalendarLink | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId, taskId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.eventId ? (parsed as CalendarLink) : null;
  } catch {
    return null;
  }
}

export async function clearCalendarLink(
  userId: string,
  taskId: string,
): Promise<void> {
  await AsyncStorage.removeItem(key(userId, taskId));
}