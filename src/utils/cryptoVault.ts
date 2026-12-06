/**
 * End-to-End AES-256-GCM Encryption Vault using Web Crypto API.
 * Patient PII payloads are encrypted client-side before storing in Firestore
 * so no plaintext medical records are exposed in Firestore documents or queries.
 */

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

/**
 * Generates a fresh 256-bit AES-GCM facility key encoded in Base64
 * for storage inside the rules-protected /facilities/igd_main/vault/main doc.
 */
export async function generateExportableFacilityKeyBase64(): Promise<string> {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  return bytesToBase64(raw);
}

/**
 * Imports the shared 256-bit AES-GCM facility key as a non-extractable
 * CryptoKey strictly held in React memory for runtime encrypt/decrypt.
 */
export async function importFacilityKeyFromBase64(
  keyBase64: string
): Promise<CryptoKey> {
  const rawBytes = base64ToBytes(keyBase64.trim());
  if (rawBytes.byteLength !== 32) {
    throw new Error('Panjang kunci enkripsi fasilitas tidak valid.');
  }
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawBytes),
    { name: 'AES-GCM', length: 256 },
    false,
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
