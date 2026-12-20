import { Router } from 'express';
import { and, desc, eq, gt, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  blockedUsers,
  collections,
  commentLikes,
  comments,
  followRequests,
  follows,
  hashtags,
  notInterested,
  notifications,
  postLikes,
  postMilestones,
  posts,
  profileViews,
  reports,
  reposts,
  restrictedUsers,
  saves,
  searchHistory,
  stories,
  storyLikes,
  storyReactions,
  storyViews,
  users,
  videoViews,
} from '../../db/schema.ts';
import { getOrCreateUser, toPublicUser } from '../../db/users.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  computeAgeDistribution,
  computeEngagementRates,
  getPeriodStartDate,
  type AnalyticsPeriod,
} from '../../utils/analytics.ts';
import { extractHashtags, validateSafeUrl, validateUsername } from '../../utils/validation.ts';
import { detectMilestoneThreshold } from '../../utils/features.ts';
import { canChangeUsername } from '../../utils/studio.ts';
import { rankPosts } from '../../utils/recommendations.ts';
import {
  promoteDuePendingPosts,
  runCommentModeration,
  runPostModeration,
  runProfileModeration,
  runStoryModeration,
} from '../moderation.ts';
import { emitToUser } from '../sse.ts';

export const socialRouter = Router();

async function resolveOptionalUser(req: AuthRequest) {
  if (!req.user) return null;
  try {
    return await getOrCreateUser({
      uid: req.user.uid,
      email: req.user.email ?? '',
      name: req.user.name,
      picture: req.user.picture,
    });
  } catch {
    return null;
  }
}

async function hydratePosts(
  rows: Array<typeof posts.$inferSelect>,
  viewerId: number | null,
) {
  if (rows.length === 0) return [];
  const authorIds = Array.from(new Set(rows.map((r) => r.authorId)));
  const postIds = rows.map((r) => r.id);

  const authorRows = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
      isVerified: users.isVerified,
    })
    .from(users)
    .where(inArray(users.id, authorIds));
  const activeStories = await db
    .select({ authorId: stories.authorId })
    .from(stories)
    .where(and(inArray(stories.authorId, authorIds), gt(stories.expiresAt, new Date()), eq(stories.isArchived, false)));
  const activeStoryAuthors = new Set(activeStories.map((s) => s.authorId));

  const authorMap = new Map(
    authorRows.map((a) => [a.id, { ...a, hasActiveStory: activeStoryAuthors.has(a.id) }]),
  );

  let likedSet = new Set<number>();
  let repostedSet = new Set<number>();
  let savedSet = new Set<number>();
  let followingSet = new Set<number>();

  if (viewerId) {
    const [likes, reps, svs, flws] = await Promise.all([
      db
        .select({ postId: postLikes.postId })
        .from(postLikes)
        .where(and(eq(postLikes.userId, viewerId), inArray(postLikes.postId, postIds))),
      db
        .select({ postId: reposts.postId })
        .from(reposts)
        .where(and(eq(reposts.userId, viewerId), inArray(reposts.postId, postIds))),
      db
        .select({ postId: saves.postId })
        .from(saves)
        .where(and(eq(saves.userId, viewerId), inArray(saves.postId, postIds))),
      db
        .select({ followingId: follows.followingId })
        .from(follows)
        .where(and(eq(follows.followerId, viewerId), inArray(follows.followingId, authorIds))),
    ]);
    likedSet = new Set(likes.map((x) => x.postId));
    repostedSet = new Set(reps.map((x) => x.postId));
    savedSet = new Set(svs.map((x) => x.postId));
    followingSet = new Set(flws.map((x) => x.followingId));
  }

  return rows.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    author: authorMap.get(p.authorId) ?? {
      id: p.authorId,
      username: 'user',
      fullName: 'Корбар',
      avatarUrl: '',
      isVerified: false,
    },
    likedByMe: likedSet.has(p.id),
    repostedByMe: repostedSet.has(p.id),
    savedByMe: savedSet.has(p.id),
    followingAuthor: followingSet.has(p.authorId),
  }));
}

async function pushNotification(params: {
  recipientId: number;
  actorId: number;
  type: string;
  text: string;
  postId?: number;
}) {
  if (params.recipientId === params.actorId) return;
  try {
    const inserted = await db
      .insert(notifications)
      .values({
        recipientId: params.recipientId,
        actorId: params.actorId,
        type: params.type,
        postId: params.postId ?? null,
        text: params.text,
      })
      .returning();
    emitToUser(params.recipientId, 'notification', inserted[0]);
  } catch (error) {
    console.error('Failed to push notification:', error);
  }
}

// ===== Current User & Profile =====
socialRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const [postsCnt, followersCnt, followingCnt, likesSum, viewsCnt] = await Promise.all([
      db.select({ c: sql<number>`count(*)::int` }).from(posts).where(eq(posts.authorId, user.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(follows).where(eq(follows.followingId, user.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(follows).where(eq(follows.followerId, user.id)),
      db.select({ s: sql<number>`coalesce(sum(${posts.likesCount}), 0)::int` }).from(posts).where(eq(posts.authorId, user.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(profileViews).where(eq(profileViews.profileId, user.id)),
    ]);
    res.json({
      user: {
        ...toPublicUser(user),
        email: user.email,
        phone: user.phone,
        birthYear: user.birthYear,
        postsCount: postsCnt[0]?.c ?? 0,
        followersCount: followersCnt[0]?.c ?? 0,
        followingCount: followingCnt[0]?.c ?? 0,
        likesReceived: likesSum[0]?.s ?? 0,
        profileViewsCount: viewsCnt[0]?.c ?? 0,
        followState: 'self',
      },
    });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Маълумоти профил бор карда нашуд.' });
  }
});

socialRouter.patch('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const b = req.body ?? {};
    const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

    if (typeof b.username === 'string') {
      const check = validateUsername(b.username);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      const clean = b.username.trim().toLowerCase();
      if (clean !== user.username) {
        const cooldown = canChangeUsername(user.usernameChangedAt);
        if (!cooldown.allowed) {
          res.status(400).json({
            error: `Номи аккаунтро дар 10 рӯз 1 бор иваз кардан мумкин аст (${cooldown.daysLeft} рӯз мондааст).`,
          });
          return;
        }
        const taken = await db.select({ id: users.id }).from(users).where(eq(users.username, clean)).limit(1);
        if (taken.length > 0) {
          res.status(409).json({ error: 'Ин username аллакай банд аст.' });
          return;
        }
        patch.username = clean;
        patch.usernameChangedAt = new Date();
      }
    }
    if (typeof b.fullName === 'string') patch.fullName = b.fullName.trim().slice(0, 80) || user.fullName;
    if (typeof b.bio === 'string') patch.bio = b.bio.trim().slice(0, 300);
    if (typeof b.avatarUrl === 'string') patch.avatarUrl = validateSafeUrl(b.avatarUrl);
    if (typeof b.website === 'string') patch.website = validateSafeUrl(b.website);
    if (typeof b.phone === 'string') patch.phone = b.phone.trim().slice(0, 30);
    if (typeof b.country === 'string') patch.country = b.country.trim().slice(0, 60);
    if (['male', 'female', 'other', ''].includes(b.gender)) patch.gender = b.gender;
    if (b.birthYear === null || (Number.isInteger(b.birthYear) && b.birthYear >= 1920 && b.birthYear <= new Date().getFullYear() - 5)) {
      patch.birthYear = b.birthYear;
    }
    if (b.birthMonth === null || (Number.isInteger(b.birthMonth) && b.birthMonth >= 1 && b.birthMonth <= 12)) {
      patch.birthMonth = b.birthMonth;
    }
    if (b.birthDay === null || (Number.isInteger(b.birthDay) && b.birthDay >= 1 && b.birthDay <= 31)) {
      patch.birthDay = b.birthDay;
    }
    if (typeof b.isPrivate === 'boolean') patch.isPrivate = b.isPrivate;
    if (typeof b.showProfileViews === 'boolean') patch.showProfileViews = b.showProfileViews;
    if (typeof b.showActivityStatus === 'boolean') patch.showActivityStatus = b.showActivityStatus;
    if (typeof b.archiveStories === 'boolean') patch.archiveStories = b.archiveStories;
    if (['everyone', 'followers', 'nobody'].includes(b.messagePermission)) patch.messagePermission = b.messagePermission;
    if (['everyone', 'followers', 'nobody'].includes(b.commentPermission)) patch.commentPermission = b.commentPermission;
    if (['everyone', 'followers', 'private'].includes(b.storyPrivacy)) patch.storyPrivacy = b.storyPrivacy;
    if (['tg', 'ru', 'en'].includes(b.language)) patch.language = b.language;
    if (['dark', 'light', 'system'].includes(b.theme)) patch.theme = b.theme;
    if (typeof b.neonEffects === 'boolean') patch.neonEffects = b.neonEffects;
    if (typeof b.animationsEnabled === 'boolean') patch.animationsEnabled = b.animationsEnabled;
    if (['sm', 'md', 'lg'].includes(b.fontSize)) patch.fontSize = b.fontSize;
    if (typeof b.notifyLikes === 'boolean') patch.notifyLikes = b.notifyLikes;
    if (typeof b.notifyComments === 'boolean') patch.notifyComments = b.notifyComments;
    if (typeof b.notifyMessages === 'boolean') patch.notifyMessages = b.notifyMessages;
    if (typeof b.notifyFollowers === 'boolean') patch.notifyFollowers = b.notifyFollowers;
    if (typeof b.notifyMentions === 'boolean') patch.notifyMentions = b.notifyMentions;
    if (typeof b.notifyReposts === 'boolean') patch.notifyReposts = b.notifyReposts;
    if (typeof b.twoFactorEnabled === 'boolean') patch.twoFactorEnabled = b.twoFactorEnabled;
    if (['everyone', 'followers', 'nobody'].includes(b.allowMentions)) patch.allowMentions = b.allowMentions;
    if (typeof b.pushNotifications === 'boolean') patch.pushNotifications = b.pushNotifications;
    if (['auto', '1080p', '720p', '480p'].includes(b.videoQuality)) patch.videoQuality = b.videoQuality;
    if (typeof b.aiEnabled === 'boolean') patch.aiEnabled = b.aiEnabled;
    if (['tg', 'ru', 'en'].includes(b.aiLanguage)) patch.aiLanguage = b.aiLanguage;

    const updated = await db.update(users).set(patch).where(eq(users.id, user.id)).returning();

    // Moderate profile avatar/bio whenever updated (never blocks benign profiles)
    if (typeof b.avatarUrl === 'string' || typeof b.bio === 'string') {
      void runProfileModeration(user.id, updated[0].avatarUrl, updated[0].bio);
    }

    res.json({ user: { ...toPublicUser(updated[0]), email: updated[0].email, phone: updated[0].phone, birthYear: updated[0].birthYear } });
  } catch (error) {
    console.error('PATCH /api/me failed:', error);
    res.status(500).json({ error: 'Тағйирот сабт нашуд.' });
  }
});

socialRouter.get('/me/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const [userPosts, userStories, userComments, userCollections] = await Promise.all([
      db.select().from(posts).where(eq(posts.authorId, user.id)),
      db.select().from(stories).where(eq(stories.authorId, user.id)),
      db.select().from(comments).where(eq(comments.authorId, user.id)),
      db.select().from(collections).where(eq(collections.userId, user.id)),
    ]);
    res.json({
      exportedAt: new Date().toISOString(),
      account: { ...toPublicUser(user), email: user.email, phone: user.phone },
      posts: userPosts,
      stories: userStories,
      comments: userComments,
      collections: userCollections,
    });
  } catch (error) {
    console.error('GET /api/me/export failed:', error);
    res.status(500).json({ error: 'Содироти маълумот номуваффақ шуд.' });
  }
});

