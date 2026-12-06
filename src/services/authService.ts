import { AppUser, UserRole, VaultEnvelope } from '../types/triage';
import {
  createWrappedVaultForPassword,
  rewrapVaultForNewPassword,
  unwrapUserVaultKey,
  wrapExistingFacilityKeyForPassword,
} from '../utils/cryptoVault';

export interface AuthStatusResponse {
  hasSuperAdmin: boolean;
  mode: 'env' | 'bootstrap';
}

export interface LoginResult {
  token: string;
  user: AppUser;
  vault: VaultEnvelope;
  vaultKey: CryptoKey;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Permintaan gagal (${res.status}).`
    );
  }
  return data as T;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/status', { cache: 'no-store' });
  return parseJsonOrThrow<AuthStatusResponse>(res);
}

export async function bootstrapSuperAdmin(params: {
  username: string;
  password: string;
  fullName: string;
  facilityName: string;
}): Promise<LoginResult> {
  const normalizedUser = params.username.trim().toLowerCase();
  // Super Admin holds extractable key in memory solely so they can wrap the shared
  // facility key for clinician accounts they create or reset.
  const bundle = await createWrappedVaultForPassword(
    params.password,
    normalizedUser,
    true
  );

  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: normalizedUser,
      password: params.password,
      fullName: params.fullName,
      facilityName: params.facilityName,
      clientSalt: bundle.clientSalt,
      wrappedKey: bundle.wrappedKey,
      wrappedKeyIv: bundle.wrappedKeyIv,
      keyVerifierIv: bundle.keyVerifierIv,
      keyVerifierCipher: bundle.keyVerifierCipher,
    }),
  });

  const data = await parseJsonOrThrow<{
    token: string;
    user: AppUser;
    vault: VaultEnvelope;
  }>(res);

  return {
    token: data.token,
    user: data.user,
    vault: data.vault,
    vaultKey: bundle.dataKey,
  };
}

export async function loginWithUsernamePassword(
  username: string,
  password: string
): Promise<LoginResult> {
  const normalizedUser = username.trim().toLowerCase();
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: normalizedUser, password }),
  });

  const data = await parseJsonOrThrow<{
    token: string;
    user: AppUser;
    vault: VaultEnvelope;
  }>(res);

  const isSuperAdmin = data.user.role === 'super_admin';

  // First-time env-mode super admin login: initialize shared facility wrapped vault
  if (!data.vault.wrappedKey) {
    const bundle = await createWrappedVaultForPassword(
      password,
      data.user.username,
      isSuperAdmin
    );
    const initRes = await fetch('/api/auth/init-vault', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify({
        clientSalt: bundle.clientSalt,
        wrappedKey: bundle.wrappedKey,
        wrappedKeyIv: bundle.wrappedKeyIv,
        keyVerifierIv: bundle.keyVerifierIv,
        keyVerifierCipher: bundle.keyVerifierCipher,
      }),
    });
    await parseJsonOrThrow<{ ok: boolean }>(initRes);

    return {
      token: data.token,
      user: data.user,
      vault: {
        clientSalt: bundle.clientSalt,
        wrappedKey: bundle.wrappedKey,
        wrappedKeyIv: bundle.wrappedKeyIv,
        keyVerifierIv: bundle.keyVerifierIv,
        keyVerifierCipher: bundle.keyVerifierCipher,
      },
      vaultKey: bundle.dataKey,
    };
  }

  const vaultKey = await unwrapUserVaultKey({
    password,
    clientSalt: data.vault.clientSalt,
    wrappedKey: data.vault.wrappedKey,
    wrappedKeyIv: data.vault.wrappedKeyIv,
    verifierSubject: data.user.username,
    keyVerifierIv: data.vault.keyVerifierIv,
    keyVerifierCipher: data.vault.keyVerifierCipher,
    extractable: isSuperAdmin,
  });

  return {
    token: data.token,
    user: data.user,
    vault: data.vault,
    vaultKey,
  };
}

export async function changeOwnPassword(params: {
  token: string;
  username: string;
  role: UserRole;
  oldPassword: string;
  newPassword: string;
  currentVault: VaultEnvelope;
}): Promise<LoginResult> {
  const rewrapped = await rewrapVaultForNewPassword({
    oldPassword: params.oldPassword,
    newPassword: params.newPassword,
    oldClientSalt: params.currentVault.clientSalt,
    oldWrappedKey: params.currentVault.wrappedKey,
    oldWrappedKeyIv: params.currentVault.wrappedKeyIv,
    verifierSubject: params.username.trim().toLowerCase(),
    extractable: params.role === 'super_admin',
  });

  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      oldPassword: params.oldPassword,
      newPassword: params.newPassword,
      newClientSalt: rewrapped.clientSalt,
      newWrappedKey: rewrapped.wrappedKey,
      newWrappedKeyIv: rewrapped.wrappedKeyIv,
      newKeyVerifierIv: rewrapped.keyVerifierIv,
      newKeyVerifierCipher: rewrapped.keyVerifierCipher,
    }),
  });

  const data = await parseJsonOrThrow<{
    token: string;
    user: AppUser;
    vault: VaultEnvelope;
  }>(res);

  return {
    token: data.token,
    user: data.user,
    vault: data.vault,
    vaultKey: rewrapped.dataKey,
  };
}

export async function updateOwnProfile(
  token: string,
  profile: { facilityName: string; fullName: string; defaultShift: string }
): Promise<AppUser> {
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(profile),
  });
  const data = await parseJsonOrThrow<{ user: AppUser }>(res);
  return data.user;
}

// --- Super Admin User Management ---
export async function listManagedUsers(token: string): Promise<AppUser[]> {
  const res = await fetch('/api/admin/users', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ users: AppUser[] }>(res);
  return data.users;
}

export async function createManagedUser(
  token: string,
  facilityKey: CryptoKey,
  input: {
    username: string;
    password: string;
    fullName: string;
    role: Exclude<UserRole, 'super_admin'>;
    facilityName: string;
    defaultShift: string;
  }
): Promise<AppUser> {
  const normalizedUsername = input.username.trim().toLowerCase();
  const bundle = await wrapExistingFacilityKeyForPassword(
    facilityKey,
    input.password,
    normalizedUsername
  );

  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      username: normalizedUsername,
      password: input.password,
      fullName: input.fullName,
      role: input.role,
      facilityName: input.facilityName,
      defaultShift: input.defaultShift,
      clientSalt: bundle.clientSalt,
      wrappedKey: bundle.wrappedKey,
      wrappedKeyIv: bundle.wrappedKeyIv,
      keyVerifierIv: bundle.keyVerifierIv,
      keyVerifierCipher: bundle.keyVerifierCipher,
    }),
  });
  const data = await parseJsonOrThrow<{ user: AppUser }>(res);
  return data.user;
}

export async function toggleManagedUserStatus(
  token: string,
  userId: string,
  isActive: boolean
): Promise<AppUser> {
  const res = await fetch(
    `/api/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive }),
    }
  );
  const data = await parseJsonOrThrow<{ user: AppUser }>(res);
  return data.user;
}

export async function resetManagedUserPassword(
  token: string,
  facilityKey: CryptoKey,
  userId: string,
  username: string,
  newPassword: string
): Promise<AppUser> {
  const bundle = await wrapExistingFacilityKeyForPassword(
    facilityKey,
    newPassword,
    username.trim().toLowerCase()
  );

  const res = await fetch(
    `/api/admin/users/${encodeURIComponent(userId)}/password`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        password: newPassword,
        clientSalt: bundle.clientSalt,
        wrappedKey: bundle.wrappedKey,
        wrappedKeyIv: bundle.wrappedKeyIv,
        keyVerifierIv: bundle.keyVerifierIv,
        keyVerifierCipher: bundle.keyVerifierCipher,
      }),
    }
  );
  const data = await parseJsonOrThrow<{ user: AppUser }>(res);
  return data.user;
}

export async function deleteManagedUser(
  token: string,
  userId: string
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}
