import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import {
  fromFirestoreQueueDoc,
  sanitizeTaskId,
  toFirestoreQueueCreatePayload,
  toFirestoreQueueUpdatePayload,
} from '../lib/authValidation.ts';
import type { DownloadTask } from '../lib/types.ts';

export function subscribeToUserQueue(
  uid: string,
  onTasks: (tasks: DownloadTask[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const queuePath = `users/${uid}/queue`;
  const q = query(
    collection(db, queuePath),
    where('ownerId', '==', uid),
    orderBy('addedAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DownloadTask[] = [];
      for (const snap of snapshot.docs) {
        const parsed = fromFirestoreQueueDoc(snap.data());
        if (parsed) items.push(parsed);
      }
      onTasks(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, queuePath);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function createSyncedQueueTask(
  uid: string,
  task: DownloadTask
): Promise<void> {
  const safeId = sanitizeTaskId(task.id);
  const docPath = `users/${uid}/queue/${safeId}`;
  const docRef = doc(db, 'users', uid, 'queue', safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      return;
    }
    const payload = toFirestoreQueueCreatePayload(task, uid, serverTimestamp());
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateSyncedQueueTask(
  uid: string,
  task: DownloadTask
): Promise<void> {
  const safeId = sanitizeTaskId(task.id);
  const docPath = `users/${uid}/queue/${safeId}`;
  const docRef = doc(db, 'users', uid, 'queue', safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      const createPayload = toFirestoreQueueCreatePayload(task, uid, serverTimestamp());
      await setDoc(docRef, createPayload);
      return;
    }
    if (existingSnap.data()?.status === 'completed') {
      return;
    }
    const updatePayload = toFirestoreQueueUpdatePayload(
      task,
      serverTimestamp(),
      deleteField()
    );
    await updateDoc(docRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteSyncedQueueTask(uid: string, taskId: string): Promise<void> {
  const safeId = sanitizeTaskId(taskId);
  const docPath = `users/${uid}/queue/${safeId}`;
  const docRef = doc(db, 'users', uid, 'queue', safeId);

  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