socialRouter.delete('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    await db.delete(users).where(eq(users.id, user.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/me failed:', error);
    res.status(500).json({ error: 'Нест кардани аккаунт номуваффақ шуд.' });
  }
});

// Real recommended accounts strictly from PostgreSQL (zero fake accounts)
socialRouter.get('/users/recommended', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const excludeIds = new Set<number>();
    if (viewer) {
      excludeIds.add(viewer.id);
      const myFollows = await db
        .select({ followingId: follows.followingId })
        .from(follows)
        .where(eq(follows.followerId, viewer.id));
      for (const f of myFollows) excludeIds.add(f.followingId);
      const myBlocks = await db
        .select({ blockedId: blockedUsers.blockedId })
        .from(blockedUsers)
        .where(eq(blockedUsers.blockerId, viewer.id));
      for (const b of myBlocks) excludeIds.add(b.blockedId);
    }

    const candidates = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
        isVerified: users.isVerified,
      })
      .from(users)
      .where(eq(users.isSuspended, false))
      .orderBy(desc(users.createdAt))
      .limit(20);

    const filtered = candidates.filter((u) => !excludeIds.has(u.id)).slice(0, 12);
    const enriched = [];
    for (const u of filtered) {
      const fCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(follows)
        .where(eq(follows.followingId, u.id));
      enriched.push({
        ...u,
        followersCount: fCount[0]?.count ?? 0,
      });
    }
    res.json({ users: enriched });
  } catch (error) {
    console.error('GET /api/users/recommended failed:', error);
    res.status(500).json({ error: 'Рӯйхати тавсияҳо бор карда нашуд.' });
  }
});

socialRouter.get('/users/:username', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const uname = String(req.params['username'] ?? '').toLowerCase();
    const rows = await db.select().from(users).where(eq(users.username, uname)).limit(1);
    const target = rows[0];
    if (!target) {
      res.status(404).json({ error: 'Аккаунт ёфт нашуд.' });
      return;
    }

    // Record real profile view (non-self)
    if (viewer && viewer.id !== target.id && target.showProfileViews) {
      await db.insert(profileViews).values({
        profileId: target.id,
        viewerId: viewer.id,
        country: viewer.country || 'Номаълум',
      });
    } else if (!viewer && target.showProfileViews) {
      await db.insert(profileViews).values({
        profileId: target.id,
        viewerId: null,
        country: 'Номаълум',
      });
    }

    const [postsCnt, followersCnt, followingCnt, likesSum, viewsCnt] = await Promise.all([
      db.select({ c: sql<number>`count(*)::int` }).from(posts).where(eq(posts.authorId, target.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(follows).where(eq(follows.followingId, target.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(follows).where(eq(follows.followerId, target.id)),
      db.select({ s: sql<number>`coalesce(sum(${posts.likesCount}), 0)::int` }).from(posts).where(eq(posts.authorId, target.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(profileViews).where(eq(profileViews.profileId, target.id)),
    ]);

    let followState: 'none' | 'following' | 'requested' | 'self' = 'none';
    let isBlockedByMe = false;
    let isRestrictedByMe = false;
    if (viewer) {
      if (viewer.id === target.id) {
        followState = 'self';
      } else {
        const [flw, freq, blk, rst] = await Promise.all([
          db.select().from(follows).where(and(eq(follows.followerId, viewer.id), eq(follows.followingId, target.id))).limit(1),
          db.select().from(followRequests).where(and(eq(followRequests.requesterId, viewer.id), eq(followRequests.targetId, target.id), eq(followRequests.status, 'pending'))).limit(1),
          db.select().from(blockedUsers).where(and(eq(blockedUsers.blockerId, viewer.id), eq(blockedUsers.blockedId, target.id))).limit(1),
          db.select().from(restrictedUsers).where(and(eq(restrictedUsers.ownerId, viewer.id), eq(restrictedUsers.targetId, target.id))).limit(1),
        ]);
        if (flw[0]) followState = 'following';
        else if (freq[0]) followState = 'requested';
        isBlockedByMe = Boolean(blk[0]);
        isRestrictedByMe = Boolean(rst[0]);
      }
    }

    const [activeStoryRow] = await db
      .select({ id: stories.id })
      .from(stories)
      .where(and(eq(stories.authorId, target.id), gt(stories.expiresAt, new Date()), eq(stories.isArchived, false)))
      .limit(1);

    const canSeePosts = !target.isPrivate || followState === 'self' || followState === 'following';
    const userPostsRaw = canSeePosts
      ? await db.select().from(posts).where(eq(posts.authorId, target.id)).orderBy(desc(posts.createdAt)).limit(60)
      : [];
    const userPosts = userPostsRaw.filter(
      (p) => p.moderationStatus === 'approved' || p.authorId === viewer?.id || viewer?.isAdmin,
    );

    res.json({
      profile: {
        ...toPublicUser(target),
        hasActiveStory: Boolean(activeStoryRow),
        postsCount: postsCnt[0]?.c ?? 0,
        followersCount: followersCnt[0]?.c ?? 0,
        followingCount: followingCnt[0]?.c ?? 0,
        likesReceived: likesSum[0]?.s ?? 0,
        profileViewsCount: target.showProfileViews ? viewsCnt[0]?.c ?? 0 : 0,
        followState,
        isBlockedByMe,
        isRestrictedByMe,
      },
      posts: await hydratePosts(userPosts, viewer?.id ?? null),
    });
  } catch (error) {
    console.error('GET /api/users/:username failed:', error);
    res.status(500).json({ error: 'Профил бор карда нашуд.' });
  }
});

// ===== Follow / Block / Restrict =====
socialRouter.post('/users/:id/follow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const targetId = Number(req.params['id']);
    if (me.id === targetId) {
      res.status(400).json({ error: 'Ба худ обуна шудан мумкин нест.' });
      return;
    }
    const targetRows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    const target = targetRows[0];
    if (!target) {
      res.status(404).json({ error: 'Аккаунт ёфт нашуд.' });
      return;
    }

    const existing = await db
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, me.id), eq(follows.followingId, targetId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(follows).where(eq(follows.id, existing[0].id));
      res.json({ followState: 'none' });
      return;
    }

    if (target.isPrivate) {
      const existingReq = await db
        .select()
        .from(followRequests)
        .where(and(eq(followRequests.requesterId, me.id), eq(followRequests.targetId, targetId)))
        .limit(1);
      if (existingReq[0] && existingReq[0].status === 'pending') {
        await db.delete(followRequests).where(eq(followRequests.id, existingReq[0].id));
        res.json({ followState: 'none' });
        return;
      }
      await db
        .insert(followRequests)
        .values({ requesterId: me.id, targetId, status: 'pending' })
        .onConflictDoUpdate({
          target: [followRequests.requesterId, followRequests.targetId],
          set: { status: 'pending', updatedAt: new Date() },
        });
      await pushNotification({
        recipientId: targetId,
        actorId: me.id,
        type: 'follow_request',
        text: `${me.fullName} дархости обуна фиристод`,
      });
      res.json({ followState: 'requested' });
      return;
    }

    await db.insert(follows).values({ followerId: me.id, followingId: targetId }).onConflictDoNothing();
    if (target.notifyFollowers) {
      await pushNotification({
        recipientId: targetId,
        actorId: me.id,
        type: 'follow',
        text: `${me.fullName} ба шумо обуна шуд`,
      });
    }
    res.json({ followState: 'following' });
  } catch (error) {
    console.error('POST /api/users/:id/follow failed:', error);
    res.status(500).json({ error: 'Амали обуна иҷро нашуд.' });
  }
});

socialRouter.post('/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const targetId = Number(req.params['id']);
    if (me.id === targetId) {
      res.status(400).json({ error: 'Амал нодуруст аст.' });
      return;
    }
    const existing = await db
      .select()
      .from(blockedUsers)
      .where(and(eq(blockedUsers.blockerId, me.id), eq(blockedUsers.blockedId, targetId)))
      .limit(1);
    if (existing[0]) {
      await db.delete(blockedUsers).where(eq(blockedUsers.id, existing[0].id));
      res.json({ blocked: false });
      return;
    }
    await db.insert(blockedUsers).values({ blockerId: me.id, blockedId: targetId }).onConflictDoNothing();
    await db.delete(follows).where(and(eq(follows.followerId, me.id), eq(follows.followingId, targetId)));
    await db.delete(follows).where(and(eq(follows.followerId, targetId), eq(follows.followingId, me.id)));
    res.json({ blocked: true });
  } catch (error) {
    console.error('POST /api/users/:id/block failed:', error);
    res.status(500).json({ error: 'Маҳкамкунӣ иҷро нашуд.' });
  }
});

