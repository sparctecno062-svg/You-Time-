import { Router } from 'express';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  comments,
  conversations,
  follows,
  messages,
  notifications,
  posts,
  stories,
  storyLikes,
  users,
  videoViews,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { extractHashtags, validateSafeUrl } from '../../utils/validation.ts';
import { computeAgeDistribution } from '../../utils/analytics.ts';
import { emitToUser } from '../sse.ts';

export const extrasRouter = Router();

// ===== Share recipients (real followed accounts + real chat peers) =====
extrasRouter.get('/share/recipients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });

    const [myConvs, myFollows] = await Promise.all([
      db
        .select()
        .from(conversations)
        .where(or(eq(conversations.userAId, me.id), eq(conversations.userBId, me.id)))
        .orderBy(desc(conversations.lastMessageAt))
        .limit(30),
      db
        .select({ followingId: follows.followingId })
        .from(follows)
        .where(eq(follows.followerId, me.id))
        .limit(50),
    ]);

    const peerConvMap = new Map<number, number>();
    for (const c of myConvs) {
      const peerId = c.userAId === me.id ? c.userBId : c.userAId;
      if (peerId !== me.id && !peerConvMap.has(peerId)) {
        peerConvMap.set(peerId, c.id);
      }
    }

    const followIds = new Set(myFollows.map((f) => f.followingId).filter((id) => id !== me.id));
    const allIds = Array.from(new Set([...peerConvMap.keys(), ...followIds]));
    if (allIds.length === 0) {
      res.json({ recipients: [] });
      return;
    }

    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
      })
      .from(users)
      .where(and(inArray(users.id, allIds), eq(users.isSuspended, false)));

    const recipients = rows
      .map((u) => ({
        ...u,
        relation: peerConvMap.has(u.id) ? 'chat' : 'following',
        conversationId: peerConvMap.get(u.id),
      }))
      .sort((a, b) => (a.relation === b.relation ? 0 : a.relation === 'chat' ? -1 : 1));

    res.json({ recipients });
  } catch (error) {
    console.error('GET /api/share/recipients failed:', error);
    res.status(500).json({ error: 'Рӯйхати дӯстон бор карда нашуд.' });
  }
});

