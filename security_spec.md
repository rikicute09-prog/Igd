# Security Specification — TriaseMed IGD (End-to-End Encrypted)

## 1. Data Invariants & Anti-Backdoor Controls
1. **Zero Plaintext PII in Database or Browser Cache**: Patient identity, MRN, complaints, vitals, pediatric calculations, and obstetric findings are encrypted client-side with **AES-256-GCM** (`iv` + authenticated ciphertext with AAD `${ownerId}:${recordId}`) before leaving the browser. Plaintext patient drafts are never stored in `localStorage` or `sessionStorage`.
2. **Strict Ownership & Zero Backdoor**: Every `/users/{userId}` and `/triageRecords/{recordId}` document is strictly scoped to `request.auth.uid == ownerId` with `request.auth.token.email_verified == true`. No blanket reads, no unauthenticated writes, and no hidden admin bypass rules exist.
3. **Immutable Vault Salt**: Once `encryptionSalt` is established on `/users/{userId}`, it cannot be overwritten via an update operation.
4. **In-Memory Key Lifetime**: The PBKDF2-derived `CryptoKey` exists only in React memory and is wiped immediately on manual lock, inactivity timeout (15 minutes), or sign-out.
5. **Terminal Lock Guard**: Once `recordState == 'locked'`, no further updates are permitted on that record.
6. **Server Timestamp Integrity**: `createdAt` (on create) and `updatedAt` (on create and update) MUST equal `request.time`.
