/**
 * End-to-End AES-256-GCM Encryption Vault using Web Crypto API.
 * User data keys are wrapped with PBKDF2(password, clientSalt) on the client
 * and held strictly as non-extractable CryptoKeys in React memory.
 */

const VAULT_VERIFIER_TOKEN = 'TRIASEMED_VAULT_VERIFIED_V1';
const PBKDF2_ITERATIONS = 210000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

async function deriveKeyWrappingKey(
  password: string,
  saltBase64: string
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const saltBytes = base64ToBytes(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

export interface WrappedVaultBundle {
  dataKey: CryptoKey;
  clientSalt: string;
  wrappedKey: string;
  wrappedKeyIv: string;
  keyVerifierIv: string;
  keyVerifierCipher: string;
}

/**
 * Generates a fresh 256-bit AES-GCM data key, wraps it using password-derived KEK,
 * and returns a non-extractable runtime CryptoKey plus server-storable wrapped metadata.
 */
export async function createWrappedVaultForPassword(
  password: string,
  verifierSubject: string
): Promise<WrappedVaultBundle> {
  const clientSalt = generateSaltBase64();
  const kek = await deriveKeyWrappingKey(password, clientSalt);

  // Temporarily extractable solely to wrap for storage, then re-unwrapped as non-extractable
  const tempDataKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const wrappedKeyIvBytes = new Uint8Array(12);
  crypto.getRandomValues(wrappedKeyIvBytes);

  const wrappedBuf = await crypto.subtle.wrapKey(
    'raw',
    tempDataKey,
    kek,
    { name: 'AES-GCM', iv: toArrayBuffer(wrappedKeyIvBytes), tagLength: 128 }
  );

  const wrappedKey = bytesToBase64(new Uint8Array(wrappedBuf));
  const wrappedKeyIv = bytesToBase64(wrappedKeyIvBytes);

  // Import non-extractable key for runtime memory use
  const dataKey = await crypto.subtle.unwrapKey(
    'raw',
    toArrayBuffer(base64ToBytes(wrappedKey)),
    kek,
    { name: 'AES-GCM', iv: toArrayBuffer(wrappedKeyIvBytes), tagLength: 128 },
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const verifier = await createKeyVerifier(dataKey, verifierSubject);

  return {
    dataKey,
    clientSalt,
    wrappedKey,
    wrappedKeyIv,
    keyVerifierIv: verifier.iv,
    keyVerifierCipher: verifier.cipher,
  };
}

/**
 * Unwraps the user's AES-256-GCM vault key in React memory using their login password.
 */
export async function unwrapUserVaultKey(params: {
  password: string;
  clientSalt: string;
  wrappedKey: string;
  wrappedKeyIv: string;
  verifierSubject: string;
  keyVerifierIv: string;
  keyVerifierCipher: string;
}): Promise<CryptoKey> {
  const kek = await deriveKeyWrappingKey(params.password, params.clientSalt);
  const ivBytes = base64ToBytes(params.wrappedKeyIv);
  const wrappedBytes = base64ToBytes(params.wrappedKey);

  const dataKey = await crypto.subtle.unwrapKey(
    'raw',
    toArrayBuffer(wrappedBytes),
    kek,
    { name: 'AES-GCM', iv: toArrayBuffer(ivBytes), tagLength: 128 },
    { name: 'AES-GCM', length: 256 },
    false, // Non-extractable in React memory
    ['encrypt', 'decrypt']
  );

  const verified = await verifyVaultKey(
    dataKey,
    params.verifierSubject,
    params.keyVerifierIv,
    params.keyVerifierCipher
  );
  if (!verified) {
    throw new Error('Verifikasi kunci enkripsi gagal.');
  }

  return dataKey;
}

/**
 * Re-wraps an existing user's AES-256-GCM data key under a new password
 * so previously encrypted records remain readable after self-service password change.
 */
export async function rewrapVaultForNewPassword(params: {
  oldPassword: string;
  newPassword: string;
  oldClientSalt: string;
  oldWrappedKey: string;
  oldWrappedKeyIv: string;
  verifierSubject: string;
}): Promise<WrappedVaultBundle> {
  const oldKek = await deriveKeyWrappingKey(
    params.oldPassword,
    params.oldClientSalt
  );
  const tempKey = await crypto.subtle.unwrapKey(
    'raw',
    toArrayBuffer(base64ToBytes(params.oldWrappedKey)),
    oldKek,
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(base64ToBytes(params.oldWrappedKeyIv)),
      tagLength: 128,
    },
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const newClientSalt = generateSaltBase64();
  const newKek = await deriveKeyWrappingKey(params.newPassword, newClientSalt);
  const newIv = new Uint8Array(12);
  crypto.getRandomValues(newIv);

  const newWrappedBuf = await crypto.subtle.wrapKey('raw', tempKey, newKek, {
    name: 'AES-GCM',
    iv: toArrayBuffer(newIv),
    tagLength: 128,
  });

  const wrappedKey = bytesToBase64(new Uint8Array(newWrappedBuf));
  const wrappedKeyIv = bytesToBase64(newIv);

  const nonExtractableKey = await crypto.subtle.unwrapKey(
    'raw',
    toArrayBuffer(base64ToBytes(wrappedKey)),
    newKek,
    { name: 'AES-GCM', iv: toArrayBuffer(newIv), tagLength: 128 },
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const verifier = await createKeyVerifier(
    nonExtractableKey,
    params.verifierSubject
  );

  return {
    dataKey: nonExtractableKey,
    clientSalt: newClientSalt,
    wrappedKey,
    wrappedKeyIv,
    keyVerifierIv: verifier.iv,
    keyVerifierCipher: verifier.cipher,
  };
}

export async function encryptJsonPayload(
  key: CryptoKey,
  aad: string,
  data: unknown
): Promise<{ iv: string; encryptedPayload: string }> {
  const encoder = new TextEncoder();
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const plaintext = encoder.encode(JSON.stringify(data));
  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: encoder.encode(aad),
      tagLength: 128,
    },
    key,
    plaintext
  );

  return {
    iv: bytesToBase64(iv),
    encryptedPayload: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptJsonPayload<T>(
  key: CryptoKey,
  aad: string,
  ivBase64: string,
  cipherBase64: string
): Promise<T> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const iv = base64ToBytes(ivBase64);
  const cipherBytes = base64ToBytes(cipherBase64);

  const plainBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: encoder.encode(aad),
      tagLength: 128,
    },
    key,
    toArrayBuffer(cipherBytes)
  );

  return JSON.parse(decoder.decode(plainBuffer)) as T;
}

export async function createKeyVerifier(
  key: CryptoKey,
  subject: string
): Promise<{ iv: string; cipher: string }> {
  const res = await encryptJsonPayload(key, `verifier:${subject}`, {
    token: VAULT_VERIFIER_TOKEN,
  });
  return { iv: res.iv, cipher: res.encryptedPayload };
}

export async function verifyVaultKey(
  key: CryptoKey,
  subject: string,
  iv: string,
  cipher: string
): Promise<boolean> {
  try {
    const decoded = await decryptJsonPayload<{ token?: string }>(
      key,
      `verifier:${subject}`,
      iv,
      cipher
    );
    return decoded?.token === VAULT_VERIFIER_TOKEN;
  } catch {
    return false;
  }
}