// Send a video/post directly into a friend's chat and increment sharesCount
extrasRouter.post('/posts/:id/share-to', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const recipientId = Number(req.body?.recipientId);
    if (!postId || !recipientId || recipientId === me.id) {
      res.status(400).json({ error: 'Қабулкунанда нодуруст аст.' });
      return;
    }

    const postRows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = postRows[0];
    if (!post) {
      res.status(404).json({ error: 'Видео ёфт нашуд.' });
      return;
    }

    const peerRows = await db.select({ id: users.id, fullName: users.fullName }).from(users).where(eq(users.id, recipientId)).limit(1);
    if (!peerRows[0]) {
      res.status(404).json({ error: 'Корбар ёфт нашуд.' });
      return;
    }

    const existingConv = await db
      .select()
      .from(conversations)
      .where(
        or(
          and(eq(conversations.userAId, me.id), eq(conversations.userBId, recipientId)),
          and(eq(conversations.userAId, recipientId), eq(conversations.userBId, me.id)),
        ),
      )
      .limit(1);

    let conv = existingConv[0];
    if (!conv) {
      const [created] = await db
        .insert(conversations)
        .values({ userAId: me.id, userBId: recipientId, lastMessageAt: new Date() })
        .returning();
      conv = created;
    } else {
      await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conv.id));
    }

    const shareBody = post.caption
      ? `🎬 Видео фиристод: «${post.caption.slice(0, 80)}»`
      : '🎬 Видеои YouTime фиристод';
    const [msg] = await db
      .insert(messages)
      .values({
        conversationId: conv.id,
        senderId: me.id,
        body: shareBody,
        attachmentUrl: post.coverUrl || post.mediaUrl || '',
        attachmentType: 'post',
      })
      .returning();

    const updatedPost = await db
      .update(posts)
      .set({ sharesCount: sql`${posts.sharesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ sharesCount: posts.sharesCount });

    const [notif] = await db
      .insert(notifications)
      .values({
        recipientId,
        actorId: me.id,
        type: 'message',
        postId,
        text: `${me.fullName} ба шумо видео фиристод`,
      })
      .returning();

    emitToUser(recipientId, 'message', {
      ...msg,
      deliveredAt: msg.deliveredAt.toISOString(),
      seenAt: null,
      createdAt: msg.createdAt.toISOString(),
    });
    if (notif) emitToUser(recipientId, 'notification', notif);

    res.json({ ok: true, conversationId: conv.id, sharesCount: updatedPost[0]?.sharesCount ?? post.sharesCount + 1 });
  } catch (error) {
    console.error('POST /api/posts/:id/share-to failed:', error);
    res.status(500).json({ error: 'Фиристодани видео номуваффақ шуд.' });
  }
});

// ===== Edit Post (caption, hashtags, cover, hideLikes, hideShares) =====
extrasRouter.patch('/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const existing = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = existing[0];
    if (!post) {
      res.status(404).json({ error: 'Видео ёфт нашуд.' });
      return;
    }
    if (post.authorId !== me.id && !me.isAdmin) {
      res.status(403).json({ error: 'Шумо наметавонед ин видеоро таҳрир кунед.' });
      return;
    }

    const b = req.body ?? {};
    const patch: Partial<typeof posts.$inferInsert> = { updatedAt: new Date() };
    if (typeof b.caption === 'string') {
      patch.caption = b.caption.trim().slice(0, 2000);
    }
    if (typeof b.hashtagsText === 'string' || typeof b.caption === 'string') {
      const cap = typeof b.caption === 'string' ? b.caption : post.caption;
      const tagsText = typeof b.hashtagsText === 'string' ? b.hashtagsText : post.hashtags.map((h) => `#${h}`).join(' ');
      patch.hashtags = extractHashtags(`${cap} ${tagsText}`);
    }
    if (typeof b.coverUrl === 'string') {
      patch.coverUrl = validateSafeUrl(b.coverUrl);
    }
    if (typeof b.hideLikes === 'boolean') patch.hideLikes = b.hideLikes;
    if (typeof b.hideShares === 'boolean') patch.hideShares = b.hideShares;

    const [updated] = await db.update(posts).set(patch).where(eq(posts.id, postId)).returning();
    res.json({ post: updated });
  } catch (error) {
    console.error('PATCH /api/posts/:id failed:', error);
    res.status(500).json({ error: 'Таҳрири видео сабт нашуд.' });
  }
});

