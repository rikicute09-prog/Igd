# Security Specification — TriaseMed IGD (Firebase Firestore + AES-256-GCM)

## 1. Data Invariants & Anti-Backdoor Controls
1. **Verified Google Identity + Super Admin Bootstrapping**: Every Firestore operation requires `request.auth != null && request.auth.token.email_verified == true`. Super Admin (`rikicute09@gmail.com`) is enforced exclusively via verified token email plus role controls in `firestore.rules`.
2. **Allowlisted Active Staff Access**: Other clinicians can access `/facilities/{facilityId}/vault/*` and `/facilities/{facilityId}/triageRecords/*` only if an active document matching their verified lowercase email exists in `/authorizedStaff/{staffEmail}` (`isActive == true`).
3. **Zero Plaintext PII in Firestore Queries**: Patient names, MRNs, complaints, vitals, pediatric IAP calculations, and obstetric findings are encrypted client-side with AES-256-GCM (`iv` + `encryptedPayload`, AAD `record:${recordId}`) before saving to Firestore.
4. **Immutable Facility Key & Record Identifiers**: `/facilities/{facilityId}/vault/main` cannot be overwritten or deleted once created; `id`, `facilityId`, `ownerId`, `encryptionVersion`, and `createdAt` on triage records are immutable after creation.
5. **Terminal Lock Guard**: Once `recordState == 'locked'`, updates are denied in `firestore.rules`.
6. **Server Timestamp Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
