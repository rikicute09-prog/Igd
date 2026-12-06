import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral fallback only for session signing if SESSION_SECRET env var is omitted
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const VALID_ROLES = new Set([
  'super_admin',
  'dokter',
  'perawat',
  'bidan',
  'kepala_igd',
]);
const CLINICIAN_ROLES = new Set(['dokter', 'perawat', 'bidan', 'kepala_igd']);
const VALID_TRIAGE_LEVELS = new Set([
  'merah',
  'oranye',
  'kuning',
  'hijau',
  'biru',
]);
const VALID_ASSESSMENT_MODES = new Set([
  'pediatri_0_18',
  'dewasa',
  'geriatri',
  'kebidanan',
]);
const VALID_CASE_CATEGORIES = new Set([
  'trauma',
  'kardiovaskular',
  'respirasi',
  'neurologi',
  'pediatri',
  'obgyn',
  'infeksi',
  'keracunan_psikiatri',
]);

const USERNAME_RE = /^[a-z0-9_.-]{3,40}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

interface DbUserRow {
  id: string;
  username: string;
  full_name: string;
  role: string;
  facility_name: string;
  default_shift: string;
  password_hash: string;
  client_salt: string;
  wrapped_key: string;
  wrapped_key_iv: string;
  key_verifier_iv: string;
  key_verifier_cipher: string;
  is_active: number;
  token_version: number;
  created_by: string;
  created_at: number;
  updated_at: number;
}

interface DbTriageRow {
  id: string;
  owner_id: string;
  encryption_version: string;
  iv: string;
  encrypted_payload: string;
  triage_level: string;
  assessment_mode: string;
  case_category: string;
  record_state: string;
  created_at: number;
  updated_at: number;
}

interface AuthTokenPayload {
  uid: string;
  username: string;
  role: string;
  tv: number;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: DbUserRow;
}

