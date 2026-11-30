/**
 * Phase 0 Security Rules Verification Specification
 * Verifies the "Dirty Dozen" adversarial payloads against Firestore rules.
 * Designed for execution with @firebase/rules-unit-testing against Firestore Emulator.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Cross-user profile read/write by non-owner',
    collection: 'users/userA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { requesterUid: 'userB' },
  },
  {
    id: 'DD-02',
    description: 'Unverified email user attempts room creation',
    collection: 'rooms/room1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { emailVerified: false, userId: 'userA', name: 'Bedroom' },
  },
  {
    id: 'DD-03',
    description: 'Shadow ghost field injection (isAdmin: true) on room create',
    collection: 'rooms/room1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', name: 'Bedroom', isAdmin: true },
  },
  {
    id: 'DD-04',
    description: 'Identity spoofing setting userId to another user',
    collection: 'rooms/room1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userB', name: 'Bedroom' },
  },
  {
    id: 'DD-05',
    description: 'Orphaned room_scans create referencing nonexistent roomId',
    collection: 'room_scans/scan1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', roomId: 'nonexistent_room' },
  },
  {
    id: 'DD-06',
    description: 'Cross-tenant room hijack referencing another user roomId',
    collection: 'room_scans/scan1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', roomId: 'userB_room' },
  },
  {
    id: 'DD-07',
    description: 'Path variable ID poisoning with invalid characters',
    collection: 'rooms/bad$id/..',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', name: 'Bad' },
  },
  {
    id: 'DD-08',
    description: 'Client-spoofed timestamp on create',
    collection: 'rooms/room1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-09',
    description: 'Immutable userId mutation during room update',
    collection: 'rooms/room1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userB' },
  },
  {
    id: 'DD-10',
    description: 'Value poisoning invalid status enum on cleaning_tasks update',
    collection: 'cleaning_tasks/task1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'hacked_status' },
  },
  {
    id: 'DD-11',
    description: 'Unscoped collection list query without userId filter',
    collection: 'room_scans',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { whereUserId: null },
  },
  {
    id: 'DD-12',
    description: 'Oversized thumbnailDataUrl exceeding 450KB cap',
    collection: 'room_scans/scan1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', thumbnailLength: 500000 },
  },
];