socialRouter.post('/users/:id/restrict', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const targetId = Number(req.params['id']);
    const existing = await db
      .select()
      .from(restrictedUsers)
      .where(and(eq(restrictedUsers.ownerId, me.id), eq(restrictedUsers.targetId, targetId)))
      .limit(1);
    if (existing[0]) {
      await db.delete(restrictedUsers).where(eq(restrictedUsers.id, existing[0].id));
      res.json({ restricted: false });
      return;
    }
    await db.insert(restrictedUsers).values({ ownerId: me.id, targetId }).onConflictDoNothing();
    res.json({ restricted: true });
  } catch (error) {
    console.error('POST /api/users/:id/restrict failed:', error);
    res.status(500).json({ error: 'Маҳдудкунӣ иҷро нашуд.' });
  }
});

socialRouter.get('/me/blocked', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(blockedUsers)
      .innerJoin(users, eq(blockedUsers.blockedId, users.id))
      .where(eq(blockedUsers.blockerId, me.id));
    res.json({ users: rows });
  } catch (error) {
    console.error('GET /api/me/blocked failed:', error);
    res.status(500).json({ error: 'Рӯйхати маҳкамшудагон бор карда нашуд.' });
  }
});

// ===== Posts & Clips =====
socialRouter.get('/feed', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await promoteDuePendingPosts();
    const viewer = await resolveOptionalUser(req);
    const kind = String(req.query['kind'] ?? 'all');
    const mode = String(req.query['mode'] ?? 'discover');

    const baseRows =
      kind === 'clip'
        ? await db.select().from(posts).where(and(eq(posts.kind, 'clip'), eq(posts.audience, 'public'))).orderBy(desc(posts.createdAt)).limit(100)
        : await db.select().from(posts).where(eq(posts.audience, 'public')).orderBy(desc(posts.createdAt)).limit(100);

    // Hide pending/rejected posts from everyone except the owner/admin
    let filtered = baseRows.filter(
      (p) => p.moderationStatus === 'approved' || (viewer && (p.authorId === viewer.id || viewer.isAdmin)),
    );

    let followingIds = new Set<number>();
    let notInterestedIds = new Set<number>();
    const preferredCategories = new Set<string>();
    const preferredHashtags = new Set<string>();
    const preferredAuthorIds = new Set<number>();
    const seenPostIds = new Set<number>();
    const skippedPostIds = new Set<number>();

    if (viewer) {
      const [flws, ni, blk, myLikes, mySaves, myViews] = await Promise.all([
        db.select({ id: follows.followingId }).from(follows).where(eq(follows.followerId, viewer.id)),
        db.select({ postId: notInterested.postId }).from(notInterested).where(eq(notInterested.userId, viewer.id)),
        db.select({ id: blockedUsers.blockedId }).from(blockedUsers).where(eq(blockedUsers.blockerId, viewer.id)),
        db.select({ postId: postLikes.postId }).from(postLikes).where(eq(postLikes.userId, viewer.id)).limit(80),
        db.select({ postId: saves.postId }).from(saves).where(eq(saves.userId, viewer.id)).limit(80),
        db.select({ postId: videoViews.postId, skipped: videoViews.skipped }).from(videoViews).where(eq(videoViews.viewerId, viewer.id)).limit(150),
      ]);
      followingIds = new Set(flws.map((x) => x.id));
      notInterestedIds = new Set(ni.map((x) => x.postId));
      const blockedSet = new Set(blk.map((x) => x.id));
      filtered = filtered.filter((p) => !blockedSet.has(p.authorId) && !notInterestedIds.has(p.id));
      if (mode === 'following') {
        filtered = filtered.filter((p) => followingIds.has(p.authorId) || p.authorId === viewer.id);
      }

      const likedPostIds = new Set([...myLikes.map((x) => x.postId), ...mySaves.map((x) => x.postId)]);
      for (const p of baseRows) {
        if (likedPostIds.has(p.id)) {
          if (p.category) preferredCategories.add(p.category);
          preferredAuthorIds.add(p.authorId);
          for (const h of p.hashtags) preferredHashtags.add(h.toLowerCase());
        }
      }
      for (const v of myViews) {
        seenPostIds.add(v.postId);
        if (v.skipped) skippedPostIds.add(v.postId);
      }
    }

    // Aggregate real watch-time & completion signals per post
    const postIds = filtered.map((p) => p.id);
    const watchStatsMap = new Map<number, { avgWatchSec: number; completionRate: number }>();
    if (postIds.length > 0) {
      const agg = await db
        .select({
          postId: videoViews.postId,
          avgWatch: sql<number>`coalesce(avg(${videoViews.watchSeconds}), 0)::float`,
          compRate: sql<number>`coalesce(avg(CASE WHEN ${videoViews.completed} THEN 1.0 ELSE 0.0 END), 0)::float`,
        })
        .from(videoViews)
        .where(inArray(videoViews.postId, postIds))
        .groupBy(videoViews.postId);
      for (const a of agg) {
        watchStatsMap.set(a.postId, { avgWatchSec: Number(a.avgWatch) || 0, completionRate: Number(a.compRate) || 0 });
      }
    }

    const enriched = filtered.map((p) => {
      const ws = watchStatsMap.get(p.id);
      return { ...p, avgWatchSec: ws?.avgWatchSec ?? 0, completionRate: ws?.completionRate ?? 0 };
    });

    const ranked = rankPosts(enriched, {
      followingIds,
      preferredCategories,
      preferredHashtags,
      preferredAuthorIds,
      notInterestedIds,
      seenPostIds,
      skippedPostIds,
    });

    res.json({ posts: await hydratePosts(ranked, viewer?.id ?? null) });
  } catch (error) {
    console.error('GET /api/feed failed:', error);
    res.status(500).json({ error: 'Лентаи видео бор карда нашуд.' });
  }
});

