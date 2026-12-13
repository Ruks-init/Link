import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fromFirestoreQueueDoc,
  mapAuthErrorMessage,
  mergeLocalAndRemoteTasks,
  sanitizeTaskId,
  toFirestoreQueueCreatePayload,
  toFirestoreQueueUpdatePayload,
  validateSignInInput,
  validateSignUpInput,
} from './authValidation.ts';
import type { DownloadTask } from './types.ts';

const baseTask: DownloadTask = {
  id: '1700000000000-abc123',
  url: 'https://example.com/movie.mp4',
  title: 'Example Movie',
  filename: 'movie.mp4',
  extension: 'mp4',
  category: 'movie',
  mimeType: null,
  totalBytes: null,
  downloadedBytes: 0,
  speedBytesPerSec: 0,
  status: 'downloading',
  convertToMp3: false,
  host: 'example.com',
  addedAt: 1700000000000,
};

test('validateSignInInput trims email and rejects invalid inputs', () => {
  assert.deepEqual(validateSignInInput('', 'secret123'), {
    ok: false,
    error: 'Please enter your email address.',
  });
  assert.deepEqual(validateSignInInput('not-an-email', 'secret123'), {
    ok: false,
    error: 'Please enter a valid email address.',
  });
  assert.deepEqual(validateSignInInput('user@example.com', ''), {
    ok: false,
    error: 'Please enter your password.',
  });
  assert.deepEqual(validateSignInInput('  user@example.com  ', 'secret123'), {
    ok: true,
    email: 'user@example.com',
    password: 'secret123',
  });
});

test('validateSignUpInput validates password length and confirmation match', () => {
  assert.deepEqual(
    validateSignUpInput('Alex', 'alex@example.com', '12345', '12345'),
    {
      ok: false,
      error: 'Password must be at least 6 characters long.',
    }
  );
  assert.deepEqual(
    validateSignUpInput('Alex', 'alex@example.com', 'secret123', 'different'),
    {
      ok: false,
      error: 'Passwords do not match.',
    }
  );
  assert.deepEqual(
    validateSignUpInput('  Alex Rivera  ', ' alex@example.com ', 'secret123', 'secret123'),
    {
      ok: true,
      displayName: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'secret123',
    }
  );
});

test('mapAuthErrorMessage handles operation-not-allowed and popup dismissal', () => {
  const opMsg = mapAuthErrorMessage({ code: 'auth/operation-not-allowed' });
  assert.match(opMsg, /Firebase Console/i);
  assert.match(opMsg, /Google/i);

  const popupMsg = mapAuthErrorMessage({ code: 'auth/popup-closed-by-user' });
  assert.match(popupMsg, /guest/i);
});

test('toFirestoreQueueCreatePayload strips null optionals and enforces valid persisted status', () => {
  const payload = toFirestoreQueueCreatePayload(baseTask, 'user_123', 'SERVER_TS');
  assert.equal(payload.id, '1700000000000-abc123');
  assert.equal(payload.ownerId, 'user_123');
  assert.equal(payload.status, 'queued');
  assert.equal('mimeType' in payload, false);
  assert.equal('totalBytes' in payload, false);
  assert.equal('errorMessage' in payload, false);
  assert.equal(payload.createdAt, 'SERVER_TS');
  assert.equal(payload.updatedAt, 'SERVER_TS');

  const updatePayload = toFirestoreQueueUpdatePayload(
    { ...baseTask, status: 'completed', downloadedBytes: 1024, totalBytes: 1024, completedAt: 1700000005000 },
    'SERVER_TS',
    'DELETE_FIELD'
  );
  assert.equal(updatePayload.status, 'completed');
  assert.equal(updatePayload.downloadedBytes, 1024);
  assert.equal(updatePayload.errorMessage, 'DELETE_FIELD');
});

test('mergeLocalAndRemoteTasks merges unique tasks sorted newest first', () => {
  const localOnly: DownloadTask = {
    ...baseTask,
    id: 'local-1',
    status: 'completed',
    addedAt: 1700000009000,
  };
  const sharedLocal: DownloadTask = {
    ...baseTask,
    id: 'shared-1',
    status: 'queued',
    addedAt: 1700000002000,
  };
  const sharedRemote: DownloadTask = {
    ...baseTask,
    id: 'shared-1',
    status: 'completed',
    downloadedBytes: 512,
    addedAt: 1700000002000,
  };

  const { merged, missingFromRemote } = mergeLocalAndRemoteTasks(
    [localOnly, sharedLocal],
    [sharedRemote]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'local-1');
  assert.equal(merged[1].status, 'completed');
  assert.deepEqual(
    missingFromRemote.map((t) => t.id),
    ['local-1']
  );

  const sanitizedId = sanitizeTaskId('bad/id..with$chars');
  assert.match(sanitizedId, /^[a-zA-Z0-9_-]{1,128}$/);

  const parsed = fromFirestoreQueueDoc(toFirestoreQueueCreatePayload(localOnly, 'user_1', Date.now()));
  assert.equal(parsed?.id, 'local-1');
  assert.equal(parsed?.status, 'completed');
});
