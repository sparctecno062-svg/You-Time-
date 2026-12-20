import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { isAppSessionToken, resolveAppSession } from '../server/security.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

function userToPseudoToken(u: { uid: string; email: string; fullName: string; avatarUrl: string }): DecodedIdToken {
  return {
    uid: u.uid,
    email: u.email,
    name: u.fullName,
    picture: u.avatarUrl,
    aud: 'youtime-app',
    auth_time: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 86400,
    iat: Math.floor(Date.now() / 1000),
    iss: 'youtime-local-session',
    sub: u.uid,
    firebase: { identities: {}, sign_in_provider: 'password' },
  } as DecodedIdToken;
}

async function resolveBearer(token: string): Promise<DecodedIdToken | null> {
  if (isAppSessionToken(token)) {
    const dbUser = await resolveAppSession(token);
    if (!dbUser || dbUser.isSuspended) return null;
    return userToPseudoToken(dbUser);
  }
  return adminAuth.verifyIdToken(token);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Барои иҷрои ин амал ворид шавед.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Токени воридшавӣ мавҷуд нест.' });
    return;
  }

  try {
    const decoded = await resolveBearer(token);
    if (!decoded) {
      res.status(401).json({ error: 'Сессия эътибор надорад. Дубора ворид шавед.' });
      return;
    }
    req.user = decoded;
    next();
    return;
  } catch (error) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({ error: 'Сессия эътибор надорад. Дубора ворид шавед.' });
    return;
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await resolveBearer(token);
    req.user = decoded ?? undefined;
  } catch {
    req.user = undefined;
  }
  next();
};
