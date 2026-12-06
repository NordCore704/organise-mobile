/**
 * Tasks service
 * ------------
 * Shared to-dos for one family. Keep UI out of this file.
 *
 * Calendar events are personal to each device, so the event ID is stored
 * locally per user (see calendarLinks.ts), never on the shared task document.
 */

import {
  collection,
  doc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "../config/firebase";
import type { Task, TaskPriority, CreateTaskInput } from "../types";
import { scheduleTaskReminder, cancelTaskReminder } from "./notifications";
import * as calendarService from "./calendar";
import * as calendarLinks from "./calendarLinks";

/**
 * What happened with the calendar part of createTask:
 * - added:       event created and linked to this user
 * - unavailable: permission denied or no writable calendar on the device
 * - failed:      unexpected error (task itself was still saved)
 * - skipped:     user did not ask for a calendar event
 */
export type CalendarResult = "added" | "unavailable" | "failed" | "skipped";

function tasksRef() {
  return collection(db, "tasks");
}

function actorLabel(actor: {
  displayName?: string | null;
  email?: string | null;
}) {
  return actor.displayName?.trim() || actor.email?.split("@")[0] || "Someone";
}

function toDate(value: Date | Timestamp | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as Timestamp).toDate === "function") {
    return (value as Timestamp).toDate();
  }
  return null;
}

/**
 * Create a task in a family.
 * Order matters: reminder is scheduled, the task is saved, and only then is the
 * calendar event created. If saving fails, nothing is left behind.
 */
export async function createTask(
  userId: string,
  familyId: string,
  input: CreateTaskInput,
  actor?: { displayName?: string | null; email?: string | null },
): Promise<Task & { calendarResult: CalendarResult }> {
  const title = input.title.trim();
  if (!title) {
    throw new Error("Task title is required");
  }

  const priority: TaskPriority = input.priority ?? "med";
  const notes = input.notes?.trim() || "";
  const createdByName = actor ? actorLabel(actor) : null;

  const dueDate = toDate(input.dueAt as Date | Timestamp | null | undefined);
  const dueAt = dueDate ? Timestamp.fromDate(dueDate) : null;

  let notificationId: string | null = null;
  if (dueDate && input.remind !== false) {
    notificationId = await scheduleTaskReminder({
      title,
      body: notes || "Task reminder",
      when: dueDate,
    });
  }

  // 1. Save the task first.
  let ref;
  try {
    ref = await addDoc(tasksRef(), {
      familyId,
      title,
      notes,
      priority,
      status: "open",
      createdBy: userId,
      createdByName,
      completedBy: null,
      completedByName: null,
      completedAt: null,
      dueAt,
      notificationId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    // Don't leave a reminder for a task that was never saved.
    if (notificationId) {
      try {
        await cancelTaskReminder(notificationId);
      } catch {
        /* ignore */
      }
    }
    throw e;
  }

  // 2. Then add the calendar event (best effort, never blocks the task).
  let calendarResult: CalendarResult = "skipped";
  if (dueDate && input.addToCalendar) {
    try {
      const created = await calendarService.addTaskToCalendar({
        title,
        notes,
        dueAt: dueDate,
      });
      if (created) {
        try {
          await calendarLinks.saveCalendarLink(userId, ref.id, created);
        } catch (e) {
          // Event exists but we can't track it: remove it rather than orphan it.
          await calendarService.removeCalendarEvent(created.eventId);
          throw e;
        }
        calendarResult = "added";
      } else {
        calendarResult = "unavailable";
      }
    } catch {
      calendarResult = "failed";
    }
  }

  return {
    id: ref.id,
    familyId,
    title,
    notes,
    priority,
    status: "open",
    createdBy: userId,
    createdByName,
    completedBy: null,
    completedByName: null,
    completedAt: null,
    dueAt,
    notificationId,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    calendarResult,
  };
}

/**
 * All tasks for a family (open + done), newest first.
 */
export async function getTasksForFamily(familyId: string): Promise<Task[]> {
  const q = query(
    tasksRef(),
    where("familyId", "==", familyId),
    orderBy("createdAt", "desc"),
  );

  const snap = await getDocs(q);

  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Task, "id">),
  }));
}

/**
 * Toggle complete / incomplete.
 * Completing cancels any scheduled reminder.
 * The calendar event is left in place on purpose (it stays as a record).
 */
