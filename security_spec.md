# FetchStream Firestore Security Specification

## Phase 0: Data Invariants

1. **Zero-Trust Default Deny**: Every document path not explicitly matched is denied for both read and write (`match /{document=**} { allow read, write: if false; }`).
2. **PII Isolation**: User emails and profile metadata live exclusively at `/users/{userId}/private/profile` and are readable/writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). No blanket `isSignedIn()` reads are permitted anywhere.
3. **Queue Ownership Integrity**: Every synced queue item under `/users/{userId}/queue/{taskId}` must carry `ownerId == request.auth.uid` matching `userId`, and `id == taskId` matching the document ID path segment.
4. **Immutable Ownership & Creation Timestamps**: `uid`, `ownerId`, `id`, and `createdAt` can never change after creation, and `createdAt` / `updatedAt` must strictly equal `request.time`.
5. **Action-Scoped Updates & Terminal Locking**: Queue item updates only allow updating state/progress fields (`status`, `downloadedBytes`, `totalBytes`, `mimeType`, `errorMessage`, `completedAt`, `updatedAt`) when transitioning from active/retriable states (`queued`, `failed`, `cancelled`). Once an item reaches `completed` (or changes via delete), terminal state integrity prevents silent mutation of immutable task metadata (`url`, `filename`, `ownerId`).
6. **Strict Bounds & Schema Enforcement**: Every string enforces `.size()` limits aligned with `firebase-blueprint.json`, every enum field enforces allowlisted values (`category`, `status`), and `hasAll` + `hasOnly` rejects any unexpected shadow fields.

## The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated Queue Read**: Anonymous user calls `getDoc('/users/userA/queue/task-1')` -> DENIED (not signed in).
2. **Cross-User Profile Read (PII Leak)**: Verified `userB` reads `/users/userA/private/profile` -> DENIED (`uid != userId`).
3. **Cross-User Queue Create (Identity Spoofing)**: Verified `userB` creates `/users/userA/queue/task-9` with `ownerId: 'userB'` -> DENIED (`userId != request.auth.uid`).
4. **UID Spoofing Inside Own Queue**: Verified `userA` creates `/users/userA/queue/task-9` with `ownerId: 'userB'` -> DENIED (`ownerId != request.auth.uid`).
5. **Unverified Email Write**: Signed-in user with `email_verified: false` creates `/users/userA/queue/task-9` -> DENIED (`email_verified != true`).
6. **Shadow Admin Privilege Injection**: `userA` creates `/users/userA/private/profile` with extra field `isAdmin: true` -> DENIED (`keys().hasOnly(...)` rejects shadow keys).
7. **ID Poisoning Attack**: `userA` creates `/users/userA/queue/invalid..$id` with invalid characters or >128 chars -> DENIED (`isValidId(taskId)`).
8. **Client Timestamp Forgery**: `userA` creates task with client-forged `createdAt: new Date('2020-01-01')` -> DENIED (`createdAt != request.time`).
9. **Resource Exhaustion / Denial of Wallet**: `userA` submits `url` with 5,000 characters -> DENIED (`url.size() <= 2048`).
10. **Invalid Category Enum Injection**: `userA` submits `category: 'executable'` -> DENIED (`category in ['video', 'movie', 'music', 'file']`).
11. **Immutable Owner Tampering on Update**: `userA` updates `/users/userA/queue/task-1` attempting to mutate `ownerId` or `createdAt` -> DENIED (`affectedKeys().hasOnly(...)` & immutability check).
12. **Terminal Completed State Tampering**: `userA` updates a queue item whose `existing().status == 'completed'` to alter `downloadedBytes` or `status` -> DENIED (terminal state lock; completed items may only be deleted/cleared).
