import type { DownloadStatus, DownloadTask, MediaCategory } from './types.ts';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_CATEGORIES: readonly MediaCategory[] = ['video', 'movie', 'music', 'file'];

export function sanitizeTaskId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : `task_${Date.now()}`;
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function validateSignInInput(
  rawEmail: string,
  rawPassword: string
): { ok: true; email: string; password: string } | { ok: false; error: string } {
  const email = rawEmail.trim();
  if (!email) {
    return { ok: false, error: 'Please enter your email address.' };
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!rawPassword) {
    return { ok: false, error: 'Please enter your password.' };
  }
  return { ok: true, email, password: rawPassword };
}

export function validateSignUpInput(
  rawDisplayName: string,
  rawEmail: string,
  rawPassword: string,
  rawConfirmPassword: string
):
  | { ok: true; displayName: string; email: string; password: string }
  | { ok: false; error: string } {
  const displayName = rawDisplayName.trim();
  if (displayName.length > 80) {
    return { ok: false, error: 'Display name must be 80 characters or fewer.' };
  }

  const email = rawEmail.trim();
  if (!email) {
    return { ok: false, error: 'Please enter an email address.' };
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (rawPassword.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  if (rawPassword !== rawConfirmPassword) {
    return { ok: false, error: 'Passwords do not match.' };
  }

  return { ok: true, displayName, email, password: rawPassword };
}

export function mapAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before finishing. You can try again or continue as a guest.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in this Firebase project yet. Enable Email/Password under Firebase Console -> Authentication -> Sign-in method, or use Continue with Google right now.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Check your details or switch to Sign Up.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching authentication service. Check your connection and retry.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Unable to sign in right now. You can continue using the app as a guest.';
  }
}

export type PersistedQueueStatus = 'queued' | 'completed' | 'failed' | 'cancelled';

export function normalizePersistedStatus(status: DownloadStatus): PersistedQueueStatus {
  if (status === 'completed' || status === 'failed' || status === 'cancelled') {
    return status;
  }
  return 'queued';
}

export function toFirestoreQueueCreatePayload<TStamp>(
  task: DownloadTask,
  ownerId: string,
  timestampValue: TStamp
): Record<string, unknown> {
  const safeId = sanitizeTaskId(task.id);
  const safeCategory: MediaCategory = ALLOWED_CATEGORIES.includes(task.category)
    ? task.category
    : 'file';

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: clampString(ownerId, 128),
    url: clampString(task.url || 'catalog://item', 2048) || 'catalog://item',
    title: clampString(task.title || task.filename || 'Media download', 300) || 'Media download',
    filename: clampString(task.filename || 'download.bin', 255) || 'download.bin',
    extension: clampString(task.extension || 'bin', 24) || 'bin',
    category: safeCategory,
    downloadedBytes: Math.max(0, Math.floor(Number(task.downloadedBytes) || 0)),
    status: normalizePersistedStatus(task.status),
    convertToMp3: Boolean(task.convertToMp3),
    host: clampString(task.host || 'web', 255) || 'web',
    addedAt: task.addedAt > 0 ? task.addedAt : Date.now(),
    createdAt: timestampValue,
    updatedAt: timestampValue,
  };

  if (task.sampleId && task.sampleId.trim()) {
    payload.sampleId = clampString(task.sampleId, 128);
  }
  if (task.catalogId && task.catalogId.trim()) {
    payload.catalogId = clampString(task.catalogId, 128);
  }
  if (task.episodeId && task.episodeId.trim()) {
    payload.episodeId = clampString(task.episodeId, 64);
  }
  if (task.mimeType && task.mimeType.trim()) {
    payload.mimeType = clampString(task.mimeType, 128);
  }
  if (typeof task.totalBytes === 'number' && Number.isFinite(task.totalBytes) && task.totalBytes >= 0) {
    payload.totalBytes = Math.floor(task.totalBytes);
  }
  if (task.errorMessage && task.errorMessage.trim()) {
    payload.errorMessage = clampString(task.errorMessage, 500);
  }
  if (
    typeof task.completedAt === 'number' &&
    Number.isFinite(task.completedAt) &&
    task.completedAt >= 0
  ) {
    payload.completedAt = task.completedAt;
  }

  return payload;
}