socialRouter.post('/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const b = req.body ?? {};
    const kind = ['clip', 'video', 'image', 'text'].includes(b.kind) ? b.kind : 'clip';
    const caption = String(b.caption ?? '').trim().slice(0, 2000);
    const mediaUrl = validateSafeUrl(String(b.mediaUrl ?? ''));
    const coverUrl = validateSafeUrl(String(b.coverUrl ?? ''));
    const filterName = String(b.filterName ?? 'normal').slice(0, 40);
    const audioTitle = String(b.audioTitle ?? '').trim().slice(0, 120);
    const audioUrl = validateSafeUrl(String(b.audioUrl ?? ''));
    const audioCoverUrl = validateSafeUrl(String(b.audioCoverUrl ?? ''));
    const location = String(b.location ?? '').trim().slice(0, 100);
    const category = String(b.category ?? 'general').trim().slice(0, 40);
    const audience = ['public', 'followers', 'private'].includes(b.audience) ? b.audience : 'public';
    const quality = ['360p', '480p', '720p', '1080p'].includes(b.quality) ? b.quality : '1080p';
    const commentsEnabled = b.commentsEnabled !== false;
    const durationSec = Math.max(0, Number(b.durationSec) || 0);
    const extractedTags = extractHashtags(`${caption} ${String(b.hashtagsText ?? '')}`);

    if (!mediaUrl && !caption) {
      res.status(400).json({ error: 'Видео, акс ё матн ворид кунед.' });
      return;
    }

    const hideLikes = Boolean(b.hideLikes);
    const hideShares = Boolean(b.hideShares);
    const effectName = String(b.effectName ?? 'none').slice(0, 40);
    const speedRate = Math.max(0.25, Math.min(3, Number(b.speedRate) || 1));
    const trimStartSec = Math.max(0, Number(b.trimStartSec) || 0);
    const trimEndSec = Math.max(0, Number(b.trimEndSec) || 0);
    const origVolume = Math.max(0, Math.min(100, b.origVolume !== undefined ? Number(b.origVolume) : 100));
    const musicVolume = Math.max(0, Math.min(100, b.musicVolume !== undefined ? Number(b.musicVolume) : 80));
    const voiceVolume = Math.max(0, Math.min(100, b.voiceVolume !== undefined ? Number(b.voiceVolume) : 100));
    const voiceUrl = validateSafeUrl(String(b.voiceUrl ?? ''));
    const textOverlays = Array.isArray(b.textOverlays) ? b.textOverlays.slice(0, 20) : [];
    const stickers = Array.isArray(b.stickers) ? b.stickers.slice(0, 40) : [];
    const shareToStory = Boolean(b.shareToStory);

    const isTrialReel = Boolean(b.isTrialReel);
    const saveToDevice = b.saveToDevice !== false;
    const moderationFrames = Array.isArray(b.moderationFrames)
      ? b.moderationFrames
          .map((u: unknown) => validateSafeUrl(String(u)))
          .filter(Boolean)
          .slice(0, 6)
      : [];

    const inserted = await db
      .insert(posts)
      .values({
        authorId: me.id,
        kind,
        caption,
        mediaUrl,
        coverUrl,
        mediaUrls: Array.isArray(b.mediaUrls) ? b.mediaUrls.map((u: unknown) => validateSafeUrl(String(u))).filter(Boolean).slice(0, 10) : [],
        filterName,
        audioTitle,
        audioUrl,
        audioCoverUrl,
        location,
        category,
        audience,
        quality,
        durationSec,
        commentsEnabled,
        hideLikes,
        hideShares,
        effectName,
        speedRate,
        trimStartSec,
        trimEndSec,
        origVolume,
        musicVolume,
        voiceVolume,
        voiceUrl,
        textOverlays,
        stickers,
        moderationStatus: 'pending',
        moderationFrames,
        isTrialReel,
        saveToDevice,
        hashtags: extractedTags,
      })
      .returning();

    for (const tag of extractedTags) {
      await db
        .insert(hashtags)
        .values({ name: tag, postsCount: 1 })
        .onConflictDoUpdate({
          target: hashtags.name,
          set: { postsCount: sql`${hashtags.postsCount} + 1`, updatedAt: new Date() },
        });
    }

    if (shareToStory && mediaUrl) {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await db.insert(stories).values({
        authorId: me.id,
        mediaUrl,
        mediaType: kind === 'image' ? 'image' : 'video',
        caption: caption.slice(0, 180),
        filterName,
        location,
        audioTitle,
        moderationStatus: 'pending',
        linkedPostId: inserted[0].id,
        expiresAt,
      });
    }

    // Trigger strict fail-closed server-side AI content moderation (video frames + cover + caption + hashtags)
    void runPostModeration(inserted[0].id);

    const hydrated = await hydratePosts(inserted, me.id);
    res.status(201).json({ post: hydrated[0] });
  } catch (error) {
    console.error('POST /api/posts failed:', error);
    res.status(500).json({ error: 'Нашри мавод номуваффақ шуд.' });
  }
});

socialRouter.delete('/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    const existing = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Пост ёфт нашуд.' });
      return;
    }
    if (existing[0].authorId !== me.id && !me.isAdmin) {
      res.status(403).json({ error: 'Шумо иҷозати нест кардани ин постро надоред.' });
      return;
    }
    await db.delete(posts).where(eq(posts.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/posts/:id failed:', error);
    res.status(500).json({ error: 'Пост нест карда нашуд.' });
  }
});

socialRouter.post('/posts/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const postRows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = postRows[0];
    if (!post) {
      res.status(404).json({ error: 'Пост ёфт нашуд.' });
      return;
    }
    const existing = await db
      .select()
      .from(postLikes)
      .where(and(eq(postLikes.postId, postId), eq(postLikes.userId, me.id)))
      .limit(1);
    if (existing[0]) {
      await db.delete(postLikes).where(eq(postLikes.id, existing[0].id));
      const updated = await db
        .update(posts)
        .set({ likesCount: sql`GREATEST(${posts.likesCount} - 1, 0)` })
        .where(eq(posts.id, postId))
        .returning({ likesCount: posts.likesCount });
      res.json({ liked: false, likesCount: updated[0]?.likesCount ?? 0 });
      return;
    }
    await db.insert(postLikes).values({ postId, userId: me.id }).onConflictDoNothing();
    const updated = await db
      .update(posts)
      .set({ likesCount: sql`${posts.likesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ likesCount: posts.likesCount });
    await pushNotification({
      recipientId: post.authorId,
      actorId: me.id,
      type: 'like',
      postId,
      text: `${me.fullName} видеои шуморо лайк кард`,
    });
    res.json({ liked: true, likesCount: updated[0]?.likesCount ?? 0 });
  } catch (error) {
    console.error('POST /api/posts/:id/like failed:', error);
    res.status(500).json({ error: 'Амали лайк иҷро нашуд.' });
  }
});

socialRouter.post('/posts/:id/repost', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const postRows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!postRows[0]) {
      res.status(404).json({ error: 'Пост ёфт нашуд.' });
      return;
    }
    const existing = await db
      .select()
      .from(reposts)
      .where(and(eq(reposts.postId, postId), eq(reposts.userId, me.id)))
      .limit(1);
    if (existing[0]) {
      await db.delete(reposts).where(eq(reposts.id, existing[0].id));
      const updated = await db
        .update(posts)
        .set({ repostsCount: sql`GREATEST(${posts.repostsCount} - 1, 0)` })
        .where(eq(posts.id, postId))
        .returning({ repostsCount: posts.repostsCount });
      res.json({ reposted: false, repostsCount: updated[0]?.repostsCount ?? 0 });
      return;
    }
    await db.insert(reposts).values({ postId, userId: me.id }).onConflictDoNothing();
    const updated = await db
      .update(posts)
      .set({ repostsCount: sql`${posts.repostsCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ repostsCount: posts.repostsCount });
    await pushNotification({
      recipientId: postRows[0].authorId,
      actorId: me.id,
      type: 'repost',
      postId,
      text: `${me.fullName} видеои шуморо Repost кард`,
    });
    res.json({ reposted: true, repostsCount: updated[0]?.repostsCount ?? 0 });
  } catch (error) {
    console.error('POST /api/posts/:id/repost failed:', error);
    res.status(500).json({ error: 'Repost иҷро нашуд.' });
  }
});

