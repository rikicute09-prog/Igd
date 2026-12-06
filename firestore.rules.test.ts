/**
 * Security rules test specification for TriaseMed IGD (Dirty Dozen verification).
 * Reference specification aligning with security_spec.md and firestore.rules.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated Create on triageRecords', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Google Email Access', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Non-Allowlisted Signed-In Google User Read/Write', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Inactive Staff (isActive: false) Read Vault or Records', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Non-SuperAdmin Attempt to Modify authorizedStaff', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow Field Injection (extra field on triageRecords)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'ID Poisoning (> 128 chars or invalid chars)', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Client Timestamp Forgery (updatedAt != request.time)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable Field Mutation (ownerId / createdAt / vault overwrite)', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized encryptedPayload (> 65536 chars)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid Enum Injection (triageLevel / assessmentMode)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Locked Record Mutation (recordState == locked)', expected: 'PERMISSION_DENIED' },
] as const;