// --- Database Setup (Node built-in SQLite with parameterized queries) ---
const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'triasemed.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    facility_name TEXT NOT NULL DEFAULT '',
    default_shift TEXT NOT NULL DEFAULT 'Pagi',
    password_hash TEXT NOT NULL,
    client_salt TEXT NOT NULL DEFAULT '',
    wrapped_key TEXT NOT NULL DEFAULT '',
    wrapped_key_iv TEXT NOT NULL DEFAULT '',
    key_verifier_iv TEXT NOT NULL DEFAULT '',
    key_verifier_cipher TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL DEFAULT 'system',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS triage_records (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    encryption_version TEXT NOT NULL DEFAULT 'aes-gcm-256-v1',
    iv TEXT NOT NULL,
    encrypted_payload TEXT NOT NULL,
    triage_level TEXT NOT NULL,
    assessment_mode TEXT NOT NULL,
    case_category TEXT NOT NULL,
    record_state TEXT NOT NULL DEFAULT 'editable',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_triage_owner_updated
    ON triage_records (owner_id, updated_at DESC);

  CREATE INDEX IF NOT EXISTS idx_triage_updated
    ON triage_records (updated_at DESC);
`);

// --- Crypto & Password Helpers ---
function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const keyBuf = Buffer.from(hexKey, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signAuthToken(user: DbUserRow): string {
  const now = Date.now();
  const payload: AuthTokenPayload = {
    uid: user.id,
    username: user.username,
    role: user.role,
    tv: user.token_version,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyAuthToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as AuthTokenPayload;
    if (
      !decoded ||
      typeof decoded.uid !== 'string' ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.tv !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function getEnvSuperAdminConfig(): {
  configured: boolean;
  username: string;
  password: string;
} {
  const envPass = process.env.SUPER_ADMIN_PASSWORD?.trim() || '';
  const envUser = normalizeUsername(
    process.env.SUPER_ADMIN_USERNAME || 'superadmin'
  );
  if (envPass.length > 0 && USERNAME_RE.test(envUser)) {
    return { configured: true, username: envUser, password: envPass };
  }
  return { configured: false, username: '', password: '' };
}

function serializeUserPublic(user: DbUserRow) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
    facilityName: user.facility_name,
    defaultShift: user.default_shift,
    isActive: user.is_active === 1,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

function serializeUserVault(user: DbUserRow) {
  return {
    clientSalt: user.client_salt,
    wrappedKey: user.wrapped_key,
    wrappedKeyIv: user.wrapped_key_iv,
    keyVerifierIv: user.key_verifier_iv,
    keyVerifierCipher: user.key_verifier_cipher,
  };
}

function serializeTriageRow(row: DbTriageRow) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    encryptionVersion: row.encryption_version,
    iv: row.iv,
    encryptedPayload: row.encrypted_payload,
    triageLevel: row.triage_level,
    assessmentMode: row.assessment_mode,
    caseCategory: row.case_category,
    recordState: row.record_state,
    createdAtMs: row.created_at,
    updatedAtMs: row.updated_at,
  };
}

// --- Real-Time Facility SSE Subscribers ---
interface SseClient {
  res: Response;
  tokenVersion: number;
}
const sseSubscribers = new Map<string, Set<SseClient>>();

function fetchFacilityEncryptedRecords() {
  const rows = db
    .prepare(
      `SELECT id, owner_id, encryption_version, iv, encrypted_payload,
              triage_level, assessment_mode, case_category, record_state,
              created_at, updated_at
       FROM triage_records
       ORDER BY updated_at DESC
       LIMIT 200`
    )
    .all() as unknown as DbTriageRow[];
  return rows.map(serializeTriageRow);
}

function broadcastRecordsToAllStreams() {
  if (sseSubscribers.size === 0) return;
  const records = fetchFacilityEncryptedRecords();
  const payload = `event: records\ndata: ${JSON.stringify(records)}\n\n`;
  for (const [uid, clients] of sseSubscribers.entries()) {
    for (const client of clients) {
      try {
        client.res.write(payload);
      } catch {
        clients.delete(client);
      }
    }
    if (clients.size === 0) {
      sseSubscribers.delete(uid);
    }
  }
}

function disconnectUserStreams(ownerId: string) {
  const clients = sseSubscribers.get(ownerId);
  if (!clients) return;
  for (const client of clients) {
    try {
      client.res.write('event: revoked\ndata: {"reason":"session_revoked"}\n\n');
      client.res.end();
    } catch {
      // Ignore closed sockets
    }
  }
  sseSubscribers.delete(ownerId);
}

// --- Rate Limiter for Login / Bootstrap ---
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_FAILS = 10;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < RATE_MAX_FAILS;
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearRateLimit(key: string) {
  loginAttempts.delete(key);
}

// --- Express App ---
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir.' });
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(payload.uid) as unknown as DbUserRow | undefined;

  if (!user || user.is_active !== 1 || user.token_version !== payload.tv) {
    res
      .status(401)
      .json({ error: 'Akun dinonaktifkan atau sesi telah dicabut.' });
    return;
  }

  req.authUser = user;
  next();
}

function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res
      .status(403)
      .json({ error: 'Hanya Super Admin yang memiliki akses ini.' });
    return;
  }
  next();
}

// --- Auth Endpoints ---
app.get('/api/auth/status', (_req, res) => {
  const envAdmin = getEnvSuperAdminConfig();
  if (envAdmin.configured) {
    res.json({ hasSuperAdmin: true, mode: 'env' });
    return;
  }
  const row = db
    .prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1")
    .get() as unknown as { id: string } | undefined;
  res.json({ hasSuperAdmin: Boolean(row), mode: 'bootstrap' });
});

app.post('/api/auth/bootstrap-admin', (req, res) => {
  const envAdmin = getEnvSuperAdminConfig();
  if (envAdmin.configured) {
    res.status(403).json({
      error:
        'Super Admin sudah dikonfigurasi melalui pengaturan Secrets server.',
    });
    return;
  }

  const rateKey = `bootstrap:${req.ip || 'unknown'}`;
  if (!checkRateLimit(rateKey)) {
    res
      .status(429)
      .json({ error: 'Terlalu banyak percobaan. Coba beberapa menit lagi.' });
    return;
  }

  const {
    username: rawUsername,
    password,
    fullName,
    facilityName,
    clientSalt,
    wrappedKey,
    wrappedKeyIv,
    keyVerifierIv,
    keyVerifierCipher,
  } = req.body ?? {};

  const username = normalizeUsername(rawUsername);
  if (!USERNAME_RE.test(username)) {
    res.status(400).json({
      error:
        'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
    });
    return;
  }
  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128
  ) {
    res.status(400).json({ error: 'Password minimal 8 karakter.' });
    return;
  }
  if (
    typeof clientSalt !== 'string' ||
    clientSalt.length < 16 ||
    typeof wrappedKey !== 'string' ||
    wrappedKey.length < 16 ||
    typeof wrappedKeyIv !== 'string' ||
    wrappedKeyIv.length < 12 ||
    typeof keyVerifierIv !== 'string' ||
    keyVerifierIv.length < 12 ||
    typeof keyVerifierCipher !== 'string' ||
    keyVerifierCipher.length < 16
  ) {
    res.status(400).json({ error: 'Parameter kunci enkripsi tidak valid.' });
    return;
  }

  const now = Date.now();
  const pwHash = hashPassword(password);
  const safeFullName = clampString(fullName, 120) || 'Super Admin IGD';
  const safeFacility = clampString(facilityName, 150);

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db
      .prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1")
      .get();
    if (existing) {
      db.exec('ROLLBACK');
      recordFailedAttempt(rateKey);
      res.status(409).json({
        error: 'Akun Super Admin sudah diaktivasi sebelumnya.',
      });
      return;
    }

    db.prepare(
      `INSERT INTO users (
        id, username, full_name, role, facility_name, default_shift,
        password_hash, client_salt, wrapped_key, wrapped_key_iv,
        key_verifier_iv, key_verifier_cipher, is_active, token_version,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 'super_admin', ?, 'Pagi', ?, ?, ?, ?, ?, ?, 1, 1, 'bootstrap', ?, ?)`
    ).run(
      'super_admin',
      username,
      safeFullName,
      safeFacility,
      pwHash,
      clampString(clientSalt, 64),
      clampString(wrappedKey, 256),
      clampString(wrappedKeyIv, 64),
      clampString(keyVerifierIv, 64),
      clampString(keyVerifierCipher, 256),
      now,
      now
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Gagal mengaktivasi Super Admin.' });
    return;
  }

  clearRateLimit(rateKey);
  const createdUser = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get('super_admin') as unknown as DbUserRow;
  const token = signAuthToken(createdUser);
  res.status(201).json({
    token,
    user: serializeUserPublic(createdUser),
    vault: serializeUserVault(createdUser),
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username: rawUsername, password } = req.body ?? {};
  const username = normalizeUsername(rawUsername);
  const rateKey = `login:${req.ip || 'unknown'}:${username}`;

  if (!checkRateLimit(rateKey)) {
    res.status(429).json({
      error:
        'Terlalu banyak percobaan login gagal. Tunggu beberapa menit sebelum mencoba lagi.',
    });
    return;
  }

  if (
    !USERNAME_RE.test(username) ||
    typeof password !== 'string' ||
    password.length === 0 ||
    password.length > 128
  ) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }

  const envAdmin = getEnvSuperAdminConfig();

  // Configured env Super Admin always overrides DB super_admin credential
  if (envAdmin.configured && username === envAdmin.username) {
    if (!timingSafeStringMatch(password, envAdmin.password)) {
      recordFailedAttempt(rateKey);
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    const now = Date.now();
    let adminUser = db
      .prepare("SELECT * FROM users WHERE id = 'super_admin'")
      .get() as unknown as DbUserRow | undefined;

    if (!adminUser) {
      db.prepare(
        `INSERT INTO users (
          id, username, full_name, role, facility_name, default_shift,
          password_hash, client_salt, wrapped_key, wrapped_key_iv,
          key_verifier_iv, key_verifier_cipher, is_active, token_version,
          created_by, created_at, updated_at
        ) VALUES ('super_admin', ?, 'Super Admin IGD', 'super_admin', '', 'Pagi', '', '', '', '', '', '', 1, 1, 'env', ?, ?)`
      ).run(envAdmin.username, now, now);
      adminUser = db
        .prepare("SELECT * FROM users WHERE id = 'super_admin'")
        .get() as unknown as DbUserRow;
    } else if (adminUser.username !== envAdmin.username) {
      db.prepare(
        "UPDATE users SET username = ?, updated_at = ? WHERE id = 'super_admin'"
      ).run(envAdmin.username, now);
      adminUser = db
        .prepare("SELECT * FROM users WHERE id = 'super_admin'")
        .get() as unknown as DbUserRow;
    }

    clearRateLimit(rateKey);
    const token = signAuthToken(adminUser);
    res.json({
      token,
      user: serializeUserPublic(adminUser),
      vault: serializeUserVault(adminUser),
    });
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(username) as unknown as DbUserRow | undefined;

  if (!user || !user.password_hash || !verifyPasswordHash(password, user.password_hash)) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({
      error:
        'Akun Anda sedang dinonaktifkan oleh Super Admin. Hubungi Super Admin IGD.',
    });
    return;
  }

  clearRateLimit(rateKey);
  const token = signAuthToken(user);
  res.json({
    token,
    user: serializeUserPublic(user),
    vault: serializeUserVault(user),
  });
});

app.post('/api/auth/init-vault', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (user.wrapped_key && user.wrapped_key.length > 0) {
    res.status(409).json({ error: 'Kunci enkripsi sudah diinisialisasi.' });
    return;
  }

  const {
    clientSalt,
    wrappedKey,
    wrappedKeyIv,
    keyVerifierIv,
    keyVerifierCipher,
  } = req.body ?? {};

  if (
    typeof clientSalt !== 'string' ||
    clientSalt.length < 16 ||
    typeof wrappedKey !== 'string' ||
    wrappedKey.length < 16 ||
    typeof wrappedKeyIv !== 'string' ||
    wrappedKeyIv.length < 12 ||
    typeof keyVerifierIv !== 'string' ||
    keyVerifierIv.length < 12 ||
    typeof keyVerifierCipher !== 'string' ||
    keyVerifierCipher.length < 16
  ) {
    res.status(400).json({ error: 'Parameter kunci enkripsi tidak valid.' });
    return;
  }

  db.prepare(
    `UPDATE users
     SET client_salt = ?, wrapped_key = ?, wrapped_key_iv = ?,
         key_verifier_iv = ?, key_verifier_cipher = ?, updated_at = ?
     WHERE id = ? AND wrapped_key = ''`
  ).run(
    clampString(clientSalt, 64),
    clampString(wrappedKey, 256),
    clampString(wrappedKeyIv, 64),
    clampString(keyVerifierIv, 64),
    clampString(keyVerifierCipher, 256),
    Date.now(),
    user.id
  );

  res.json({ ok: true });
});

app.post(
  '/api/auth/change-password',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const envAdmin = getEnvSuperAdminConfig();
    if (envAdmin.configured && user.id === 'super_admin') {
      res.status(400).json({
        error:
          'Password Super Admin diatur melalui variabel Secrets server.',
      });
      return;
    }

    const {
      oldPassword,
      newPassword,
      newClientSalt,
      newWrappedKey,
      newWrappedKeyIv,
      newKeyVerifierIv,
      newKeyVerifierCipher,
    } = req.body ?? {};

    if (
      typeof oldPassword !== 'string' ||
      !verifyPasswordHash(oldPassword, user.password_hash)
    ) {
      res.status(401).json({ error: 'Password lama tidak sesuai.' });
      return;
    }
    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (
      typeof newClientSalt !== 'string' ||
      newClientSalt.length < 16 ||
      typeof newWrappedKey !== 'string' ||
      newWrappedKey.length < 16 ||
      typeof newWrappedKeyIv !== 'string' ||
      newWrappedKeyIv.length < 12 ||
      typeof newKeyVerifierIv !== 'string' ||
      newKeyVerifierIv.length < 12 ||
      typeof newKeyVerifierCipher !== 'string' ||
      newKeyVerifierCipher.length < 16
    ) {
      res.status(400).json({ error: 'Parameter kunci enkripsi baru tidak valid.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    const now = Date.now();
    const nextTv = user.token_version + 1;

    db.prepare(
      `UPDATE users
       SET password_hash = ?, client_salt = ?, wrapped_key = ?, wrapped_key_iv = ?,
           key_verifier_iv = ?, key_verifier_cipher = ?, token_version = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      newHash,
      clampString(newClientSalt, 64),
      clampString(newWrappedKey, 256),
      clampString(newWrappedKeyIv, 64),
      clampString(newKeyVerifierIv, 64),
      clampString(newKeyVerifierCipher, 256),
      nextTv,
      now,
      user.id
    );

    const updatedUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(user.id) as unknown as DbUserRow;
    const token = signAuthToken(updatedUser);

    res.json({
      token,
      user: serializeUserPublic(updatedUser),
      vault: serializeUserVault(updatedUser),
    });
  }
);

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { facilityName, fullName, defaultShift } = req.body ?? {};
  const now = Date.now();

  db.prepare(
    `UPDATE users
     SET facility_name = ?, full_name = ?, default_shift = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    clampString(facilityName ?? user.facility_name, 150),
    clampString(fullName ?? user.full_name, 120) || user.full_name,
    clampString(defaultShift ?? user.default_shift, 40) || 'Pagi',
    now,
    user.id
  );

  const updated = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(user.id) as unknown as DbUserRow;
  res.json({ user: serializeUserPublic(updated) });
});

// --- Super Admin User Management Endpoints ---
app.get(
  '/api/admin/users',
  requireAuth,
  requireSuperAdmin,
  (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, full_name, role, facility_name, default_shift,
                is_active, created_at, updated_at
         FROM users
         ORDER BY CASE WHEN role = 'super_admin' THEN 0 ELSE 1 END, created_at DESC`
      )
      .all() as unknown as DbUserRow[];
    res.json({ users: rows.map(serializeUserPublic) });
  }
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireSuperAdmin,
  (req: AuthenticatedRequest, res) => {
    const {
      username: rawUsername,
      password,
      fullName,
      role,
      facilityName,
      defaultShift,
      clientSalt,
      wrappedKey,
      wrappedKeyIv,
      keyVerifierIv,
      keyVerifierCipher,
    } = req.body ?? {};

    const username = normalizeUsername(rawUsername);
    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error:
          'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      res.status(400).json({ error: 'Password minimal 8 karakter.' });
      return;
    }
    if (typeof role !== 'string' || !CLINICIAN_ROLES.has(role)) {
      res.status(400).json({ error: 'Peran petugas tidak valid.' });
      return;
    }
    const safeFullName = clampString(fullName, 120);
    if (!safeFullName) {
      res.status(400).json({ error: 'Nama lengkap petugas wajib diisi.' });
      return;
    }
    if (
      typeof clientSalt !== 'string' ||
      clientSalt.length < 16 ||
      typeof wrappedKey !== 'string' ||
      wrappedKey.length < 16 ||
      typeof wrappedKeyIv !== 'string' ||
      wrappedKeyIv.length < 12 ||
      typeof keyVerifierIv !== 'string' ||
      keyVerifierIv.length < 12 ||
      typeof keyVerifierCipher !== 'string' ||
      keyVerifierCipher.length < 16
    ) {
      res.status(400).json({ error: 'Parameter kunci enkripsi tidak valid.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(username);
    if (existing) {
      res.status(409).json({ error: 'Username sudah terdaftar.' });
      return;
    }

    const userId = `usr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const now = Date.now();
    const pwHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (
        id, username, full_name, role, facility_name, default_shift,
        password_hash, client_salt, wrapped_key, wrapped_key_iv,
        key_verifier_iv, key_verifier_cipher, is_active, token_version,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)`
    ).run(
      userId,
      username,
      safeFullName,
      role,
      clampString(facilityName, 150) || req.authUser!.facility_name,
      clampString(defaultShift, 40) || 'Pagi',
      pwHash,
      clampString(clientSalt, 64),
      clampString(wrappedKey, 256),
      clampString(wrappedKeyIv, 64),
      clampString(keyVerifierIv, 64),
      clampString(keyVerifierCipher, 256),
      req.authUser!.id,
      now,
      now
    );

    const created = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as DbUserRow;
    res.status(201).json({ user: serializeUserPublic(created) });
  }
);