export async function setTaskCompleted(
  taskId: string,
  completed: boolean,
  actor: { uid: string; displayName?: string | null; email?: string | null },
  existingNotificationId?: string | null,
) {
  const ref = doc(db, "tasks", taskId);

  if (completed) {
    if (existingNotificationId) {
      await cancelTaskReminder(existingNotificationId);
    }

    await updateDoc(ref, {
      status: "done",
      completedAt: serverTimestamp(),
      completedBy: actor.uid,
      completedByName: actorLabel(actor),
      notificationId: null,
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      status: "open",
      completedAt: null,
      completedBy: null,
      completedByName: null,
      updatedAt: serverTimestamp(),
    });
  }
}

/**
 * Keep this user's calendar event (if they have one) in step with the task.
 * Best effort: the user may have deleted the event themselves.
 */
async function syncCalendarEvent(
  userId: string,
  taskId: string,
  patch: { title?: string; notes?: string; dueAt?: Date | null },
) {
  try {
    const link = await calendarLinks.getCalendarLink(userId, taskId);
    if (!link) return;

    // Due date removed -> remove the event too.
    if (patch.dueAt === null) {
      await calendarService.removeCalendarEvent(link.eventId);
      await calendarLinks.clearCalendarLink(userId, taskId);
      return;
    }

    const changes: {
      title?: string;
      notes?: string;
      dueAt?: Date;
    } = {};
    if (patch.title !== undefined) changes.title = patch.title.trim();
    if (patch.notes !== undefined) changes.notes = patch.notes.trim();
    if (patch.dueAt) changes.dueAt = patch.dueAt;

    if (Object.keys(changes).length > 0) {
      await calendarService.updateCalendarEvent(link.eventId, changes);
    }
  } catch {
    /* event missing or calendar unavailable: ignore */
  }
}

/**
 * Update title / notes / priority / due date.
 * Reschedules reminder when dueAt changes and updates the calendar event
 * on this device if one was added.
 * Pass existing.userId (the current user's uid) to enable calendar syncing.
 */
export async function updateTask(
  taskId: string,
  patch: {
    title?: string;
    notes?: string;
    priority?: TaskPriority;
    dueAt?: Date | null;
    remind?: boolean;
  },
  existing?: {
    notificationId?: string | null;
    title?: string;
    notes?: string;
    userId?: string;
  },
): Promise<void> {
  const ref = doc(db, "tasks", taskId);
  const data: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) throw new Error("Task title is required");
    data.title = title;
  }
  if (patch.notes !== undefined) data.notes = patch.notes.trim();
  if (patch.priority !== undefined) data.priority = patch.priority;

  if (patch.dueAt !== undefined) {
    // Drop old schedule
    if (existing?.notificationId) {
      await cancelTaskReminder(existing.notificationId);
    }

    if (patch.dueAt) {
      data.dueAt = Timestamp.fromDate(patch.dueAt);
      const title = (patch.title?.trim() || existing?.title || "Task").trim();
      const body =
        (patch.notes !== undefined ? patch.notes : existing?.notes) ||
        "Task reminder";

      let notificationId: string | null = null;
      if (patch.remind !== false) {
        notificationId = await scheduleTaskReminder({
          title,
          body: String(body),
          when: patch.dueAt,
        });
      }
      data.notificationId = notificationId;
    } else {
      data.dueAt = null;
      data.notificationId = null;
    }
  }

  await updateDoc(ref, data);

  // Only after the task is saved do we touch the calendar.
  if (existing?.userId) {
    await syncCalendarEvent(existing.userId, taskId, patch);
  }
}

/**
 * Delete task, cancel its reminder, and remove this user's calendar event.
 * Pass userId (the current user's uid) to clean up their calendar event.
 * Other family members' calendar copies can't be removed from here.
 */
export async function deleteTask(
  taskId: string,
  notificationId?: string | null,
  userId?: string,
): Promise<void> {
  if (notificationId) {
    await cancelTaskReminder(notificationId);
  }
  await deleteDoc(doc(db, "tasks", taskId));

  if (userId) {
    try {
      const link = await calendarLinks.getCalendarLink(userId, taskId);
      if (link) {
        await calendarService.removeCalendarEvent(link.eventId);
        await calendarLinks.clearCalendarLink(userId, taskId);
      }
    } catch {
      /* ignore */
    }
  }
}