socialRouter.post('/posts/:id/share', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const postId = Number(req.params['id']);
    const updated = await db
      .update(posts)
      .set({ sharesCount: sql`${posts.sharesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ sharesCount: posts.sharesCount });
    res.json({ sharesCount: updated[0]?.sharesCount ?? 0 });
  } catch (error) {
    console.error('POST /api/posts/:id/share failed:', error);
    res.status(500).json({ error: 'Сабти мубодила иҷро нашуд.' });
  }
});

socialRouter.post('/posts/:id/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const collectionId = req.body?.collectionId ? Number(req.body.collectionId) : null;
    const existing = await db
      .select()
      .from(saves)
      .where(and(eq(saves.postId, postId), eq(saves.userId, me.id)))
      .limit(1);
    if (existing[0] && !collectionId) {
      await db.delete(saves).where(eq(saves.id, existing[0].id));
      const updated = await db
        .update(posts)
        .set({ savesCount: sql`GREATEST(${posts.savesCount} - 1, 0)` })
        .where(eq(posts.id, postId))
        .returning({ savesCount: posts.savesCount });
      res.json({ saved: false, savesCount: updated[0]?.savesCount ?? 0 });
      return;
    }
    if (existing[0]) {
      await db.update(saves).set({ collectionId }).where(eq(saves.id, existing[0].id));
      res.json({ saved: true });
      return;
    }
    await db.insert(saves).values({ postId, userId: me.id, collectionId }).onConflictDoNothing();
    const updated = await db
      .update(posts)
      .set({ savesCount: sql`${posts.savesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ savesCount: posts.savesCount });
    res.json({ saved: true, savesCount: updated[0]?.savesCount ?? 0 });
  } catch (error) {
    console.error('POST /api/posts/:id/save failed:', error);
    res.status(500).json({ error: 'Нигоҳдорӣ иҷро нашуд.' });
  }
});

socialRouter.post('/posts/:id/not-interested', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    await db.insert(notInterested).values({ userId: me.id, postId }).onConflictDoNothing();
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/posts/:id/not-interested failed:', error);
    res.status(500).json({ error: 'Амал иҷро нашуд.' });
  }
});

