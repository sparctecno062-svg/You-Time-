import crypto from 'crypto';
import { Router } from 'express';
import { eq, ne, and } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { aiSettings, users } from '../../db/schema.ts';
import { getOrCreateUser, toPublicUser } from '../../db/users.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { validateUsername, sanitizeUsername } from '../../utils/validation.ts';
import { canChangeUsername, validateOnboardingPassword } from '../../utils/studio.ts';
import {
  createAppSession,
  hashPassword,
  isAppSessionToken,
  revokeAppSession,
  verifyPassword,
} from '../security.ts';

export const accountRouter = Router();

// Sign in to an existing YouTime account with @username + password
accountRouter.post('/auth/login-password', async (req, res) => {
  try {
    const username = String(req.body?.username ?? '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Номи аккаунт ва паролро ворид кунед.' });
      return;
    }

    const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
    const target = rows[0];
    if (!target || target.isSuspended || !target.passwordHash) {
      res.status(401).json({ error: 'Номи аккаунт ё парол нодуруст аст.' });
      return;
    }
    if (!verifyPassword(password, target.passwordHash)) {
      res.status(401).json({ error: 'Номи аккаунт ё парол нодуруст аст.' });
      return;
    }

    const token = await createAppSession(target.id);
    await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, target.id));
    res.json({ token, user: toPublicUser(target) });
  } catch (error) {
    console.error('POST /api/auth/login-password failed:', error);
    res.status(500).json({ error: 'Воридшавӣ номуваффақ шуд.' });
  }
});

