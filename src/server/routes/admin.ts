import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  mediaFiles,
  notifications,
  platformClaimSlots,
  posts,
  reports,
  stories,
  subscriptions,
  users,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { isGeminiConfigured } from '../../lib/gemini.ts';
import { emitToUser } from '../sse.ts';
import { FREE_SLOT_KEY, PREMIUM_PLANS } from './premium.ts';

export const adminRouter = Router();

async function ensureAdmin(req: AuthRequest) {
  const me = await getOrCreateUser({
    uid: req.user!.uid,
    email: req.user!.email ?? '',
    name: req.user!.name,
    picture: req.user!.picture,
  });
  if (!me.isAdmin) {
    return null;
  }
  return me;
}

adminRouter.get('/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const admin = await ensureAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Ин бахш танҳо барои маъмури платформа дастрас аст.' });
      return;
    }
    const [uCnt, pCnt, sCnt, rOpen, storageSum, recentUsers, openReports, logs, subRows, freeClaim] = await Promise.all([
      db.select({ c: sql<number>`count(*)::int` }).from(users),
      db.select({ c: sql<number>`count(*)::int` }).from(posts),
      db.select({ c: sql<number>`count(*)::int` }).from(stories),
      db.select({ c: sql<number>`count(*)::int` }).from(reports).where(eq(reports.status, 'open')),
      db.select({ s: sql<number>`coalesce(sum(${mediaFiles.sizeBytes}), 0)::bigint` }).from(mediaFiles),
      db
        .select({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          email: users.email,
          isAdmin: users.isAdmin,
          isSuspended: users.isSuspended,
          isVerified: users.isVerified,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(50),
      db.select().from(reports).orderBy(desc(reports.createdAt)).limit(50),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30),
      db
        .select({
          id: subscriptions.id,
          userId: subscriptions.userId,
          plan: subscriptions.plan,
          priceCents: subscriptions.priceCents,
          status: subscriptions.status,
          isFreeFounder: subscriptions.isFreeFounder,
          contactNote: subscriptions.contactNote,
          expiresAt: subscriptions.expiresAt,
          createdAt: subscriptions.createdAt,
          username: users.username,
          fullName: users.fullName,
          email: users.email,
        })
        .from(subscriptions)
        .innerJoin(users, eq(subscriptions.userId, users.id))
        .orderBy(desc(subscriptions.updatedAt))
        .limit(50),
      db
        .select({
          claimedByUserId: platformClaimSlots.claimedByUserId,
          claimedAt: platformClaimSlots.claimedAt,
          username: users.username,
        })
        .from(platformClaimSlots)
        .innerJoin(users, eq(platformClaimSlots.claimedByUserId, users.id))
        .where(eq(platformClaimSlots.slotKey, FREE_SLOT_KEY))
        .limit(1),
    ]);

    res.json({
      stats: {
        usersCount: uCnt[0]?.c ?? 0,
        postsCount: pCnt[0]?.c ?? 0,
        storiesCount: sCnt[0]?.c ?? 0,
        openReportsCount: rOpen[0]?.c ?? 0,
        storageBytes: Number(storageSum[0]?.s ?? 0),
        aiConnected: isGeminiConfigured(),
      },
      users: recentUsers,
      reports: openReports,
      logs,
      freeSlot: freeClaim[0]
        ? { claimed: true, remaining: 0, claimedByUsername: freeClaim[0].username, claimedAt: freeClaim[0].claimedAt.toISOString() }
        : { claimed: false, remaining: 1, claimedByUsername: null, claimedAt: null },
      premiumRequests: subRows.map((s) => ({
        ...s,
        priceUsd: s.priceCents / 100,
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/overview failed:', error);
    res.status(500).json({ error: 'Панели админ бор карда нашуд.' });
  }
});

adminRouter.patch('/users/:id/suspend', requireAuth, async (req: AuthRequest, res) => {
  try {
    const admin = await ensureAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const id = Number(req.params['id']);
    const isSuspended = Boolean(req.body?.isSuspended);
    const updated = await db
      .update(users)
      .set({ isSuspended, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({ id: users.id, isSuspended: users.isSuspended });
    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: isSuspended ? 'suspend_user' : 'restore_user',
      entityType: 'user',
      entityId: String(id),
    });
    res.json({ user: updated[0] });
  } catch (error) {
    console.error('PATCH /api/admin/users/:id/suspend failed:', error);
    res.status(500).json({ error: 'Амал иҷро нашуд.' });
  }
});

adminRouter.patch('/reports/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const admin = await ensureAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const id = Number(req.params['id']);
    const status = ['open', 'reviewed', 'dismissed', 'actioned'].includes(req.body?.status)
      ? req.body.status
      : 'reviewed';
    const updated = await db
      .update(reports)
      .set({ status, updatedAt: new Date() })
      .where(eq(reports.id, id))
      .returning();
    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: `report_${status}`,
      entityType: 'report',
      entityId: String(id),
    });
    res.json({ report: updated[0] });
  } catch (error) {
    console.error('PATCH /api/admin/reports/:id failed:', error);
    res.status(500).json({ error: 'Гузориш навсозӣ нашуд.' });
  }
});

