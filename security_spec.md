# Security Specification — TriaseMed IGD (Firebase Firestore + AES-256-GCM)

## 1. Data Invariants & Anti-Backdoor Controls
1. **Super Admin Strictly Bound to Google Verified Identity**: Super Admin (`rikicute09@gmail.com`) requires `request.auth.token.firebase.sign_in_provider == 'google.com'` and `email_verified == true`, preventing spoofing via email/password sign-in.
2. **Super-Admin-Managed Staff Accounts (`/staffUsers/{staffUid}`)**: Inputting staff sign in via Username + Password mapped to Firebase Auth and are authorized in `firestore.rules` only if `/staffUsers/$(request.auth.uid)` exists and has `isActive == true`. Only `isSuperAdmin()` can create, activate/deactivate, update, or delete `/staffUsers`.
3. **Zero Plaintext PII in Firestore Queries**: Patient names, MRNs, complaints, vitals, pediatric IAP calculations, obstetric findings, and red observation logs are encrypted client-side with AES-256-GCM (`iv` + `encryptedPayload`, AAD `record:${recordId}`) before saving to Firestore.
4. **Immutable Facility Key & Record Identifiers**: `/facilities/{facilityId}/vault/main` cannot be overwritten or deleted once created; `id`, `facilityId`, `ownerId`, `encryptionVersion`, and `createdAt` on triage records are immutable after creation.
5. **Terminal Lock Guard**: Once `recordState == 'locked'`, updates are denied in `firestore.rules`.
6. **Server Timestamp Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
