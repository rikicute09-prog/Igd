import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  getSecondaryProvisioningAuth,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AppUser,
  AuthSession,
  AuthorizedStaffEntry,
  FIELD_LIMITS,
  StaffUserAccount,
  UserRole,
} from '../types/triage';
import {
  generateExportableFacilityKeyBase64,
  importFacilityKeyFromBase64,
} from '../utils/cryptoVault';

export const SUPER_ADMIN_EMAIL = 'rikicute09@gmail.com';
export const FACILITY_ID = 'igd_main';
export const VAULT_DOC_ID = 'main';
export const STAFF_EMAIL_DOMAIN = 'staff.triasemed.local';
export const USERNAME_RE = /^[a-z0-9_.-]{3,32}$/;

function clampStr(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).trim().slice(0, maxLen);
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeStaffUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function staffUsernameToEmail(username: string): string {
  return `${normalizeStaffUsername(username)}@${STAFF_EMAIL_DOMAIN}`;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return Date.now();
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  if (!result.user.emailVerified || !result.user.email) {
    await signOut(auth);
    throw new Error('Akun Google harus memiliki email terverifikasi.');
  }
  return result.user;
}

export async function signInStaffWithUsernamePassword(
  rawUsername: string,
  password: string
): Promise<User> {
  const username = normalizeStaffUsername(rawUsername);
  if (!USERNAME_RE.test(username)) {
    throw new Error(
      'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
    );
  }
  if (!password || password.length < 6) {
    throw new Error('Password petugas minimal 6 karakter.');
  }

  const internalEmail = staffUsernameToEmail(username);
  try {
    const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
    return cred.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Login Username & Password belum diaktifkan oleh Super Admin pada Firebase Console (Authentication -> Sign-in method -> Email/Password).'
      );
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error('Username atau password petugas tidak sesuai.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error(
        'Terlalu banyak percobaan gagal. Tunggu beberapa saat lalu coba lagi.'
      );
    }
    throw new Error(
      err instanceof Error ? err.message : 'Gagal masuk dengan akun petugas.'
    );
  }
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuthState(
  onChange: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, onChange);
}

/**
 * Resolves either:
 * 1) Verified Google Super Admin (rikicute09@gmail.com)
 * 2) Super-Admin-managed Staff account (username + password in /staffUsers/{uid})
 * 3) Optional Google email allowlist (/authorizedStaff/{email})
 */