socialRouter.post('/posts/:id/view', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const postId = Number(req.params['id']);
    const watchSeconds = Math.max(0, Math.min(3600, Number(req.body?.watchSeconds) || 0));
    const completed = Boolean(req.body?.completed);
    const skipped = Boolean(req.body?.skipped);
    const viewerAge = viewer?.birthYear ? Math.max(0, new Date().getFullYear() - viewer.birthYear) : null;
    await db.insert(videoViews).values({
      postId,
      viewerId: viewer?.id ?? null,
      watchSeconds,
      completed,
      skipped,
      country: viewer?.country || 'Номаълум',
      viewerGender: viewer?.gender || '',
      viewerAge,
    });
    const updated = await db
      .update(posts)
      .set({ viewsCount: sql`${posts.viewsCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({
        viewsCount: posts.viewsCount,
        authorId: posts.authorId,
        caption: posts.caption,
      });

    const row = updated[0];
    let milestoneReached: number | null = null;
    if (row) {
      const milestone = detectMilestoneThreshold(row.viewsCount);
      if (milestone) {
        const insertedMilestone = await db
          .insert(postMilestones)
          .values({ postId, milestone })
          .onConflictDoNothing()
          .returning();
        if (insertedMilestone[0]) {
          milestoneReached = milestone;
          const titleSnippet = row.caption ? `«${row.caption.slice(0, 32)}»` : 'Видеои шумо';
          const text = `🎉 Табрик! ${titleSnippet} аз ${milestone} тамошо гузашт!`;
          await db.insert(notifications).values({
            recipientId: row.authorId,
            actorId: null,
            type: 'milestone',
            postId,
            text,
          });
          emitToUser(row.authorId, 'notification', {
            type: 'milestone',
            postId,
            milestone,
            viewsCount: row.viewsCount,
            text,
          });
        }
      }
    }

    res.json({ viewsCount: row?.viewsCount ?? 0, milestoneReached });
  } catch (error) {
    console.error('POST /api/posts/:id/view failed:', error);
    res.status(500).json({ error: 'Сабти тамошо иҷро нашуд.' });
  }
});

// ===== Comments =====
socialRouter.get('/posts/:id/comments', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const postId = Number(req.params['id']);
    const sort = req.query['sort'] === 'new' ? 'new' : 'top';
    const orderCols =
      sort === 'new'
        ? [desc(comments.isPinned), desc(comments.createdAt)]
        : [desc(comments.isPinned), desc(comments.likesCount), desc(comments.createdAt)];
    const rows = await db
      .select()
      .from(comments)
      .where(eq(comments.postId, postId))
      .orderBy(...orderCols)
      .limit(150);
    if (rows.length === 0) {
      res.json({ comments: [] });
      return;
    }
    const authorIds = Array.from(new Set(rows.map((r) => r.authorId)));
    const authors = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
      })
      .from(users)
      .where(inArray(users.id, authorIds));
    const authorMap = new Map(authors.map((a) => [a.id, a]));

    let likedIds = new Set<number>();
    if (viewer) {
      const likes = await db
        .select({ commentId: commentLikes.commentId })
        .from(commentLikes)
        .where(and(eq(commentLikes.userId, viewer.id), inArray(commentLikes.commentId, rows.map((r) => r.id))));
      likedIds = new Set(likes.map((x) => x.commentId));
    }

    res.json({
      comments: rows.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        likedByMe: likedIds.has(c.id),
        author: authorMap.get(c.authorId) ?? { id: c.authorId, username: 'user', fullName: 'Корбар', avatarUrl: '', isVerified: false },
      })),
    });
  } catch (error) {
    console.error('GET /api/posts/:id/comments failed:', error);
    res.status(500).json({ error: 'Шарҳҳо бор карда нашуданд.' });
  }
});

socialRouter.post('/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const body = String(req.body?.body ?? '').trim().slice(0, 1000);
    const attachmentUrlRaw = String(req.body?.attachmentUrl ?? '').trim();
    const attachmentUrl = attachmentUrlRaw.startsWith('data:image/svg+xml')
      ? attachmentUrlRaw.slice(0, 12000)
      : validateSafeUrl(attachmentUrlRaw);
    const attachmentType = ['image', 'gif'].includes(String(req.body?.attachmentType ?? ''))
      ? String(req.body.attachmentType)
      : '';
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    if (!body && !attachmentUrl) {
      res.status(400).json({ error: 'Матн, акс ё GIF ворид кунед.' });
      return;
    }
    const postRows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!postRows[0]) {
      res.status(404).json({ error: 'Пост ёфт нашуд.' });
      return;
    }
    if (!postRows[0].commentsEnabled) {
      res.status(403).json({ error: 'Шарҳгузорӣ барои ин пост хомӯш аст.' });
      return;
    }
    const inserted = await db
      .insert(comments)
      .values({ postId, authorId: me.id, parentId, body: body || (attachmentType === 'gif' ? '' : ''), attachmentUrl, attachmentType })
      .returning();
    await db
      .update(posts)
      .set({ commentsCount: sql`${posts.commentsCount} + 1` })
      .where(eq(posts.id, postId));
    // Strict AI moderation on comment text & image/GIF
    void runCommentModeration(inserted[0].id);
    await pushNotification({
      recipientId: postRows[0].authorId,
      actorId: me.id,
      type: parentId ? 'reply' : 'comment',
      postId,
      text: `${me.fullName} шарҳ навишт: ${(body || (attachmentType === 'gif' ? 'GIF' : 'Акс')).slice(0, 60)}`,
    });
    res.status(201).json({
      comment: {
        ...inserted[0],
        createdAt: inserted[0].createdAt.toISOString(),
        likedByMe: false,
        author: {
          id: me.id,
          username: me.username,
          fullName: me.fullName,
          avatarUrl: me.avatarUrl,
          isVerified: me.isVerified,
        },
      },
    });
  } catch (error) {
    console.error('POST /api/posts/:id/comments failed:', error);
    res.status(500).json({ error: 'Шарҳ сабт нашуд.' });
  }
});

socialRouter.post('/comments/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    const existing = await db
      .select()
      .from(commentLikes)
      .where(and(eq(commentLikes.commentId, id), eq(commentLikes.userId, me.id)))
      .limit(1);
    if (existing[0]) {
      await db.delete(commentLikes).where(eq(commentLikes.id, existing[0].id));
      const u = await db
        .update(comments)
        .set({ likesCount: sql`GREATEST(${comments.likesCount} - 1, 0)` })
        .where(eq(comments.id, id))
        .returning({ likesCount: comments.likesCount });
      res.json({ liked: false, likesCount: u[0]?.likesCount ?? 0 });
      return;
    }
    await db.insert(commentLikes).values({ commentId: id, userId: me.id }).onConflictDoNothing();
    const u = await db
      .update(comments)
      .set({ likesCount: sql`${comments.likesCount} + 1` })
      .where(eq(comments.id, id))
      .returning({ likesCount: comments.likesCount });
    res.json({ liked: true, likesCount: u[0]?.likesCount ?? 0 });
  } catch (error) {
    console.error('POST /api/comments/:id/like failed:', error);
    res.status(500).json({ error: 'Амал иҷро нашуд.' });
  }
});

socialRouter.delete('/comments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    const rows = await db.select().from(comments).where(eq(comments.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Шарҳ ёфт нашуд.' });
      return;
    }
    if (rows[0].authorId !== me.id && !me.isAdmin) {
      res.status(403).json({ error: 'Шумо наметавонед ин шарҳро нест кунед.' });
      return;
    }
    await db.delete(comments).where(eq(comments.id, id));
    await db
      .update(posts)
      .set({ likesCount: posts.likesCount, commentsCount: sql`GREATEST(${posts.commentsCount} - 1, 0)` })
      .where(eq(posts.id, rows[0].postId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/comments/:id failed:', error);
    res.status(500).json({ error: 'Шарҳ нест карда нашуд.' });
  }
});

// ===== Stories =====
socialRouter.get('/stories', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const now = new Date();
    const rawActive = await db
      .select()
      .from(stories)
      .where(and(gt(stories.expiresAt, now), eq(stories.isArchived, false)))
      .orderBy(desc(stories.createdAt))
      .limit(100);
    const active = rawActive.filter(
      (s) => s.moderationStatus === 'approved' || (viewer && (s.authorId === viewer.id || viewer.isAdmin)),
    );
    if (active.length === 0) {
      res.json({ groups: [] });
      return;
    }
    const authorIds = Array.from(new Set(active.map((s) => s.authorId)));
    const authorRows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
      })
      .from(users)
      .where(inArray(users.id, authorIds));
    const authorMap = new Map(authorRows.map((a) => [a.id, a]));

    let viewedSet = new Set<number>();
    let likedStorySet = new Set<number>();
    const activeIds = active.map((s) => s.id);
    const likeCountsRows = await db
      .select({ storyId: storyLikes.storyId, c: sql<number>`count(*)::int` })
      .from(storyLikes)
      .where(inArray(storyLikes.storyId, activeIds))
      .groupBy(storyLikes.storyId);
    const likeCountMap = new Map(likeCountsRows.map((x) => [x.storyId, x.c]));

    if (viewer) {
      const [vw, lk] = await Promise.all([
        db
          .select({ storyId: storyViews.storyId })
          .from(storyViews)
          .where(and(eq(storyViews.viewerId, viewer.id), inArray(storyViews.storyId, activeIds))),
        db
          .select({ storyId: storyLikes.storyId })
          .from(storyLikes)
          .where(and(eq(storyLikes.userId, viewer.id), inArray(storyLikes.storyId, activeIds))),
      ]);
      viewedSet = new Set(vw.map((x) => x.storyId));
      likedStorySet = new Set(lk.map((x) => x.storyId));
    }

    const groupMap = new Map<number, { author: typeof authorRows[0]; hasUnseen: boolean; stories: Array<Record<string, unknown>> }>();
    for (const st of active) {
      const author = authorMap.get(st.authorId);
      if (!author) continue;
      let grp = groupMap.get(st.authorId);
      if (!grp) {
        grp = { author, hasUnseen: false, stories: [] };
        groupMap.set(st.authorId, grp);
      }
      const viewedByMe = viewedSet.has(st.id);
      if (!viewedByMe) grp.hasUnseen = true;
      grp.stories.push({
        ...st,
        expiresAt: st.expiresAt.toISOString(),
        createdAt: st.createdAt.toISOString(),
        viewedByMe,
        likedByMe: likedStorySet.has(st.id),
        likesCount: likeCountMap.get(st.id) ?? 0,
        author,
      });
    }
    res.json({ groups: Array.from(groupMap.values()) });
  } catch (error) {
    console.error('GET /api/stories failed:', error);
    res.status(500).json({ error: 'Stories бор карда нашуданд.' });
  }
});

socialRouter.post('/stories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const mediaUrl = validateSafeUrl(String(req.body?.mediaUrl ?? ''));
    if (!mediaUrl) {
      res.status(400).json({ error: 'Акс ё видео барои Story интихоб кунед.' });
      return;
    }
    const mediaType = req.body?.mediaType === 'video' ? 'video' : 'image';
    const caption = String(req.body?.caption ?? '').trim().slice(0, 240);
    const filterName = String(req.body?.filterName ?? 'normal').slice(0, 40);
    const location = String(req.body?.location ?? '').trim().slice(0, 80);
    const audioTitle = String(req.body?.audioTitle ?? '').trim().slice(0, 100);
    const moderationFrames = Array.isArray(req.body?.moderationFrames)
      ? req.body.moderationFrames.map((u: unknown) => validateSafeUrl(String(u))).filter(Boolean).slice(0, 4)
      : [];
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const inserted = await db
      .insert(stories)
      .values({
        authorId: me.id,
        mediaUrl,
        mediaType,
        caption,
        filterName,
        location,
        audioTitle,
        moderationStatus: 'pending',
        expiresAt,
      })
      .returning();
    void runStoryModeration(inserted[0].id, moderationFrames);
    res.status(201).json({ story: inserted[0] });
  } catch (error) {
    console.error('POST /api/stories failed:', error);
    res.status(500).json({ error: 'Story нашр нашуд.' });
  }
});

socialRouter.post('/stories/:id/view', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const storyId = Number(req.params['id']);
    await db.insert(storyViews).values({ storyId, viewerId: me.id }).onConflictDoNothing();
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/stories/:id/view failed:', error);
    res.status(500).json({ error: 'Сабт иҷро нашуд.' });
  }
});

socialRouter.get('/stories/:id/viewers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const storyId = Number(req.params['id']);
    const st = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    if (!st[0] || st[0].authorId !== me.id) {
      res.status(403).json({ error: 'Аналитикаи Story танҳо барои муаллиф дастрас аст.' });
      return;
    }
    const viewers = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
        viewedAt: storyViews.createdAt,
      })
      .from(storyViews)
      .innerJoin(users, eq(storyViews.viewerId, users.id))
      .where(eq(storyViews.storyId, storyId))
      .orderBy(desc(storyViews.createdAt));

    const reactionsRows = await db
      .select({
        id: storyReactions.id,
        reaction: storyReactions.reaction,
        replyText: storyReactions.replyText,
        createdAt: storyReactions.createdAt,
        userId: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(storyReactions)
      .innerJoin(users, eq(storyReactions.userId, users.id))
      .where(eq(storyReactions.storyId, storyId))
      .orderBy(desc(storyReactions.createdAt));

    const reactionCounts: Record<string, number> = {};
    for (const r of reactionsRows) {
      reactionCounts[r.reaction] = (reactionCounts[r.reaction] ?? 0) + 1;
    }

    res.json({
      totalViews: viewers.length,
      uniqueViewers: viewers.length,
      viewers: viewers.map((v) => ({
        ...v,
        viewedAt: v.viewedAt.toISOString(),
      })),
      reactions: reactionsRows.map((r) => ({
        id: r.id,
        reaction: r.reaction,
        replyText: r.replyText,
        createdAt: r.createdAt.toISOString(),
        user: {
          id: r.userId,
          username: r.username,
          fullName: r.fullName,
          avatarUrl: r.avatarUrl,
        },
      })),
      reactionCounts,
    });
  } catch (error) {
    console.error('GET /api/stories/:id/viewers failed:', error);
    res.status(500).json({ error: 'Рӯйхати тамошобинон бор карда нашуд.' });
  }
});

socialRouter.post('/stories/:id/react', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const storyId = Number(req.params['id']);
    const reaction = String(req.body?.reaction ?? 'heart').slice(0, 24);
    const replyText = String(req.body?.replyText ?? '').trim().slice(0, 300);
    await db.insert(storyReactions).values({ storyId, userId: me.id, reaction, replyText });
    const st = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    if (st[0]) {
      await pushNotification({
        recipientId: st[0].authorId,
        actorId: me.id,
        type: 'story',
        text: replyText ? `${me.fullName} ба Story ҷавоб дод: ${replyText.slice(0, 50)}` : `${me.fullName} ба Story реаксия гузошт`,
      });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/stories/:id/react failed:', error);
    res.status(500).json({ error: 'Реаксия сабт нашуд.' });
  }
});

socialRouter.delete('/stories/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const storyId = Number(req.params['id']);
    await db.delete(stories).where(and(eq(stories.id, storyId), eq(stories.authorId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/stories/:id failed:', error);
    res.status(500).json({ error: 'Story нест карда нашуд.' });
  }
});

// ===== Saved & Collections =====
socialRouter.get('/saved', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const [cols, savedRows] = await Promise.all([
      db.select().from(collections).where(eq(collections.userId, me.id)).orderBy(desc(collections.createdAt)),
      db.select().from(saves).where(eq(saves.userId, me.id)).orderBy(desc(saves.createdAt)),
    ]);
    const postIds = savedRows.map((s) => s.postId);
    const postRows = postIds.length ? await db.select().from(posts).where(inArray(posts.id, postIds)) : [];
    const hydrated = await hydratePosts(postRows, me.id);
    const colCounts = new Map<number, number>();
    for (const s of savedRows) {
      if (s.collectionId) colCounts.set(s.collectionId, (colCounts.get(s.collectionId) ?? 0) + 1);
    }
    res.json({
      collections: cols.map((c) => ({ ...c, itemsCount: colCounts.get(c.id) ?? 0, createdAt: c.createdAt.toISOString() })),
      posts: hydrated,
    });
  } catch (error) {
    console.error('GET /api/saved failed:', error);
    res.status(500).json({ error: 'Нигоҳдоштаҳо бор карда нашуданд.' });
  }
});

socialRouter.post('/collections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const name = String(req.body?.name ?? '').trim().slice(0, 60);
    if (!name) {
      res.status(400).json({ error: 'Номи коллексияро ворид кунед.' });
      return;
    }
    const created = await db.insert(collections).values({ userId: me.id, name }).returning();
    res.status(201).json({ collection: { ...created[0], itemsCount: 0 } });
  } catch (error) {
    console.error('POST /api/collections failed:', error);
    res.status(500).json({ error: 'Коллексия сохта нашуд.' });
  }
});

socialRouter.delete('/collections/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    await db.delete(collections).where(and(eq(collections.id, Number(req.params['id'])), eq(collections.userId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/collections/:id failed:', error);
    res.status(500).json({ error: 'Коллексия нест карда нашуд.' });
  }
});

// ===== Search =====
socialRouter.get('/search', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = await resolveOptionalUser(req);
    const q = String(req.query['q'] ?? '').trim();
    const category = String(req.query['category'] ?? 'all');
    const sort = String(req.query['sort'] ?? 'relevant');

    if (q && viewer) {
      await db.insert(searchHistory).values({ userId: viewer.id, query: q.slice(0, 120) });
    }

    const userRows = q
      ? await db
          .select({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            avatarUrl: users.avatarUrl,
            bio: users.bio,
            isVerified: users.isVerified,
          })
          .from(users)
          .where(or(ilike(users.username, `%${q}%`), ilike(users.fullName, `%${q}%`)))
          .limit(30)
      : await db
          .select({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            avatarUrl: users.avatarUrl,
            bio: users.bio,
            isVerified: users.isVerified,
          })
          .from(users)
          .orderBy(desc(users.createdAt))
          .limit(20);

    const postFilter = q
      ? and(
          eq(posts.audience, 'public'),
          or(ilike(posts.caption, `%${q}%`), ilike(posts.audioTitle, `%${q}%`), sql`${posts.hashtags}::text ILIKE ${`%${q.toLowerCase()}%`}`),
        )
      : eq(posts.audience, 'public');

    let postRows = await db
      .select()
      .from(posts)
      .where(postFilter)
      .orderBy(desc(posts.viewsCount), desc(posts.likesCount), desc(posts.createdAt))
      .limit(60);
    if (category === 'clips' || sort === 'short') {
      postRows = postRows.filter((p) => p.kind === 'clip');
    } else if (category === 'videos' || sort === 'long') {
      postRows = postRows.filter((p) => p.kind === 'video');
    }

    if (sort === 'popular') postRows.sort((a, b) => b.likesCount - a.likesCount);
    else if (sort === 'viewed' || (!q && sort === 'relevant')) postRows.sort((a, b) => b.viewsCount - a.viewsCount || b.likesCount - a.likesCount);
    else if (sort === 'newest') postRows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const tagRows = q
      ? await db.select().from(hashtags).where(ilike(hashtags.name, `%${q.toLowerCase()}%`)).orderBy(desc(hashtags.postsCount)).limit(20)
      : await db.select().from(hashtags).orderBy(desc(hashtags.postsCount)).limit(20);

    res.json({
      accounts: userRows,
      posts: await hydratePosts(postRows, viewer?.id ?? null),
      hashtags: tagRows,
    });
  } catch (error) {
    console.error('GET /api/search failed:', error);
    res.status(500).json({ error: 'Ҷустуҷӯ иҷро нашуд.' });
  }
});

// ===== Notifications =====
socialRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientId, me.id))
      .orderBy(desc(notifications.createdAt))
      .limit(60);
    const actorIds = Array.from(new Set(rows.map((r) => r.actorId).filter((x): x is number => Boolean(x))));
    const actors = actorIds.length
      ? await db
          .select({ id: users.id, username: users.username, fullName: users.fullName, avatarUrl: users.avatarUrl })
          .from(users)
          .where(inArray(users.id, actorIds))
      : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));
    res.json({
      notifications: rows.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString(),
        actor: n.actorId ? actorMap.get(n.actorId) ?? null : null,
      })),
    });
  } catch (error) {
    console.error('GET /api/notifications failed:', error);
    res.status(500).json({ error: 'Огоҳиномаҳо бор карда нашуданд.' });
  }
});

socialRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.recipientId, me.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/read-all failed:', error);
    res.status(500).json({ error: 'Амал иҷро нашуд.' });
  }
});

socialRouter.delete('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    await db.delete(notifications).where(eq(notifications.recipientId, me.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/notifications failed:', error);
    res.status(500).json({ error: 'Огоҳиномаҳо тоза нашуданд.' });
  }
});

// ===== Reports =====
socialRouter.post('/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const targetType = ['post', 'user', 'comment'].includes(req.body?.targetType) ? req.body.targetType : 'post';
    const targetId = Number(req.body?.targetId);
    const reason = String(req.body?.reason ?? 'Other').slice(0, 60);
    const details = String(req.body?.details ?? '').slice(0, 500);
    if (!Number.isInteger(targetId)) {
      res.status(400).json({ error: 'Ҳадафи гузориш нодуруст аст.' });
      return;
    }
    const inserted = await db
      .insert(reports)
      .values({ reporterId: me.id, targetType, targetId, reason, details })
      .returning();
    res.status(201).json({ report: inserted[0] });
  } catch (error) {
    console.error('POST /api/reports failed:', error);
    res.status(500).json({ error: 'Гузориш фиристода нашуд.' });
  }
});

// ===== Analytics (Real PostgreSQL Events) =====
socialRouter.get('/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const rawPeriod = String(req.query['period'] ?? '28d');
    const periodMap: Record<string, { days: number; apiPeriod: AnalyticsPeriod; label: string }> = {
      '24h': { days: 1, apiPeriod: '24h', label: '24 соат' },
      '2d': { days: 2, apiPeriod: '2d', label: '2 рӯз' },
      '7d': { days: 7, apiPeriod: '1w', label: '7 рӯз' },
      '1w': { days: 7, apiPeriod: '1w', label: '7 рӯз' },
      '28d': { days: 28, apiPeriod: '1m', label: '28 рӯз' },
      '1m': { days: 30, apiPeriod: '1m', label: '30 рӯз' },
      '90d': { days: 90, apiPeriod: '1y', label: '90 рӯз' },
      '1y': { days: 365, apiPeriod: '1y', label: '1 сол' },
    };
    const meta = periodMap[rawPeriod] ?? periodMap['28d'];
    const period = rawPeriod in periodMap ? rawPeriod : '28d';
    const startDate = new Date(Date.now() - meta.days * 24 * 60 * 60 * 1000);
    const prevStartDate = new Date(startDate.getTime() - meta.days * 24 * 60 * 60 * 1000);

    const myPosts = await db.select().from(posts).where(eq(posts.authorId, me.id)).orderBy(desc(posts.viewsCount));
    const myPostIds = myPosts.map((p) => p.id);

    const [pViews, fRows, vViews, prevViewsRows, prevFollowersRows] = await Promise.all([
      db
        .select()
        .from(profileViews)
        .where(and(eq(profileViews.profileId, me.id), gt(profileViews.createdAt, startDate))),
      db
        .select()
        .from(follows)
        .where(and(eq(follows.followingId, me.id), gt(follows.createdAt, startDate))),
      myPostIds.length
        ? db
            .select()
            .from(videoViews)
            .where(and(inArray(videoViews.postId, myPostIds), gt(videoViews.createdAt, startDate)))
        : Promise.resolve([]),
      myPostIds.length
        ? db
            .select({ id: videoViews.id })
            .from(videoViews)
            .where(and(inArray(videoViews.postId, myPostIds), gt(videoViews.createdAt, prevStartDate)))
        : Promise.resolve([]),
      db
        .select({ id: follows.id })
        .from(follows)
        .where(and(eq(follows.followingId, me.id), gt(follows.createdAt, prevStartDate))),
    ]);

    const totalLikes = myPosts.reduce((acc, p) => acc + p.likesCount, 0);
    const totalComments = myPosts.reduce((acc, p) => acc + p.commentsCount, 0);
    const totalReposts = myPosts.reduce((acc, p) => acc + p.repostsCount, 0);
    const totalSaves = myPosts.reduce((acc, p) => acc + p.savesCount, 0);
    const totalShares = myPosts.reduce((acc, p) => acc + p.sharesCount, 0);
    const periodViewsCount = vViews.length;
    const allTimeViews = myPosts.reduce((acc, p) => acc + p.viewsCount, 0);
    const totalViews = periodViewsCount > 0 ? periodViewsCount : allTimeViews;
    const prevOnlyViews = Math.max(0, prevViewsRows.length - periodViewsCount);
    const prevOnlyFollowers = Math.max(0, prevFollowersRows.length - fRows.length);

    const growthPercent =
      prevOnlyViews > 0
        ? Math.round(((periodViewsCount - prevOnlyViews) / prevOnlyViews) * 100)
        : periodViewsCount > 0
        ? 100
        : 0;
    const followersGrowthPercent =
      prevOnlyFollowers > 0
        ? Math.round(((fRows.length - prevOnlyFollowers) / prevOnlyFollowers) * 100)
        : fRows.length > 0
        ? 100
        : 0;

    const uniqueViewerSet = new Set(vViews.map((v) => v.viewerId ?? `anon_${v.id}`));
    const reach = uniqueViewerSet.size || totalViews;
    const totalWatchSeconds = vViews.reduce((acc, v) => acc + v.watchSeconds, 0);
    const avgWatchSeconds = periodViewsCount > 0 ? totalWatchSeconds / periodViewsCount : 0;
    const skipUnder3s = vViews.filter((v) => v.watchSeconds < 3).length;
    const over3s = vViews.filter((v) => v.watchSeconds >= 3).length;
    const completions = vViews.filter((v) => v.completed).length;

    // Country breakdown from real view events
    const countryMap = new Map<string, number>();
    for (const v of vViews) {
      const c = v.country || 'Номаълум';
      countryMap.set(c, (countryMap.get(c) ?? 0) + 1);
    }
    const countries = Array.from(countryMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        percent: periodViewsCount > 0 ? Math.round((count / periodViewsCount) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Retention curve from real videoViews watchSeconds vs post.durationSec
    const postDurMap = new Map(myPosts.map((p) => [p.id, Math.max(5, p.durationSec || 15)]));
    const retentionBuckets = [0, 25, 50, 75, 100].map((pct) => {
      if (vViews.length === 0) {
        return { label: pct === 0 ? 'Оғоз' : pct === 100 ? 'Охир' : `${pct}%`, percent: pct, retention: 0 };
      }
      const stayed = vViews.filter((v) => {
        const dur = postDurMap.get(v.postId) ?? 15;
        const ratio = v.completed ? 100 : Math.min(100, (v.watchSeconds / dur) * 100);
        return pct === 0 ? true : ratio >= pct;
      }).length;
      return {
        label: pct === 0 ? 'Оғоз' : pct === 100 ? 'Охир' : `${pct}%`,
        percent: pct,
        retention: Math.round((stayed / vViews.length) * 100),
      };
    });

    // Traffic sources estimated proportionally from real follower/profile/feed activity (zero fabricated counts)
    const clipViewsCount = myPosts.filter((p) => p.kind === 'clip').reduce((s, p) => s + p.viewsCount, 0);
    const videoViewsCount = myPosts.filter((p) => p.kind !== 'clip').reduce((s, p) => s + p.viewsCount, 0);
    const profileViewsTotal = pViews.length;
    const shareTotal = totalShares + totalReposts;
    const trafficTotal = clipViewsCount + videoViewsCount + profileViewsTotal + shareTotal;
    const trafficSources =
      trafficTotal > 0
        ? [
            { label: 'Клипҳо / Тавсияҳо', color: '#FF3B6B', count: clipViewsCount, percent: Math.round((clipViewsCount / trafficTotal) * 100) },
            { label: 'Саҳифаи асосӣ', color: '#3B82F6', count: videoViewsCount, percent: Math.round((videoViewsCount / trafficTotal) * 100) },
            { label: 'Профил', color: '#10B981', count: profileViewsTotal, percent: Math.round((profileViewsTotal / trafficTotal) * 100) },
            { label: 'Мубодилатҳо', color: '#8B5CF6', count: shareTotal, percent: Math.round((shareTotal / trafficTotal) * 100) },
          ].filter((s) => s.count > 0)
        : [];

    // Top videos from real DB posts + their real retention rate
    const topVideos = myPosts.slice(0, 6).map((p) => {
      const pvRows = vViews.filter((v) => v.postId === p.id);
      const retentionPct =
        pvRows.length > 0
          ? Math.round((pvRows.filter((v) => v.completed).length / pvRows.length) * 100)
          : p.viewsCount > 0 && p.likesCount > 0
          ? Math.min(100, Math.round((p.likesCount / p.viewsCount) * 100))
          : 0;
      return {
        id: p.id,
        caption: p.caption || (p.kind === 'clip' ? 'Клип бе тавсиф' : 'Видео бе тавсиф'),
        kind: p.kind,
        coverUrl: p.coverUrl,
        mediaUrl: p.mediaUrl,
        durationSec: p.durationSec,
        viewsCount: p.viewsCount,
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        sharesCount: p.sharesCount,
        retentionPct,
        createdAt: p.createdAt.toISOString(),
      };
    });

    // Age breakdown strictly from real consented birthYear on accounts of viewers/followers
    const audienceIds = Array.from(
      new Set([
        ...fRows.map((f) => f.followerId),
        ...vViews.map((v) => v.viewerId).filter((x): x is number => Boolean(x)),
      ]),
    );
    const audienceUsers = audienceIds.length
      ? await db.select({ birthYear: users.birthYear }).from(users).where(inArray(users.id, audienceIds))
      : [];
    const age = computeAgeDistribution(audienceUsers.map((u) => u.birthYear));

    // Time series chart grouped by date bucket
    const bucketMap = new Map<string, { label: string; views: number; profileViews: number; followers: number }>();
    const fmt = (d: Date) =>
      meta.apiPeriod === '24h'
        ? `${String(d.getHours()).padStart(2, '0')}:00`
        : d.toLocaleDateString('tg-TJ', { day: '2-digit', month: '2-digit' });
    for (const v of vViews) {
      const k = fmt(v.createdAt);
      const b = bucketMap.get(k) ?? { label: k, views: 0, profileViews: 0, followers: 0 };
      b.views += 1;
      bucketMap.set(k, b);
    }
    for (const pv of pViews) {
      const k = fmt(pv.createdAt);
      const b = bucketMap.get(k) ?? { label: k, views: 0, profileViews: 0, followers: 0 };
      b.profileViews += 1;
      bucketMap.set(k, b);
    }
    for (const fl of fRows) {
      const k = fmt(fl.createdAt);
      const b = bucketMap.get(k) ?? { label: k, views: 0, profileViews: 0, followers: 0 };
      b.followers += 1;
      bucketMap.set(k, b);
    }

    res.json({
      period,
      periodLabel: meta.label,
      summary: {
        postsCount: myPosts.length,
        totalViews,
        uniqueViewers: uniqueViewerSet.size,
        profileViews: pViews.length,
        newFollowers: fRows.length,
        totalLikes,
        totalComments,
        totalReposts,
        totalSaves,
        totalShares,
        totalWatchSeconds,
        avgWatchSeconds,
        skipUnder3s,
        over3s,
        completions,
        retentionRate: periodViewsCount > 0 ? Math.round((completions / periodViewsCount) * 100) : 0,
        growthPercent,
        followersGrowthPercent,
      },
      engagementRates: computeEngagementRates({
        reach,
        likes: totalLikes,
        comments: totalComments,
        reposts: totalReposts,
        saves: totalSaves,
        shares: totalShares,
      }),
      retentionCurve: retentionBuckets,
      trafficSources,
      topVideos,
      countries,
      age,
      series: Array.from(bucketMap.values()),
    });
  } catch (error) {
    console.error('GET /api/analytics failed:', error);
    res.status(500).json({ error: 'Омор бор карда нашуд.' });
  }
});
