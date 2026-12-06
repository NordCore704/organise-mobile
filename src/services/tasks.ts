/**
 * Tasks service
 * ------------
 * Shared to-dos for one family. Keep UI out of this file.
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
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { Task, TaskPriority, CreateTaskInput } from '../types';
import {
  scheduleTaskReminder,
  cancelTaskReminder,
} from './notifications';

function tasksRef() {
  return collection(db, 'tasks');
}

function actorLabel(actor: {
  displayName?: string | null;
  email?: string | null;
}) {
  return (
    actor.displayName?.trim() ||
    actor.email?.split('@')[0] ||
    'Someone'
  );
}

function toDate(value: Date | Timestamp | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return null;
}

/**
 * Create a task in a family.
 * Optional dueAt → schedules a local notification when possible.
 */
export async function createTask(
  userId: string,
  familyId: string,
  input: CreateTaskInput,
  actor?: { displayName?: string | null; email?: string | null }
): Promise<Task> {
  const title = input.title.trim();
  if (!title) {
    throw new Error('Task title is required');
  }

  const priority: TaskPriority = input.priority ?? 'med';
  const notes = input.notes?.trim() || '';
  const createdByName = actor ? actorLabel(actor) : null;

  const dueDate = toDate(input.dueAt as Date | Timestamp | null | undefined);
  const dueAt = dueDate ? Timestamp.fromDate(dueDate) : null;

  let notificationId: string | null = null;
  if (dueDate && input.remind !== false) {
    notificationId = await scheduleTaskReminder({
      title,
      body: notes || 'Task reminder',
      when: dueDate,
    });
  }

  const ref = await addDoc(tasksRef(), {
    familyId,
    title,
    notes,
    priority,
    status: 'open',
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

  return {
    id: ref.id,
    familyId,
    title,
    notes,
    priority,
    status: 'open',
    createdBy: userId,
    createdByName,
    completedBy: null,
    completedByName: null,
    completedAt: null,
    dueAt,
    notificationId,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

/**
 * All tasks for a family (open + done), newest first.
 */
export async function getTasksForFamily(familyId: string): Promise<Task[]> {
  const q = query(
    tasksRef(),
    where('familyId', '==', familyId),
    orderBy('createdAt', 'desc')
  );

  const snap = await getDocs(q);

  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Task, 'id'>),
  }));
}

/**
 * Toggle complete / incomplete.
 * Completing cancels any scheduled reminder.
 */
export async function setTaskCompleted(
  taskId: string,
  completed: boolean,
  actor: { uid: string; displayName?: string | null; email?: string | null },
  existingNotificationId?: string | null
) {
  const ref = doc(db, 'tasks', taskId);

  if (completed) {
    if (existingNotificationId) {
      await cancelTaskReminder(existingNotificationId);
    }

    await updateDoc(ref, {
      status: 'done',
      completedAt: serverTimestamp(),
      completedBy: actor.uid,
      completedByName: actorLabel(actor),
      notificationId: null,
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      status: 'open',
      completedAt: null,
      completedBy: null,
      completedByName: null,
      updatedAt: serverTimestamp(),
    });
  }
}

/**
 * Update title / notes / priority / due date.
 * Reschedules reminder when dueAt changes.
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
  existing?: { notificationId?: string | null; title?: string; notes?: string }
): Promise<void> {
  const ref = doc(db, 'tasks', taskId);
  const data: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) throw new Error('Task title is required');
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
      const title =
        (patch.title?.trim() || existing?.title || 'Task').trim();
      const body =
        (patch.notes !== undefined ? patch.notes : existing?.notes) ||
        'Task reminder';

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
}

/**
 * Delete task and cancel its reminder if any.
 */
export async function deleteTask(
  taskId: string,
  notificationId?: string | null
): Promise<void> {
  if (notificationId) {
    await cancelTaskReminder(notificationId);
  }
  await deleteDoc(doc(db, 'tasks', taskId));
}