export async function resolveAuthenticatedSession(
  fbUser: User
): Promise<AuthSession> {
  if (!fbUser.email) {
    await signOut(auth);
    throw new Error('Identitas akun tidak lengkap.');
  }

  const email = normalizeEmail(fbUser.email);
  const isGoogleProvider = fbUser.providerData.some(
    (p) => p.providerId === 'google.com'
  );
  const isSuperAdmin =
    isGoogleProvider &&
    fbUser.emailVerified &&
    email === SUPER_ADMIN_EMAIL;
  const isStaffMappedAccount = email.endsWith(`@${STAFF_EMAIL_DOMAIN}`);

  const facilityRef = doc(db, 'facilities', FACILITY_ID);
  const vaultRef = doc(db, 'facilities', FACILITY_ID, 'vault', VAULT_DOC_ID);
  const userRef = doc(db, 'users', fbUser.uid);

  let role: UserRole = 'perawat';
  let staffUsername: string | undefined;
  let staffFullName = fbUser.displayName || 'Petugas IGD';
  let staffDefaultShift = 'Pagi';

  if (isSuperAdmin) {
    role = 'super_admin';
    staffFullName = fbUser.displayName || 'Super Admin IGD';

    let facSnap;
    try {
      facSnap = await getDoc(facilityRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `facilities/${FACILITY_ID}`);
    }

    if (!facSnap.exists()) {
      try {
        await setDoc(facilityRef, {
          id: FACILITY_ID,
          name: '',
          superAdminUid: fbUser.uid,
          superAdminEmail: email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `facilities/${FACILITY_ID}`
        );
      }
    }
  } else if (isStaffMappedAccount) {
    const staffPath = `staffUsers/${fbUser.uid}`;
    let staffSnap;
    try {
      staffSnap = await getDoc(doc(db, 'staffUsers', fbUser.uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, staffPath);
    }

    if (!staffSnap.exists() || staffSnap.data().isActive !== true) {
      await signOut(auth);
      throw new Error(
        'Akun petugas ini belum diizinkan atau sedang dinonaktifkan oleh Super Admin.'
      );
    }

    const staffData = staffSnap.data();
    staffUsername = String(staffData.username || email.split('@')[0]);
    role = (staffData.role as UserRole) || 'perawat';
    staffFullName = String(staffData.fullName || 'Petugas IGD');
    staffDefaultShift = String(staffData.defaultShift || 'Pagi');
  } else if (isGoogleProvider && fbUser.emailVerified) {
    const staffPath = `authorizedStaff/${email}`;
    let staffSnap;
    try {
      staffSnap = await getDoc(doc(db, 'authorizedStaff', email));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, staffPath);
    }

    if (!staffSnap.exists() || staffSnap.data().isActive !== true) {
      await signOut(auth);
      throw new Error(
        `Email "${email}" belum didaftarkan atau sedang dinonaktifkan oleh Super Admin (${SUPER_ADMIN_EMAIL}).`
      );
    }

    const staffData = staffSnap.data();
    role = (staffData.role as UserRole) || 'perawat';
    staffFullName =
      (staffData.fullName as string) || fbUser.displayName || 'Petugas IGD';
    staffDefaultShift = (staffData.defaultShift as string) || 'Pagi';
  } else {
    await signOut(auth);
    throw new Error('Metode masuk tidak diizinkan oleh sistem IGD.');
  }

  // Ensure / Load immutable Facility AES-256-GCM key
  const vaultPath = `facilities/${FACILITY_ID}/vault/${VAULT_DOC_ID}`;
  let vaultSnap;
  try {
    vaultSnap = await getDoc(vaultRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, vaultPath);
  }

  let keyB64 = '';
  if (vaultSnap.exists()) {
    keyB64 = String(vaultSnap.data().keyB64 || '');
  } else if (isSuperAdmin) {
    keyB64 = await generateExportableFacilityKeyBase64();
    try {
      await setDoc(vaultRef, {
        id: VAULT_DOC_ID,
        facilityId: FACILITY_ID,
        keyB64,
        createdByUid: fbUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, vaultPath);
    }
  } else {
    await signOut(auth);
    throw new Error(
      'Sistem IGD belum diaktivasi. Minta Super Admin masuk terlebih dahulu.'
    );
  }

  const vaultKey = await importFacilityKeyFromBase64(keyB64);

  let facilityDisplayName = '';
  try {
    const facSnap2 = await getDoc(facilityRef);
    if (facSnap2.exists()) {
      facilityDisplayName = String(facSnap2.data().name || '');
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `facilities/${FACILITY_ID}`);
  }

  const userPath = `users/${fbUser.uid}`;
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let profileFacility = facilityDisplayName;
  let profileName = staffFullName;
  let profileShift = staffDefaultShift;

  if (!userSnap.exists()) {
    const clinicianRoleLabel =
      role === 'super_admin'
        ? 'Super Admin IGD'
        : role === 'dokter'
        ? 'Dokter Jaga IGD'
        : role === 'bidan'
        ? 'Bidan PONEK'
        : role === 'kepala_igd'
        ? 'Kepala Shift IGD'
        : 'Perawat Triase IGD';
    try {
      await setDoc(userRef, {
        uid: fbUser.uid,
        email,
        facilityName: clampStr(facilityDisplayName, FIELD_LIMITS.facilityName),
        clinicianName: clampStr(staffFullName, FIELD_LIMITS.clinicianName),
        clinicianRole: clampStr(clinicianRoleLabel, FIELD_LIMITS.clinicianRole),
        defaultShift: clampStr(staffDefaultShift, FIELD_LIMITS.shift) || 'Pagi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else {
    const d = userSnap.data();
    profileFacility =
      String(d.facilityName || '') || facilityDisplayName;
    profileName = String(d.clinicianName || '') || staffFullName;
    profileShift = String(d.defaultShift || '') || staffDefaultShift;
  }

  const appUser: AppUser = {
    uid: fbUser.uid,
    username: staffUsername,
    email,
    fullName: profileName,
    role,
    facilityName: profileFacility,
    defaultShift: profileShift,
    isActive: true,
  };

  return { user: appUser, vaultKey };
}

export async function updateOwnClinicianProfile(
  uid: string,
  role: UserRole,
  profile: {
    facilityName: string;
    clinicianName: string;
    clinicianRole: string;
    defaultShift: string;
  }
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      facilityName: clampStr(profile.facilityName, FIELD_LIMITS.facilityName),
      clinicianName: clampStr(profile.clinicianName, FIELD_LIMITS.clinicianName),
      clinicianRole: clampStr(profile.clinicianRole, FIELD_LIMITS.clinicianRole),
      defaultShift: clampStr(profile.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  if (role === 'super_admin') {
    const facPath = `facilities/${FACILITY_ID}`;
    try {
      await updateDoc(doc(db, 'facilities', FACILITY_ID), {
        name: clampStr(profile.facilityName, FIELD_LIMITS.facilityName),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, facPath);
    }
  }
}

// --- Super Admin Username+Password Staff Management (/staffUsers) ---
export async function listStaffUsers(): Promise<StaffUserAccount[]> {
  const path = 'staffUsers';
  try {
    const q = query(
      collection(db, path),
      where('role', 'in', ['dokter', 'perawat', 'bidan', 'kepala_igd']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          username: String(data.username || ''),
          email: String(data.email || ''),
          fullName: String(data.fullName || ''),
          role: (data.role as StaffUserAccount['role']) || 'perawat',
          defaultShift: String(data.defaultShift || 'Pagi'),
          isActive: data.isActive === true,
          addedByUid: String(data.addedByUid || ''),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStaffUserAccount(
  adminUid: string,
  input: {
    username: string;
    password: string;
    fullName: string;
    role: Exclude<UserRole, 'super_admin'>;
    defaultShift: string;
  }
): Promise<StaffUserAccount> {
  const username = normalizeStaffUsername(input.username);
  if (!USERNAME_RE.test(username)) {
    throw new Error(
      'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
    );
  }
  if (!input.password || input.password.length < 6 || input.password.length > 128) {
    throw new Error('Password petugas harus 6–128 karakter.');
  }
  const fullName = clampStr(input.fullName, FIELD_LIMITS.clinicianName);
  if (!fullName) {
    throw new Error('Nama lengkap petugas wajib diisi.');
  }

  const internalEmail = staffUsernameToEmail(username);
  const secondaryAuth = await getSecondaryProvisioningAuth();
  let staffUid = '';

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      internalEmail,
      input.password
    );
    staffUid = cred.user.uid;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Aktifkan penyedia Email/Password di Firebase Console (Authentication -> Sign-in method -> Email/Password) agar Super Admin dapat membuat akun username & password petugas.'
      );
    }
    if (code === 'auth/email-already-in-use') {
      try {
        const recovered = await signInWithEmailAndPassword(
          secondaryAuth,
          internalEmail,
          input.password
        );
        staffUid = recovered.user.uid;
      } catch {
        throw new Error(
          `Username "${username}" sudah pernah digunakan sebelumnya. Gunakan username lain (mis. ${username}2) atau masukkan password lamanya untuk mengaktifkan ulang.`
        );
      }
    } else {
      throw new Error(
        err instanceof Error ? err.message : 'Gagal membuat akun petugas.'
      );
    }
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const staffPath = `staffUsers/${staffUid}`;
  const shiftClean = clampStr(input.defaultShift, FIELD_LIMITS.shift) || 'Pagi';

  try {
    const existing = await getDoc(doc(db, 'staffUsers', staffUid));
    if (existing.exists()) {
      await updateDoc(doc(db, 'staffUsers', staffUid), {
        fullName,
        role: input.role,
        defaultShift: shiftClean,
        isActive: true,
        addedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'staffUsers', staffUid), {
        uid: staffUid,
        username,
        email: internalEmail,
        fullName,
        role: input.role,
        defaultShift: shiftClean,
        isActive: true,
        addedByUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, staffPath);
  }

  const now = Date.now();
  return {
    uid: staffUid,
    username,
    email: internalEmail,
    fullName,
    role: input.role,
    defaultShift: shiftClean,
    isActive: true,
    addedByUid: adminUid,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function toggleStaffUserStatus(
  adminUid: string,
  staff: StaffUserAccount
): Promise<StaffUserAccount> {
  const path = `staffUsers/${staff.uid}`;
  const nextActive = !staff.isActive;
  try {
    await updateDoc(doc(db, 'staffUsers', staff.uid), {
      fullName: clampStr(staff.fullName, FIELD_LIMITS.clinicianName),
      role: staff.role,
      defaultShift: clampStr(staff.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
      isActive: nextActive,
      addedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return {
    ...staff,
    isActive: nextActive,
    updatedAtMs: Date.now(),
  };
}

export async function removeStaffUser(staffUid: string): Promise<void> {
  const path = `staffUsers/${staffUid}`;
  try {
    await deleteDoc(doc(db, 'staffUsers', staffUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Legacy/Optional Google Staff Allowlist (/authorizedStaff) ---
export async function listAuthorizedStaff(): Promise<AuthorizedStaffEntry[]> {
  const path = 'authorizedStaff';
  try {
    const q = query(
      collection(db, path),
      where('role', 'in', ['dokter', 'perawat', 'bidan', 'kepala_igd']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          email: String(data.email || d.id),
          fullName: String(data.fullName || ''),
          role: (data.role as AuthorizedStaffEntry['role']) || 'perawat',
          defaultShift: String(data.defaultShift || 'Pagi'),
          isActive: data.isActive === true,
          addedByUid: String(data.addedByUid || ''),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addOrUpdateAuthorizedStaff(
  adminUid: string,
  input: {
    email: string;
    fullName: string;
    role: Exclude<UserRole, 'super_admin'>;
    defaultShift: string;
  }
): Promise<AuthorizedStaffEntry> {
  const email = normalizeEmail(input.email);
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
    throw new Error('Format alamat email Google tidak valid.');
  }
  if (email === SUPER_ADMIN_EMAIL) {
    throw new Error('Email Super Admin sudah otomatis memiliki akses penuh.');
  }
  const fullName = clampStr(input.fullName, FIELD_LIMITS.clinicianName);
  if (!fullName) {
    throw new Error('Nama lengkap petugas wajib diisi.');
  }

  const ref = doc(db, 'authorizedStaff', email);
  const path = `authorizedStaff/${email}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        fullName,
        role: input.role,
        defaultShift: clampStr(input.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
        isActive: true,
        addedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        email,
        fullName,
        role: input.role,
        defaultShift: clampStr(input.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
        isActive: true,
        addedByUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  const now = Date.now();
  return {
    email,
    fullName,
    role: input.role,
    defaultShift: clampStr(input.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
    isActive: true,
    addedByUid: adminUid,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function toggleAuthorizedStaffStatus(
  adminUid: string,
  staff: AuthorizedStaffEntry
): Promise<AuthorizedStaffEntry> {
  const path = `authorizedStaff/${staff.email}`;
  const nextActive = !staff.isActive;
  try {
    await updateDoc(doc(db, 'authorizedStaff', staff.email), {
      fullName: clampStr(staff.fullName, FIELD_LIMITS.clinicianName),
      role: staff.role,
      defaultShift: clampStr(staff.defaultShift, FIELD_LIMITS.shift) || 'Pagi',
      isActive: nextActive,
      addedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return {
    ...staff,
    isActive: nextActive,
    updatedAtMs: Date.now(),
  };
}

export async function removeAuthorizedStaff(email: string): Promise<void> {
  const clean = normalizeEmail(email);
  const path = `authorizedStaff/${clean}`;
  try {
    await deleteDoc(doc(db, 'authorizedStaff', clean));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
