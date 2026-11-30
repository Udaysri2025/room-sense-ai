# RoomSense AI — Security Specification (Phase 0)

## 1. Data Invariants

1. **Strict Ownership & PII Isolation**: Every user document (`/users/{userId}`) and private workspace document (`rooms`, `room_preferences`, `room_scans`, `detected_objects`, `cleaning_tasks`, `progress_records`) is readable and writable exclusively by its verified owner (`request.auth.uid == userId` / `resource.data.userId`) with `request.auth.token.email_verified == true`.
2. **Relational Parent Integrity**: A `RoomPreference`, `RoomScan`, or `ProgressRecord` cannot be created unless its referenced `roomId` exists in `/rooms/{roomId}` and belongs to `request.auth.uid`. A `DetectedObject` or `CleaningTask` cannot be created unless both its referenced `roomId` and `scanId` exist and belong to `request.auth.uid`.
3. **Immutable Provenance & Server Timestamps**: `userId`, `roomId`, `scanId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Volumetric & Schema Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has explicit `.size()` bounds, `thumbnailDataUrl` is bounded to `<= 450000` chars, arrays are bounded (`<= 15`), and unknown shadow fields are rejected via `hasAll`/`hasOnly` on create and action-scoped `affectedKeys().hasOnly(...)` on update.
5. **Query Enforcer**: All `allow list` rules strictly enforce `isSignedIn() && resource.data.userId == request.auth.uid` directly on `resource.data` without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-User Profile Read/Write**: Authenticated User B attempts `get` or `update` on `/users/userA`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/rooms/room1`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection on Room Create**: User A creates `/rooms/room1` including an extra `"isAdmin": true` ghost field. Expected: `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User A attempts to create `/rooms/room1` with `"userId": "userB"`. Expected: `PERMISSION_DENIED`.
5. **Orphaned Scan Without Valid Room**: User A creates `/room_scans/scan1` referencing `"roomId": "nonexistent_room"`. Expected: `PERMISSION_DENIED`.
6. **Cross-Tenant Room Hijack via Scan**: User A creates `/room_scans/scan1` referencing User B's `"roomId": "userB_room"`. Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: User A attempts to write `/rooms/a..%2F..invalid_1500_chars` with invalid characters or excessive length. Expected: `PERMISSION_DENIED`.
8. **Client-Spoofed Timestamp**: User A creates `/rooms/room1` with a backdated `createdAt` client timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
9. **Immutable Ownership Mutation**: User A updates `/rooms/room1` attempting to change `"userId"` or `"createdAt"`. Expected: `PERMISSION_DENIED`.
10. **Value Poisoning on Task Update**: User A updates `/cleaning_tasks/task1` with `"status": "hacked_status"` or a 10KB `"title"` string. Expected: `PERMISSION_DENIED`.
11. **Unscoped List Query**: User A runs an unfiltered `collection(db, 'room_scans')` list query without `where('userId', '==', uid)`. Expected: `PERMISSION_DENIED`.
12. **Denial-of-Wallet Oversized Image Payload**: User A creates `/room_scans/scan1` with `thumbnailDataUrl` exceeding 450,000 characters. Expected: `PERMISSION_DENIED`.