export function toFirestoreQueueUpdatePayload<TStamp, TDelete>(
  task: DownloadTask,
  timestampValue: TStamp,
  deleteMarker: TDelete
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    status: normalizePersistedStatus(task.status),
    downloadedBytes: Math.max(0, Math.floor(Number(task.downloadedBytes) || 0)),
    updatedAt: timestampValue,
  };

  if (typeof task.totalBytes === 'number' && Number.isFinite(task.totalBytes) && task.totalBytes >= 0) {
    payload.totalBytes = Math.floor(task.totalBytes);
  }
  if (task.mimeType && task.mimeType.trim()) {
    payload.mimeType = clampString(task.mimeType, 128);
  }
  if (task.errorMessage && task.errorMessage.trim()) {
    payload.errorMessage = clampString(task.errorMessage, 500);
  } else {
    payload.errorMessage = deleteMarker;
  }
  if (
    typeof task.completedAt === 'number' &&
    Number.isFinite(task.completedAt) &&
    task.completedAt >= 0
  ) {
    payload.completedAt = task.completedAt;
  }

  return payload;
}

export function fromFirestoreQueueDoc(raw: Record<string, unknown>): DownloadTask | null {
  if (
    typeof raw.id !== 'string' ||
    typeof raw.url !== 'string' ||
    typeof raw.filename !== 'string'
  ) {
    return null;
  }

  const category: MediaCategory =
    typeof raw.category === 'string' &&
    ALLOWED_CATEGORIES.includes(raw.category as MediaCategory)
      ? (raw.category as MediaCategory)
      : 'file';

  const status: DownloadStatus =
    raw.status === 'completed' || raw.status === 'failed' || raw.status === 'cancelled'
      ? raw.status
      : 'queued';

  return {
    id: raw.id,
    url: raw.url,
    sampleId: typeof raw.sampleId === 'string' ? raw.sampleId : undefined,
    catalogId: typeof raw.catalogId === 'string' ? raw.catalogId : undefined,
    episodeId: typeof raw.episodeId === 'string' ? raw.episodeId : undefined,
    title: typeof raw.title === 'string' ? raw.title : raw.filename,
    filename: raw.filename,
    extension: typeof raw.extension === 'string' ? raw.extension : 'bin',
    category,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : null,
    totalBytes: typeof raw.totalBytes === 'number' ? raw.totalBytes : null,
    downloadedBytes: typeof raw.downloadedBytes === 'number' ? raw.downloadedBytes : 0,
    speedBytesPerSec: 0,
    status,
    convertToMp3: Boolean(raw.convertToMp3),
    errorMessage: typeof raw.errorMessage === 'string' ? raw.errorMessage : undefined,
    host: typeof raw.host === 'string' ? raw.host : 'web',
    addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : Date.now(),
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : undefined,
  };
}

export function mergeLocalAndRemoteTasks(
  localTasks: DownloadTask[],
  remoteTasks: DownloadTask[]
): { merged: DownloadTask[]; missingFromRemote: DownloadTask[] } {
  const byId = new Map<string, DownloadTask>();
  for (const remote of remoteTasks) {
    byId.set(sanitizeTaskId(remote.id), remote);
  }

  const missingFromRemote: DownloadTask[] = [];
  for (const local of localTasks) {
    const safeId = sanitizeTaskId(local.id);
    if (!byId.has(safeId)) {
      byId.set(safeId, local);
      if (local.status !== 'downloading') {
        missingFromRemote.push({ ...local, id: safeId });
      }
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => b.addedAt - a.addedAt);
  return { merged, missingFromRemote };
}