app.patch(
  '/api/admin/users/:id/status',
  requireAuth,
  requireSuperAdmin,
  (req: AuthenticatedRequest, res) => {
    const targetId = req.params.id;
    if (!SAFE_ID_RE.test(targetId) || targetId === 'super_admin') {
      res.status(400).json({ error: 'Akun target tidak dapat diubah statusnya.' });
      return;
    }

    const target = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetId) as unknown as DbUserRow | undefined;
    if (!target || target.role === 'super_admin') {
      res.status(404).json({ error: 'Akun petugas tidak ditemukan.' });
      return;
    }

    const active = req.body?.isActive === true ? 1 : 0;
    const now = Date.now();
    const nextTv = active === 0 ? target.token_version + 1 : target.token_version;

    db.prepare(
      'UPDATE users SET is_active = ?, token_version = ?, updated_at = ? WHERE id = ?'
    ).run(active, nextTv, now, targetId);

    if (active === 0) {
      disconnectUserStreams(targetId);
    }

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetId) as unknown as DbUserRow;
    res.json({ user: serializeUserPublic(updated) });
  }
);

app.patch(
  '/api/admin/users/:id/password',
  requireAuth,
  requireSuperAdmin,
  (req: AuthenticatedRequest, res) => {
    const targetId = req.params.id;
    if (!SAFE_ID_RE.test(targetId) || targetId === 'super_admin') {
      res.status(400).json({ error: 'Akun target tidak valid.' });
      return;
    }

    const target = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetId) as unknown as DbUserRow | undefined;
    if (!target || target.role === 'super_admin') {
      res.status(404).json({ error: 'Akun petugas tidak ditemukan.' });
      return;
    }

    const {
      password,
      clientSalt,
      wrappedKey,
      wrappedKeyIv,
      keyVerifierIv,
      keyVerifierCipher,
    } = req.body ?? {};

    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (
      typeof clientSalt !== 'string' ||
      clientSalt.length < 16 ||
      typeof wrappedKey !== 'string' ||
      wrappedKey.length < 16 ||
      typeof wrappedKeyIv !== 'string' ||
      wrappedKeyIv.length < 12 ||
      typeof keyVerifierIv !== 'string' ||
      keyVerifierIv.length < 12 ||
      typeof keyVerifierCipher !== 'string' ||
      keyVerifierCipher.length < 16
    ) {
      res.status(400).json({ error: 'Parameter kunci enkripsi tidak valid.' });
      return;
    }

    const pwHash = hashPassword(password);
    const now = Date.now();
    const nextTv = target.token_version + 1;

    db.prepare(
      `UPDATE users
       SET password_hash = ?, client_salt = ?, wrapped_key = ?, wrapped_key_iv = ?,
           key_verifier_iv = ?, key_verifier_cipher = ?, token_version = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      pwHash,
      clampString(clientSalt, 64),
      clampString(wrappedKey, 256),
      clampString(wrappedKeyIv, 64),
      clampString(keyVerifierIv, 64),
      clampString(keyVerifierCipher, 256),
      nextTv,
      now,
      targetId
    );

    disconnectUserStreams(targetId);

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetId) as unknown as DbUserRow;
    res.json({ user: serializeUserPublic(updated) });
  }
);

app.delete(
  '/api/admin/users/:id',
  requireAuth,
  requireSuperAdmin,
  (req: AuthenticatedRequest, res) => {
    const targetId = req.params.id;
    if (!SAFE_ID_RE.test(targetId) || targetId === 'super_admin') {
      res.status(400).json({ error: 'Akun Super Admin tidak dapat dihapus.' });
      return;
    }

    const target = db
      .prepare('SELECT id, role FROM users WHERE id = ?')
      .get(targetId) as unknown as { id: string; role: string } | undefined;
    if (!target || target.role === 'super_admin') {
      res.status(404).json({ error: 'Akun petugas tidak ditemukan.' });
      return;
    }

    disconnectUserStreams(targetId);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        "UPDATE triage_records SET owner_id = 'super_admin' WHERE owner_id = ?"
      ).run(targetId);
      db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Delete user error:', err);
      res.status(500).json({ error: 'Gagal menghapus akun petugas.' });
      return;
    }

    broadcastRecordsToAllStreams();
    res.json({ ok: true });
  }
);

// --- Encrypted Triage Records & Real-Time SSE Endpoints ---
app.get('/api/triage', requireAuth, (_req: AuthenticatedRequest, res) => {
  res.json({ records: fetchFacilityEncryptedRecords() });
});

app.get('/api/triage/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const client: SseClient = { res, tokenVersion: user.token_version };
  let set = sseSubscribers.get(user.id);
  if (!set) {
    set = new Set();
    sseSubscribers.set(user.id, set);
  }
  set.add(client);

  // Send immediate encrypted facility snapshot
  const initialRecords = fetchFacilityEncryptedRecords();
  res.write(`event: records\ndata: ${JSON.stringify(initialRecords)}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    set?.delete(client);
    if (set && set.size === 0) {
      sseSubscribers.delete(user.id);
    }
  });
});

