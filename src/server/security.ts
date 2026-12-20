import crypto from 'crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { appSessions, users } from '../db/schema.ts';

const SESSION_PREFIX = 'yt_';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function isAppSessionToken(token: string): boolean {
  return token.startsWith(SESSION_PREFIX) && token.length > 20;
}

export async function createAppSession(userId: number): Promise<string> {
  const raw = `${SESSION_PREFIX}${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashSessionToken(raw);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(appSessions).values({ tokenHash, userId, expiresAt });
  return raw;
}

export async function resolveAppSession(token: string) {
  if (!isAppSessionToken(token)) return null;
  const tokenHash = hashSessionToken(token);
  const rows = await db
    .select({ user: users, sessionId: appSessions.id })
    .from(appSessions)
    .innerJoin(users, eq(users.id, appSessions.userId))
    .where(and(eq(appSessions.tokenHash, tokenHash), gt(appSessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function revokeAppSession(token: string): Promise<void> {
  if (!isAppSessionToken(token)) return;
  const tokenHash = hashSessionToken(token);
  await db.delete(appSessions).where(eq(appSessions.tokenHash, tokenHash));
}
