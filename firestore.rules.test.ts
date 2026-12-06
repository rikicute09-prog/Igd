/**
 * Security rules test specification for TriaseMed IGD (Dirty Dozen verification).
 * Reference specification aligning with security_spec.md and firestore.rules.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated Create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Write', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-Owner Spoofing (ownerId != auth.uid)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-Owner Read/List', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow Field Injection (isAdmin: true)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID Poisoning (> 128 chars or invalid chars)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client Timestamp Forgery', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Immutable Field Mutation (ownerId / createdAt)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized String Exhaustion', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unbounded Interventions Array (> 20)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid Enum Injection (triageLevel / ageGroup)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Locked Record Mutation (recordState == locked)', expected: 'PERMISSION_DENIED' },
] as const;