function validateEncryptedTriageBody(body: Record<string, unknown>) {
  const {
    id,
    encryptionVersion,
    iv,
    encryptedPayload,
    triageLevel,
    assessmentMode,
    caseCategory,
  } = body;

  if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
    return 'ID rekam tidak valid.';
  }
  if (encryptionVersion !== 'aes-gcm-256-v1') {
    return 'Versi enkripsi tidak valid.';
  }
  if (typeof iv !== 'string' || iv.length < 12 || iv.length > 64) {
    return 'IV enkripsi tidak valid.';
  }
  if (
    typeof encryptedPayload !== 'string' ||
    encryptedPayload.length < 16 ||
    encryptedPayload.length > 65536
  ) {
    return 'Payload terenkripsi di luar batas ukuran.';
  }
  if (typeof triageLevel !== 'string' || !VALID_TRIAGE_LEVELS.has(triageLevel)) {
    return 'Prioritas triase tidak valid.';
  }
  if (
    typeof assessmentMode !== 'string' ||
    !VALID_ASSESSMENT_MODES.has(assessmentMode)
  ) {
    return 'Kelompok pengkajian tidak valid.';
  }
  if (
    typeof caseCategory !== 'string' ||
    !VALID_CASE_CATEGORIES.has(caseCategory)
  ) {
    return 'Kategori kasus tidak valid.';
  }
  return null;
}

