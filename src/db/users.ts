import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { users, aiSettings } from './schema.ts';
import { sanitizeUsername } from '../utils/validation.ts';

const ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] ?? 'sparctecno062@gmail.com').toLowerCase();

function makeBaseUsername(email: string, name?: string): string {
  const fromName = name ? sanitizeUsername(name.replace(/\s+/g, '_')) : '';
  const fromEmail = sanitizeUsername(email.split('@')[0] ?? 'user');
  const base = (fromName.length >= 3 ? fromName : fromEmail) || 'youtime_user';
  return base.slice(0, 22);
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  name?: string;
  picture?: string;
}) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existing[0]) {
      const updated = await db
        .update(users)
        .set({
          lastSeenAt: new Date(),
          email: params.email || existing[0].email,
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated[0];
    }

    const totalUsersResult = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const isFirstUser = (totalUsersResult[0]?.count ?? 0) === 0;
    const isAdmin =
      isFirstUser || Boolean(params.email && params.email.toLowerCase() === ADMIN_EMAIL);

    const base = makeBaseUsername(params.email, params.name);
    let candidate = base;
    for (let attempt = 0; attempt < 10; attempt++) {
      const taken = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, candidate))
        .limit(1);
      if (taken.length === 0) break;
      candidate = `${base}_${Math.floor(100 + Math.random() * 899)}`;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        username: candidate,
        fullName: (params.name ?? '').trim() || candidate,
        avatarUrl: params.picture ?? '',
        isAdmin,
        country: '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { lastSeenAt: new Date() },
      })
      .returning();

    const user = inserted[0];
    await db
      .insert(aiSettings)
      .values({ userId: user.id })
      .onConflictDoNothing();

    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Хизматрасонии пойгоҳи дода муваққатан дастнорас аст.', { cause: error });
  }
}

export function toPublicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    website: u.website,
    birthYear: u.birthYear,
    birthMonth: u.birthMonth,
    birthDay: u.birthDay,
    gender: u.gender,
    country: u.country,
    hasPassword: Boolean(u.passwordHash && u.passwordHash.length > 0),
    onboardingCompleted: u.onboardingCompleted,
    usernameChangedAt: u.usernameChangedAt ? u.usernameChangedAt.toISOString() : null,
    isPrivate: u.isPrivate,
    isAdmin: u.isAdmin,
    isSuspended: u.isSuspended,
    isVerified: u.isVerified,
    showProfileViews: u.showProfileViews,
    showActivityStatus: u.showActivityStatus,
    messagePermission: u.messagePermission,
    commentPermission: u.commentPermission,
    storyPrivacy: u.storyPrivacy,
    archiveStories: u.archiveStories,
    language: u.language as 'tg' | 'ru' | 'en',
    theme: u.theme as 'dark' | 'light' | 'system',
    neonEffects: u.neonEffects,
    animationsEnabled: u.animationsEnabled,
    fontSize: u.fontSize as 'sm' | 'md' | 'lg',
    notifyLikes: u.notifyLikes,
    notifyComments: u.notifyComments,
    notifyMessages: u.notifyMessages,
    notifyFollowers: u.notifyFollowers,
    notifyMentions: u.notifyMentions,
    notifyReposts: u.notifyReposts,
    notifyMilestones: u.notifyMilestones,
    twoFactorEnabled: u.twoFactorEnabled,
    allowMentions: u.allowMentions,
    pushNotifications: u.pushNotifications,
    videoQuality: u.videoQuality,
    aiEnabled: u.aiEnabled,
    aiLanguage: u.aiLanguage as 'tg' | 'ru' | 'en',
    coinsBalance: u.coinsBalance,
    lastSeenAt: u.lastSeenAt.toISOString(),
    createdAt: u.createdAt.toISOString(),
  };
}
