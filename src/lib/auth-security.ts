import crypto from 'crypto';

const JWT_ISSUER = 'grameenvyapar-auth';
const JWT_AUDIENCE = 'grameenvyapar-api';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const REFRESH_COOKIE_NAME = 'gv_refresh';

// Ephemeral fallback avoids hardcoded secrets while preferring process.env.JWT_SECRET.
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32);

function getJwtSecret(): Buffer {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return Buffer.from(configured, 'utf8');
  }
  return EPHEMERAL_JWT_SECRET;
}

export interface AccessTokenPayload {
  sub: number; // PostgreSQL users.id
  uid: string;
  email: string;
  name: string;
  provider: 'email' | 'google' | 'both';
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

export function normalizeEmail(email: string): string {
  return String(email ?? '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (normalized.length < 5 || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character (e.g. @, #, !, $).';
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string | null): Promise<boolean> {
  const fallbackSalt = Buffer.alloc(16, 0);
  const fallbackKey = Buffer.alloc(64, 0);

  let salt = fallbackSalt;
  let expectedKey = fallbackKey;
  let validFormat = false;

  if (storedHash) {
    const parts = storedHash.split('$');
    if (parts.length === 3 && parts[0] === 'scrypt') {
      const parsedSalt = Buffer.from(parts[1], 'hex');
      const parsedKey = Buffer.from(parts[2], 'hex');
      if (parsedSalt.length === 16 && parsedKey.length === 64) {
        salt = parsedSalt;
        expectedKey = parsedKey;
        validFormat = true;
      }
    }
  }

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  const matches = crypto.timingSafeEqual(derived, expectedKey);
  return validFormat && matches;
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(user: {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  authProvider: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AccessTokenPayload = {
    sub: user.id,
    uid: user.uid,
    email: user.email,
    name: user.displayName || user.email.split('@')[0] || 'Entrepreneur',
    provider:
      user.authProvider === 'email' || user.authProvider === 'both'
        ? user.authProvider
        : 'google',
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    iat: now,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${sig}`;
}

export function isAppJwt(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as { alg?: string };
    return header.alg === 'HS256';
  } catch {
    return false;
  }
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  if (!headerB64 || !bodyB64 || !sigB64) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      typ?: string;
    };
    if (header.alg !== 'HS256') return null;

    const expectedSig = crypto
      .createHmac('sha256', getJwtSecret())
      .update(`${headerB64}.${bodyB64}`)
      .digest();
    const actualSig = base64UrlDecode(sigB64);
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

    const payload = JSON.parse(base64UrlDecode(bodyB64).toString('utf8')) as Partial<AccessTokenPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== JWT_ISSUER ||
      payload.aud !== JWT_AUDIENCE ||
      typeof payload.sub !== 'number' ||
      !Number.isInteger(payload.sub) ||
      typeof payload.uid !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now
    ) {
      return null;
    }

    return payload as AccessTokenPayload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function sanitizeUser<
  T extends {
    id: number;
    uid: string;
    email: string;
    displayName: string | null;
    authProvider?: string;
    preferredLanguage: string;
    voiceConsentGranted: boolean;
    createdAt?: Date | null;
  },
>(user: T) {
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    authProvider: (user.authProvider === 'email' || user.authProvider === 'both'
      ? user.authProvider
      : 'google') as 'google' | 'email' | 'both',
    preferredLanguage: user.preferredLanguage === 'te' ? 'te' : 'en',
    voiceConsentGranted: Boolean(user.voiceConsentGranted),
    createdAt: user.createdAt ?? undefined,
  };
}