// Create a brand new local YouTime account with @username + password + onboarding profile
accountRouter.post('/auth/register-local', async (req, res) => {
  try {
    const rawUsername = String(req.body?.username ?? '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    const username = sanitizeUsername(rawUsername);
    const fullName = String(req.body?.fullName ?? '').trim().slice(0, 60) || username;
    const password = String(req.body?.password ?? '');
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 120);
    const birthYear = req.body?.birthYear ? Number(req.body.birthYear) : null;
    const birthMonth = req.body?.birthMonth ? Number(req.body.birthMonth) : null;
    const birthDay = req.body?.birthDay ? Number(req.body.birthDay) : null;
    const gender = ['male', 'female', 'other'].includes(String(req.body?.gender ?? ''))
      ? String(req.body.gender)
      : '';
    const country = String(req.body?.country ?? '').trim().slice(0, 80);
    const avatarUrl = String(req.body?.avatarUrl ?? '').trim();

    if (!validateUsername(username).valid) {
      res.status(400).json({ error: 'Номи аккаунт бояд 3–30 аломати лотинӣ, рақам ё _ бошад.' });
      return;
    }
    const pwCheck = validateOnboardingPassword(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }
    const validBirthYear =
      birthYear && birthYear >= 1920 && birthYear <= new Date().getFullYear() - 5 ? birthYear : null;

    const taken = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (taken.length > 0) {
      res.status(409).json({ error: 'Ин номи аккаунт аллакай гирифта шудааст.' });
      return;
    }

    const uid = `yt_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: email || `${username}@users.youtime.local`,
        username,
        fullName,
        avatarUrl: avatarUrl.startsWith('/api/media/') || avatarUrl.startsWith('https://') ? avatarUrl : '',
        birthYear: validBirthYear,
        birthMonth: birthMonth && birthMonth >= 1 && birthMonth <= 12 ? birthMonth : null,
        birthDay: birthDay && birthDay >= 1 && birthDay <= 31 ? birthDay : null,
        gender,
        country,
        passwordHash: hashPassword(password),
        onboardingCompleted: Boolean(validBirthYear && country),
        usernameChangedAt: new Date(),
      })
      .returning();

    await db.insert(aiSettings).values({ userId: created.id }).onConflictDoNothing();
    const token = await createAppSession(created.id);
    res.status(201).json({ token, user: toPublicUser(created) });
  } catch (error) {
    console.error('POST /api/auth/register-local failed:', error);
    res.status(500).json({ error: 'Сохтани аккаунт номуваффақ шуд.' });
  }
});

// Revoke active local app session
accountRouter.post('/auth/logout-session', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (isAppSessionToken(token)) {
      await revokeAppSession(token).catch(() => {});
    }
  }
  res.json({ ok: true });
});

// Complete onboarding wizard for newly signed-in user (Firebase or local)
accountRouter.post('/me/onboarding', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });

    const birthYear = req.body?.birthYear ? Number(req.body.birthYear) : me.birthYear;
    const birthMonth = req.body?.birthMonth ? Number(req.body.birthMonth) : me.birthMonth;
    const birthDay = req.body?.birthDay ? Number(req.body.birthDay) : me.birthDay;
    const gender = ['male', 'female', 'other'].includes(String(req.body?.gender ?? ''))
      ? String(req.body.gender)
      : me.gender;
    const country = String(req.body?.country ?? me.country).trim().slice(0, 80);
    const fullName = String(req.body?.fullName ?? me.fullName).trim().slice(0, 60) || me.fullName;
    const password = String(req.body?.password ?? '');
    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : me.avatarUrl;
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().replace(/^@/, '').toLowerCase() : '';

    if (!birthYear || birthYear < 1920 || birthYear > new Date().getFullYear() - 5) {
      res.status(400).json({ error: 'Соли таваллудро дуруст ворид кунед.' });
      return;
    }

    let nextPasswordHash = me.passwordHash;
    if (password.length > 0 || !me.passwordHash) {
      const pwCheck = validateOnboardingPassword(password);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }
      nextPasswordHash = hashPassword(password);
    }

    let nextUsername = me.username;
    let nextUsernameChangedAt = me.usernameChangedAt;
    if (rawUsername && rawUsername !== me.username) {
      const clean = sanitizeUsername(rawUsername);
      if (!validateUsername(clean).valid) {
        res.status(400).json({ error: 'Номи аккаунт бояд 3–30 аломати лотинӣ, рақам ё _ бошад.' });
        return;
      }
      if (me.onboardingCompleted) {
        const cooldown = canChangeUsername(me.usernameChangedAt);
        if (!cooldown.allowed) {
          res.status(400).json({
            error: `Номи аккаунтро дар 10 рӯз 1 бор иваз кардан мумкин аст (${cooldown.daysLeft} рӯз мондааст).`,
          });
          return;
        }
      }
      const taken = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.username, clean), ne(users.id, me.id)))
        .limit(1);
      if (taken.length > 0) {
        res.status(409).json({ error: 'Ин номи аккаунт аллакай гирифта шудааст.' });
        return;
      }
      nextUsername = clean;
      nextUsernameChangedAt = new Date();
    }

    const safeAvatar =
      avatarUrl && (avatarUrl.startsWith('/api/media/') || avatarUrl.startsWith('https://'))
        ? avatarUrl
        : me.avatarUrl;

    const [updated] = await db
      .update(users)
      .set({
        username: nextUsername,
        usernameChangedAt: nextUsernameChangedAt,
        fullName,
        avatarUrl: safeAvatar,
        birthYear,
        birthMonth: birthMonth && birthMonth >= 1 && birthMonth <= 12 ? birthMonth : null,
        birthDay: birthDay && birthDay >= 1 && birthDay <= 31 ? birthDay : null,
        gender,
        country,
        passwordHash: nextPasswordHash,
        onboardingCompleted: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, me.id))
      .returning();

    res.json({ user: toPublicUser(updated) });
  } catch (error) {
    console.error('POST /api/me/onboarding failed:', error);
    res.status(500).json({ error: 'Сабти маълумоти пурсупос номуваффақ шуд.' });
  }
});

// Verify current password without exposing any hash or plaintext
accountRouter.post('/me/password/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const password = String(req.body?.password ?? '');
    if (!me.passwordHash) {
      res.json({ hasPassword: false, valid: false });
      return;
    }
    res.json({ hasPassword: true, valid: verifyPassword(password, me.passwordHash) });
  } catch (error) {
    console.error('POST /api/me/password/verify failed:', error);
    res.status(500).json({ error: 'Санҷиши парол иҷро нашуд.' });
  }
});

// Set or update account password (hashed via scrypt; never stored in plaintext)
accountRouter.post('/me/password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (me.passwordHash && !verifyPassword(currentPassword, me.passwordHash)) {
      res.status(401).json({ error: 'Пароли ҷорӣ нодуруст аст.' });
      return;
    }
    const pwCheck = validateOnboardingPassword(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, me.id));

    res.json({ ok: true, hasPassword: true });
  } catch (error) {
    console.error('POST /api/me/password failed:', error);
    res.status(500).json({ error: 'Иваз кардани парол номуваффақ шуд.' });
  }
});
