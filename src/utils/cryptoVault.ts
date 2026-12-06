/**
 * End-to-End AES-256-GCM Encryption Vault using Web Crypto API.
 * Derived CryptoKey is non-extractable and lives strictly in React memory.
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

export async function deriveVaultKey(
  passphrase: string,
  saltBase64: string
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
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
    false, // Non-extractable in-memory key
    ['encrypt', 'decrypt']
  );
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
  uid: string
): Promise<{ iv: string; cipher: string }> {
  const res = await encryptJsonPayload(key, `verifier:${uid}`, {
    token: VAULT_VERIFIER_TOKEN,
  });
  return { iv: res.iv, cipher: res.encryptedPayload };
}

export async function verifyVaultKey(
  key: CryptoKey,
  uid: string,
  iv: string,
  cipher: string
): Promise<boolean> {
  try {
    const decoded = await decryptJsonPayload<{ token?: string }>(
      key,
      `verifier:${uid}`,
      iv,
      cipher
    );
    return decoded?.token === VAULT_VERIFIER_TOKEN;
  } catch {
    return false;
  }
}