adminRouter.post('/premium/:userId/approve', requireAuth, async (req: AuthRequest, res) => {
  try {
    const admin = await ensureAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const targetUserId = Number(req.params['userId']);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      res.status(400).json({ error: 'Корбари нодуруст.' });
      return;
    }
    const planParam = String(req.body?.plan ?? 'monthly') === 'yearly' ? 'yearly' : 'monthly';
    const planDef = PREMIUM_PLANS[planParam];
    const now = new Date();
    const expiresAt = new Date(now.getTime() + planDef.durationDays * 24 * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      await tx
        .insert(subscriptions)
        .values({
          userId: targetUserId,
          plan: planDef.id,
          priceCents: planDef.priceCents,
          currency: 'USD',
          status: 'active',
          isFreeFounder: false,
          startedAt: now,
          expiresAt,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: {
            plan: planDef.id,
            priceCents: planDef.priceCents,
            status: 'active',
            startedAt: now,
            expiresAt,
            updatedAt: now,
          },
        });
      await tx
        .update(users)
        .set({ isVerified: true, updatedAt: now })
        .where(eq(users.id, targetUserId));
      await tx.insert(auditLogs).values({
        actorId: admin.id,
        action: `approve_premium_${planDef.id}`,
        entityType: 'user',
        entityId: String(targetUserId),
      });
    });

    const [notif] = await db
      .insert(notifications)
      .values({
        recipientId: targetUserId,
        actorId: null,
        type: 'milestone',
        postId: null,
        text: `Табрик! Тарифи Premium (${planDef.priceUsd}$) тасдиқ шуд ва галочкаи шумо фаъол гардид! ✓`,
      })
      .returning();
    if (notif) {
      emitToUser(targetUserId, 'notification', {
        ...notif,
        createdAt: notif.createdAt.toISOString(),
        actor: null,
      });
    }

    res.json({ ok: true, plan: planDef.id, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error('POST /api/admin/premium/:userId/approve failed:', error);
    res.status(500).json({ error: 'Тасдиқи Premium номуваффақ шуд.' });
  }
});

adminRouter.post('/premium/:userId/revoke', requireAuth, async (req: AuthRequest, res) => {
  try {
    const admin = await ensureAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const targetUserId = Number(req.params['userId']);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      res.status(400).json({ error: 'Корбари нодуруст.' });
      return;
    }
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(subscriptions)
        .set({ status: 'cancelled', updatedAt: now })
        .where(eq(subscriptions.userId, targetUserId));
      await tx
        .update(users)
        .set({ isVerified: false, updatedAt: now })
        .where(eq(users.id, targetUserId));
      await tx.insert(auditLogs).values({
        actorId: admin.id,
        action: 'revoke_premium',
        entityType: 'user',
        entityId: String(targetUserId),
      });
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/admin/premium/:userId/revoke failed:', error);
    res.status(500).json({ error: 'Бекор кардани Premium номуваффақ шуд.' });
  }
});