// ===== Owner-only Per-Video Deep Analytics =====
extrasRouter.get('/posts/:id/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const postId = Number(req.params['id']);
    const existing = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = existing[0];
    if (!post) {
      res.status(404).json({ error: 'Видео ёфт нашуд.' });
      return;
    }
    if (post.authorId !== me.id && !me.isAdmin) {
      res.status(403).json({ error: 'Аналитика танҳо барои соҳиби видео дастрас аст.' });
      return;
    }

    const viewRows = await db
      .select()
      .from(videoViews)
      .where(eq(videoViews.postId, postId))
      .orderBy(desc(videoViews.createdAt))
      .limit(500);

    const uniqueViewerIds = Array.from(new Set(viewRows.map((v) => v.viewerId).filter((id): id is number => id !== null)));
    const viewerUsers =
      uniqueViewerIds.length > 0
        ? await db
            .select({
              id: users.id,
              username: users.username,
              fullName: users.fullName,
              avatarUrl: users.avatarUrl,
              gender: users.gender,
              birthYear: users.birthYear,
              country: users.country,
            })
            .from(users)
            .where(inArray(users.id, uniqueViewerIds))
        : [];
    const viewerMap = new Map(viewerUsers.map((u) => [u.id, u]));

    const totalWatch = viewRows.reduce((sum, v) => sum + (v.watchSeconds || 0), 0);
    const avgWatchSeconds = viewRows.length > 0 ? Number((totalWatch / viewRows.length).toFixed(1)) : 0;
    const completedCount = viewRows.filter((v) => v.completed).length;
    const completionRate = viewRows.length > 0 ? Number(((completedCount / viewRows.length) * 100).toFixed(1)) : 0;

    // Countries breakdown
    const countryMap = new Map<string, number>();
    const genderMap = new Map<string, number>();
    const birthYears: Array<number | null> = [];

    for (const v of viewRows) {
      const u = v.viewerId ? viewerMap.get(v.viewerId) : undefined;
      const country = (v.country && v.country !== 'Номаълум' ? v.country : u?.country) || 'Номаълум';
      countryMap.set(country, (countryMap.get(country) ?? 0) + 1);

      const gRaw = v.viewerGender || u?.gender || '';
      const gLabel = gRaw === 'male' ? 'Мард' : gRaw === 'female' ? 'Зан' : gRaw === 'other' ? 'Дигар' : 'Номаълум';
      genderMap.set(gLabel, (genderMap.get(gLabel) ?? 0) + 1);

      if (v.viewerAge && v.viewerAge > 0) {
        birthYears.push(new Date().getFullYear() - v.viewerAge);
      } else if (u?.birthYear) {
        birthYears.push(u.birthYear);
      }
    }

    const totalForPct = Math.max(1, viewRows.length);
    const countries = Array.from(countryMap.entries())
      .map(([label, count]) => ({ label, count, percent: Math.round((count / totalForPct) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
    const genders = Array.from(genderMap.entries())
      .map(([label, count]) => ({ label, count, percent: Math.round((count / totalForPct) * 100) }))
      .sort((a, b) => b.count - a.count);

    const ageDist = computeAgeDistribution(birthYears);
    const ages = ageDist.items.map((b) => ({
      label: b.range,
      count: b.count,
      percent: Math.round(b.percent),
    }));

    const seenAccount = new Set<number>();
    const recentViewers = [];
    for (const v of viewRows) {
      if (!v.viewerId || seenAccount.has(v.viewerId)) continue;
      const u = viewerMap.get(v.viewerId);
      if (!u) continue;
      seenAccount.add(v.viewerId);
      recentViewers.push({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl,
        watchSeconds: v.watchSeconds,
        completed: v.completed,
        viewedAt: v.createdAt.toISOString(),
      });
      if (recentViewers.length >= 25) break;
    }

    res.json({
      post: {
        id: post.id,
        kind: post.kind,
        caption: post.caption,
        mediaUrl: post.mediaUrl,
        createdAt: post.createdAt.toISOString(),
        viewsCount: post.viewsCount,
        likesCount: post.likesCount,
        commentsCount: post.commentsCount,
        sharesCount: post.sharesCount,
        savesCount: post.savesCount,
        repostsCount: post.repostsCount,
        moderationStatus: post.moderationStatus,
      },
      uniqueViewersCount: uniqueViewerIds.length,
      avgWatchSeconds,
      completionRate,
      countries,
      genders,
      ages,
      recentViewers,
    });
  } catch (error) {
    console.error('GET /api/posts/:id/analytics failed:', error);
    res.status(500).json({ error: 'Аналитикаи видео бор карда нашуд.' });
  }
});

// ===== Edit Comment =====
extrasRouter.patch('/comments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    const body = String(req.body?.body ?? '').trim().slice(0, 1000);
    if (!body) {
      res.status(400).json({ error: 'Матни шарҳ наметавонад холӣ бошад.' });
      return;
    }
    const rows = await db.select().from(comments).where(eq(comments.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Шарҳ ёфт нашуд.' });
      return;
    }
    if (rows[0].authorId !== me.id && !me.isAdmin) {
      res.status(403).json({ error: 'Шумо наметавонед ин шарҳро таҳрир кунед.' });
      return;
    }
    const [updated] = await db
      .update(comments)
      .set({ body, updatedAt: new Date() })
      .where(eq(comments.id, id))
      .returning();
    res.json({
      comment: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('PATCH /api/comments/:id failed:', error);
    res.status(500).json({ error: 'Таҳрири шарҳ иҷро нашуд.' });
  }
});

// ===== Story Like Toggle =====
extrasRouter.post('/stories/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const storyId = Number(req.params['id']);
    const stRows = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    if (!stRows[0]) {
      res.status(404).json({ error: 'Story ёфт нашуд.' });
      return;
    }

    const existing = await db
      .select()
      .from(storyLikes)
      .where(and(eq(storyLikes.storyId, storyId), eq(storyLikes.userId, me.id)))
      .limit(1);

    let liked = false;
    if (existing[0]) {
      await db.delete(storyLikes).where(eq(storyLikes.id, existing[0].id));
      liked = false;
    } else {
      await db.insert(storyLikes).values({ storyId, userId: me.id }).onConflictDoNothing();
      liked = true;
      if (stRows[0].authorId !== me.id) {
        const [notif] = await db
          .insert(notifications)
          .values({
            recipientId: stRows[0].authorId,
            actorId: me.id,
            type: 'story',
            text: `${me.fullName} ба Story-и шумо лайк гузошт`,
          })
          .returning();
        if (notif) emitToUser(stRows[0].authorId, 'notification', notif);
      }
    }

    const countRows = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(storyLikes)
      .where(eq(storyLikes.storyId, storyId));

    res.json({ liked, likesCount: countRows[0]?.c ?? 0 });
  } catch (error) {
    console.error('POST /api/stories/:id/like failed:', error);
    res.status(500).json({ error: 'Лайки Story сабт нашуд.' });
  }
});

// ===== Pin / Unpin Comment (post owner or admin only) =====
extrasRouter.post('/comments/:id/pin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    const cRows = await db.select().from(comments).where(eq(comments.id, id)).limit(1);
    const comment = cRows[0];
    if (!comment) {
      res.status(404).json({ error: 'Шарҳ ёфт нашуд.' });
      return;
    }
    const pRows = await db.select().from(posts).where(eq(posts.id, comment.postId)).limit(1);
    const post = pRows[0];
    if (!post || (post.authorId !== me.id && !me.isAdmin)) {
      res.status(403).json({ error: 'Танҳо соҳиби видео метавонад шарҳро пин кунад.' });
      return;
    }
    const nextPinned = !comment.isPinned;
    if (nextPinned) {
      await db.update(comments).set({ isPinned: false }).where(eq(comments.postId, post.id));
    }
    await db.update(comments).set({ isPinned: nextPinned }).where(eq(comments.id, comment.id));
    res.json({ isPinned: nextPinned });
  } catch (error) {
    console.error('POST /api/comments/:id/pin failed:', error);
    res.status(500).json({ error: 'Пин кардани шарҳ иҷро нашуд.' });
  }
});

