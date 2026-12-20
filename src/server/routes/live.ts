import { Router } from 'express';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  giftTransactions,
  liveComments,
  liveStreams,
  notifications,
  users,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { COIN_PACKAGES, GIFT_CATALOG } from '../../utils/features.ts';
import { emitToUser } from '../sse.ts';

export const liveRouter = Router();

liveRouter.get('/streams', optionalAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(liveStreams)
      .orderBy(desc(liveStreams.isActive), desc(liveStreams.viewersCount), desc(liveStreams.startedAt))
      .limit(30);

    if (rows.length === 0) {
      res.json({ streams: [] });
      return;
    }

    const hostIds = Array.from(new Set(rows.map((r) => r.hostId)));
    const hosts = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
      })
      .from(users)
      .where(inArray(users.id, hostIds));
    const hostMap = new Map(hosts.map((h) => [h.id, h]));

    res.json({
      streams: rows
        .filter((s) => hostMap.has(s.hostId))
        .map((s) => ({
          id: s.id,
          hostId: s.hostId,
          title: s.title,
          category: s.category,
          isActive: s.isActive,
          viewersCount: s.viewersCount,
          likesCount: s.likesCount,
          giftsTotalCoins: s.giftsTotalCoins,
          startedAt: s.startedAt.toISOString(),
          endedAt: s.endedAt ? s.endedAt.toISOString() : null,
          host: hostMap.get(s.hostId)!,
        })),
    });
  } catch (error) {
    console.error('GET /api/live/streams failed:', error);
    res.status(500).json({ error: 'Рӯйхати эфирҳо бор карда нашуд.' });
  }
});

liveRouter.post('/streams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const title = String(req.body?.title ?? '').trim().slice(0, 120) || `Эфири мустақими ${me.fullName}`;
    const category = String(req.body?.category ?? 'general').trim().slice(0, 40) || 'general';

    // Close any stale active stream owned by this user
    await db
      .update(liveStreams)
      .set({ isActive: false, endedAt: new Date() })
      .where(and(eq(liveStreams.hostId, me.id), eq(liveStreams.isActive, true)));

    const inserted = await db
      .insert(liveStreams)
      .values({
        hostId: me.id,
        title,
        category,
        isActive: true,
        viewersCount: 1,
      })
      .returning();

    const s = inserted[0];
    res.status(201).json({
      stream: {
        ...s,
        startedAt: s.startedAt.toISOString(),
        endedAt: null,
        host: {
          id: me.id,
          username: me.username,
          fullName: me.fullName,
          avatarUrl: me.avatarUrl,
          isVerified: me.isVerified,
        },
      },
    });
  } catch (error) {
    console.error('POST /api/live/streams failed:', error);
    res.status(500).json({ error: 'Оғози эфир номуваффақ шуд.' });
  }
});

liveRouter.post('/streams/:id/end', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const streamId = Number(req.params['id']);
    if (!Number.isInteger(streamId)) {
      res.status(400).json({ error: 'ID нодуруст аст.' });
      return;
    }
    const updated = await db
      .update(liveStreams)
      .set({ isActive: false, endedAt: new Date() })
      .where(and(eq(liveStreams.id, streamId), eq(liveStreams.hostId, me.id)))
      .returning();
    if (!updated[0]) {
      res.status(404).json({ error: 'Эфир ёфт нашуд ё шумо соҳиби он нестед.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/live/streams/:id/end failed:', error);
    res.status(500).json({ error: 'Қатъ кардани эфир иҷро нашуд.' });
  }
});

liveRouter.post('/streams/:id/join', optionalAuth, async (req, res) => {
  try {
    const streamId = Number(req.params['id']);
    if (!Number.isInteger(streamId)) {
      res.status(400).json({ error: 'ID нодуруст аст.' });
      return;
    }
    const updated = await db
      .update(liveStreams)
      .set({ viewersCount: sql`${liveStreams.viewersCount} + 1` })
      .where(and(eq(liveStreams.id, streamId), eq(liveStreams.isActive, true)))
      .returning({ viewersCount: liveStreams.viewersCount });
    res.json({ viewersCount: updated[0]?.viewersCount ?? 0 });
  } catch (error) {
    console.error('POST /api/live/streams/:id/join failed:', error);
    res.status(500).json({ error: 'Пайвастшавӣ номуваффақ шуд.' });
  }
});

liveRouter.post('/streams/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const streamId = Number(req.params['id']);
    if (!Number.isInteger(streamId)) {
      res.status(400).json({ error: 'ID нодуруст аст.' });
      return;
    }
    const updated = await db
      .update(liveStreams)
      .set({ likesCount: sql`${liveStreams.likesCount} + 1` })
      .where(eq(liveStreams.id, streamId))
      .returning({ likesCount: liveStreams.likesCount });
    res.json({ likesCount: updated[0]?.likesCount ?? 0 });
  } catch (error) {
    console.error('POST /api/live/streams/:id/like failed:', error);
    res.status(500).json({ error: 'Лайк сабт нашуд.' });
  }
});