app.post('/api/triage', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const validationError = validateEncryptedTriageBody(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const recordId = String(body.id);
  const existing = db
    .prepare('SELECT id FROM triage_records WHERE id = ?')
    .get(recordId);
  if (existing) {
    res.status(409).json({ error: 'ID rekam sudah ada.' });
    return;
  }

  const now = Date.now();
  db.prepare(
    `INSERT INTO triage_records (
      id, owner_id, encryption_version, iv, encrypted_payload,
      triage_level, assessment_mode, case_category, record_state,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'editable', ?, ?)`
  ).run(
    recordId,
    user.id,
    'aes-gcm-256-v1',
    String(body.iv),
    String(body.encryptedPayload),
    String(body.triageLevel),
    String(body.assessmentMode),
    String(body.caseCategory),
    now,
    now
  );

  const created = db
    .prepare('SELECT * FROM triage_records WHERE id = ?')
    .get(recordId) as unknown as DbTriageRow;

  broadcastRecordsToAllStreams();
  res.status(201).json({ record: serializeTriageRow(created) });
});

app.put('/api/triage/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const recordId = req.params.id;
  if (!SAFE_ID_RE.test(recordId)) {
    res.status(400).json({ error: 'ID rekam tidak valid.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM triage_records WHERE id = ?')
    .get(recordId) as unknown as DbTriageRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Rekam triase tidak ditemukan.' });
    return;
  }
  if (existing.record_state === 'locked') {
    res.status(409).json({ error: 'Rekam sudah dikunci permanen.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const validationError = validateEncryptedTriageBody({
    ...body,
    id: recordId,
  });
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const now = Date.now();
  db.prepare(
    `UPDATE triage_records
     SET iv = ?, encrypted_payload = ?, triage_level = ?,
         assessment_mode = ?, case_category = ?, updated_at = ?
     WHERE id = ? AND record_state = 'editable'`
  ).run(
    String(body.iv),
    String(body.encryptedPayload),
    String(body.triageLevel),
    String(body.assessmentMode),
    String(body.caseCategory),
    now,
    recordId
  );

  const updated = db
    .prepare('SELECT * FROM triage_records WHERE id = ?')
    .get(recordId) as unknown as DbTriageRow;

  broadcastRecordsToAllStreams();
  res.json({ record: serializeTriageRow(updated) });
});

app.post(
  '/api/triage/:id/lock',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const recordId = req.params.id;
    if (!SAFE_ID_RE.test(recordId)) {
      res.status(400).json({ error: 'ID rekam tidak valid.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM triage_records WHERE id = ?')
      .get(recordId) as unknown as DbTriageRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Rekam triase tidak ditemukan.' });
      return;
    }
    if (existing.record_state === 'locked') {
      res.json({ ok: true });
      return;
    }

    db.prepare(
      `UPDATE triage_records
       SET record_state = 'locked', updated_at = ?
       WHERE id = ?`
    ).run(Date.now(), recordId);

    broadcastRecordsToAllStreams();
    res.json({ ok: true });
  }
);

app.delete('/api/triage/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const recordId = req.params.id;
  if (!SAFE_ID_RE.test(recordId)) {
    res.status(400).json({ error: 'ID rekam tidak valid.' });
    return;
  }

  const result = db
    .prepare('DELETE FROM triage_records WHERE id = ?')
    .run(recordId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Rekam triase tidak ditemukan.' });
    return;
  }

  broadcastRecordsToAllStreams();
  res.json({ ok: true });
});

// Keep role constant check referenced to ensure RBAC hygiene
void VALID_ROLES;

// --- Frontend Serving (Vite Dev Middleware or Static Dist) ---
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TriaseMed IGD server listening on port ${PORT}`);
  });
}

void startServer();