// ===== Live Unread Counts (Notifications + Messages + Requests) =====
extrasRouter.get('/unread-counts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const [unreadNotifs, myConvs] = await Promise.all([
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.recipientId, me.id), eq(notifications.isRead, false))),
      db
        .select({ id: conversations.id, requestStatus: conversations.requestStatus, createdById: conversations.createdById })
        .from(conversations)
        .where(or(eq(conversations.userAId, me.id), eq(conversations.userBId, me.id))),
    ]);
    const convIds = myConvs.map((c) => c.id);
    let unreadMessages = 0;
    if (convIds.length > 0) {
      const mRows = await db
        .select({ c: sql<number>`count(*)::int` })
        .from(messages)
        .where(and(inArray(messages.conversationId, convIds), sql`${messages.senderId} <> ${me.id}`, sql`${messages.seenAt} IS NULL`));
      unreadMessages = mRows[0]?.c ?? 0;
    }
    const messageRequests = myConvs.filter((c) => c.requestStatus === 'pending' && c.createdById !== me.id).length;
    res.json({
      notifications: unreadNotifs[0]?.c ?? 0,
      messages: unreadMessages,
      messageRequests,
    });
  } catch (error) {
    console.error('GET /api/unread-counts failed:', error);
    res.status(500).json({ error: 'Шумораи паёмҳо бор карда нашуд.' });
  }
});