liveRouter.get('/streams/:id/comments', optionalAuth, async (req, res) => {
  try {
    const streamId = Number(req.params['id']);
    if (!Number.isInteger(streamId)) {
      res.status(400).json({ error: 'ID нодуруст аст.' });
      return;
    }
    const rows = await db
      .select()
      .from(liveComments)
      .where(eq(liveComments.streamId, streamId))
      .orderBy(desc(liveComments.createdAt))
      .limit(60);

    const authorIds = Array.from(new Set(rows.map((r) => r.authorId)));
    const authors = authorIds.length
      ? await db
          .select({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            avatarUrl: users.avatarUrl,
            isVerified: users.isVerified,
          })
          .from(users)
          .where(inArray(users.id, authorIds))
      : [];
    const authorMap = new Map(authors.map((a) => [a.id, a]));

    res.json({
      comments: rows
        .reverse()
        .filter((c) => authorMap.has(c.authorId))
        .map((c) => ({
          id: c.id,
          streamId: c.streamId,
          authorId: c.authorId,
          body: c.body,
          createdAt: c.createdAt.toISOString(),
          author: authorMap.get(c.authorId)!,
        })),
    });
  } catch (error) {
    console.error('GET /api/live/streams/:id/comments failed:', error);
    res.status(500).json({ error: 'Шарҳҳои эфир бор карда нашуданд.' });
  }
});

liveRouter.post('/streams/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const streamId = Number(req.params['id']);
    const body = String(req.body?.body ?? '').trim().slice(0, 300);
    if (!Number.isInteger(streamId) || !body) {
      res.status(400).json({ error: 'Матни паёмро нависед.' });
      return;
    }
    const inserted = await db
      .insert(liveComments)
      .values({ streamId, authorId: me.id, body })
      .returning();
    const c = inserted[0];
    res.status(201).json({
      comment: {
        id: c.id,
        streamId: c.streamId,
        authorId: c.authorId,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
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
    console.error('POST /api/live/streams/:id/comments failed:', error);
    res.status(500).json({ error: 'Шарҳ фиристода нашуд.' });
  }
});

liveRouter.get('/gifts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const txs = await db
      .select()
      .from(giftTransactions)
      .where(sql`${giftTransactions.senderId} = ${me.id} OR ${giftTransactions.recipientId} = ${me.id}`)
      .orderBy(desc(giftTransactions.createdAt))
      .limit(30);

    res.json({
      catalog: GIFT_CATALOG,
      packages: COIN_PACKAGES,
      coinsBalance: me.coinsBalance,
      paymentGatewayConfigured: Boolean(process.env['STRIPE_SECRET_KEY'] || process.env['PAYMENT_API_KEY']),
      transactions: txs.map((t) => ({
        id: t.id,
        streamId: t.streamId,
        giftCode: t.giftCode,
        giftName: t.giftName,
        coins: t.coins,
        createdAt: t.createdAt.toISOString(),
        direction: t.senderId === me.id ? 'sent' : 'received',
      })),
    });
  } catch (error) {
    console.error('GET /api/live/gifts failed:', error);
    res.status(500).json({ error: 'Мағозаи туҳфаҳо бор карда нашуд.' });
  }
});

liveRouter.post('/streams/:id/gift', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const streamId = Number(req.params['id']);
    const giftCode = String(req.body?.giftCode ?? '').trim();
    const gift = GIFT_CATALOG.find((g) => g.code === giftCode);
    if (!Number.isInteger(streamId) || !gift) {
      res.status(400).json({ error: 'Туҳфаи дурустро интихоб кунед.' });
      return;
    }

    const streamRows = await db
      .select()
      .from(liveStreams)
      .where(eq(liveStreams.id, streamId))
      .limit(1);
    const stream = streamRows[0];
    if (!stream) {
      res.status(404).json({ error: 'Эфир ёфт нашуд.' });
      return;
    }

    if (stream.hostId === me.id) {
      res.status(400).json({ error: 'Ба худатон туҳфа фиристода намешавад.' });
      return;
    }

    // Atomic balance debit — never grants fake coins
    const debited = await db
      .update(users)
      .set({ coinsBalance: sql`${users.coinsBalance} - ${gift.coins}` })
      .where(and(eq(users.id, me.id), gte(users.coinsBalance, gift.coins)))
      .returning({ coinsBalance: users.coinsBalance });

    if (!debited[0]) {
      res.status(400).json({
        error: `Тангаҳои шумо кифоя нестанд (${me.coinsBalance} / ${gift.coins}). Барои хариди тангаҳо системаи пардохт лозим аст.`,
        coinsBalance: me.coinsBalance,
      });
      return;
    }

    await db
      .update(users)
      .set({ coinsBalance: sql`${users.coinsBalance} + ${gift.coins}` })
      .where(eq(users.id, stream.hostId));

    await db
      .update(liveStreams)
      .set({ giftsTotalCoins: sql`${liveStreams.giftsTotalCoins} + ${gift.coins}` })
      .where(eq(liveStreams.id, streamId));

    const tx = await db
      .insert(giftTransactions)
      .values({
        streamId,
        senderId: me.id,
        recipientId: stream.hostId,
        giftCode: gift.code,
        giftName: gift.name,
        coins: gift.coins,
      })
      .returning();

    await db.insert(liveComments).values({
      streamId,
      authorId: me.id,
      body: `${gift.emoji} ${gift.name} (${gift.coins} танга) фиристод!`,
    });

    await db.insert(notifications).values({
      recipientId: stream.hostId,
      actorId: me.id,
      type: 'gift',
      text: `${me.fullName} ба шумо ${gift.emoji} ${gift.name} (${gift.coins} танга) фиристод!`,
    });
    emitToUser(stream.hostId, 'notification', { type: 'gift', coins: gift.coins });

    res.status(201).json({
      transaction: tx[0],
      coinsBalance: debited[0].coinsBalance,
    });
  } catch (error) {
    console.error('POST /api/live/streams/:id/gift failed:', error);
    res.status(500).json({ error: 'Фиристодани туҳфа иҷро нашуд.' });
  }
});
