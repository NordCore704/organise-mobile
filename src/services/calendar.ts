import * as Calendar from "expo-calendar/legacy";
import { Platform } from 'react-native';

export async function ensureCalendarPermission(): Promise<boolean> {
  const current = await Calendar.getCalendarPermissionsAsync();
  if (current.granted) return true;
  const asked = await Calendar.requestCalendarPermissionsAsync();
  return asked.granted;
}

/**
 * Prefer a writable calendar on the device (often the primary Google/Samsung/iCloud one).
 */
export async function getDefaultCalendarId(): Promise<string | null> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter(
    (c) => c.allowsModifications && c.accessLevel !== 'none'
  );

  if (writable.length === 0) return null;

  const primary =
    writable.find((c) => (c as any).isPrimary) ||
    writable.find((c) => c.source?.name?.toLowerCase().includes('google')) ||
    writable[0];

  return primary?.id ?? null;
}

/**
 * Create a timed event for a task due date.
 * Returns calendar event id, or null if permission denied / no calendar.
 */
export async function addTaskToCalendar(params: {
  title: string;
  notes?: string;
  dueAt: Date;
  durationMinutes?: number;
}): Promise<{ eventId: string; calendarId: string } | null> {
  const ok = await ensureCalendarPermission();
  if (!ok) return null;

  const calendarId = await getDefaultCalendarId();
  if (!calendarId) return null;

  const start = new Date(params.dueAt);
  const end = new Date(start);
  end.setMinutes(end.getMinutes() + (params.durationMinutes ?? 60));

  const eventId = await Calendar.createEventAsync(calendarId, {
    title: params.title,
    notes: params.notes || undefined,
    startDate: start,
    endDate: end,
    timeZone: undefined, // device default
    alarms: [
      {
        relativeOffset: 0, // at event start (OS may also show its own reminder)
        method: Platform.OS === 'android' ? Calendar.AlarmMethod.ALERT : undefined,
      },
    ],
  });

  return { eventId, calendarId };
}

export async function removeCalendarEvent(eventId?: string | null) {
  if (!eventId) return;
  try {
    await Calendar.deleteEventAsync(eventId);
  } catch {
    /* already deleted or missing */
  }
}

export async function updateCalendarEvent(
  eventId: string,
  changes: { title?: string; notes?: string; dueAt?: Date; durationMinutes?: number },
) {
  const details: Partial<Calendar.Event> = {};
  if (changes.title !== undefined) details.title = changes.title;
  if (changes.notes !== undefined) details.notes = changes.notes;
  if (changes.dueAt) {
    const start = new Date(changes.dueAt);
    const end = new Date(start);
    end.setMinutes(end.getMinutes() + (changes.durationMinutes ?? 60));
    details.startDate = start;
    details.endDate = end;
  }
  await Calendar.updateEventAsync(eventId, details);
}