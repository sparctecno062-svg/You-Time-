import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  notifications,
  platformClaimSlots,
  subscriptions,
  users,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { emitToUser } from '../sse.ts';

export const premiumRouter = Router();

export const FREE_SLOT_KEY = 'first_free_verified';
export const PREMIUM_PLANS = {
  monthly: {
    id: 'monthly' as const,
    priceCents: 500,
    priceUsd: 5,
    durationDays: 30,
  },
  yearly: {
    id: 'yearly' as const,
    priceCents: 4500,
    priceUsd: 45,
    durationDays: 365,
  },
};

async function getFreeSlotState() {
  const rows = await db
    .select({
      slotKey: platformClaimSlots.slotKey,
      claimedByUserId: platformClaimSlots.claimedByUserId,
      claimedAt: platformClaimSlots.claimedAt,
      username: users.username,
      fullName: users.fullName,
    })
    .from(platformClaimSlots)
    .innerJoin(users, eq(platformClaimSlots.claimedByUserId, users.id))
    .where(eq(platformClaimSlots.slotKey, FREE_SLOT_KEY))
    .limit(1);

  if (!rows[0]) {
    return {
      total: 1,
      remaining: 1,
      claimed: false,
      claimedByUserId: null as number | null,
      claimedByUsername: null as string | null,
      claimedAt: null as string | null,
    };
  }

  return {
    total: 1,
    remaining: 0,
    claimed: true,
    claimedByUserId: rows[0].claimedByUserId,
    claimedByUsername: rows[0].username,
    claimedAt: rows[0].claimedAt.toISOString(),
  };
}

function formatSubscription(row: typeof subscriptions.$inferSelect | undefined) {
  if (!row) return null;
  return {
    id: row.id,
    plan: row.plan as 'free_founder' | 'monthly' | 'yearly',
    priceUsd: row.priceCents / 100,
    currency: row.currency,
    status: row.status as 'active' | 'pending_payment' | 'cancelled' | 'expired',
    isFreeFounder: row.isFreeFounder,
    contactNote: row.contactNote,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

// GET /api/premium/status — Live platform free-slot counter & caller subscription state
premiumRouter.get('/status', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const freeSlot = await getFreeSlotState();
    let me: Awaited<ReturnType<typeof getOrCreateUser>> | null = null;
    if (req.user) {
      me = await getOrCreateUser({
        uid: req.user.uid,
        email: req.user.email ?? '',
        name: req.user.name,
        picture: req.user.picture,
      });
    }

    let mySub: ReturnType<typeof formatSubscription> = null;
    if (me) {
      const subRows = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.userId, me.id))
        .limit(1);
      mySub = formatSubscription(subRows[0]);
    }

    res.json({
      freeSlot,
      plans: {
        free_founder: {
          priceUsd: 0,
          remainingSlots: freeSlot.remaining,
        },
        monthly: {
          priceUsd: PREMIUM_PLANS.monthly.priceUsd,
          durationDays: PREMIUM_PLANS.monthly.durationDays,
        },
        yearly: {
          priceUsd: PREMIUM_PLANS.yearly.priceUsd,
          durationDays: PREMIUM_PLANS.yearly.durationDays,
          savingsUsd: 15,
        },
      },
      mySubscription: mySub,
      myIsVerified: Boolean(me?.isVerified),
      onlinePaymentConfigured: Boolean(process.env['STRIPE_SECRET_KEY']?.trim()),
    });
  } catch (error) {
    console.error('GET /api/premium/status failed:', error);
    res.status(500).json({ error: 'Маълумоти тарифи Premium бор карда нашуд.' });
  }
});

// POST /api/premium/claim-free — Atomic 1-winner platform-wide free checkmark claim
premiumRouter.post('/claim-free', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });

    if (me.isSuspended) {
      res.status(403).json({ error: 'Аккаунти шумо маҳкам аст.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      // Atomic single-winner lock via PRIMARY KEY conflict guard
      const claimed = await tx
        .insert(platformClaimSlots)
        .values({
          slotKey: FREE_SLOT_KEY,
          claimedByUserId: me.id,
        })
        .onConflictDoNothing({ target: platformClaimSlots.slotKey })
        .returning();

      if (!claimed[0]) {
        return { won: false as const };
      }

      const now = new Date();
      const [sub] = await tx
        .insert(subscriptions)
        .values({
          userId: me.id,
          plan: 'free_founder',
          priceCents: 0,
          currency: 'USD',
          status: 'active',
          isFreeFounder: true,
          contactNote: '',
          startedAt: now,
          expiresAt: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: {
            plan: 'free_founder',
            priceCents: 0,
            currency: 'USD',
            status: 'active',
            isFreeFounder: true,
            startedAt: now,
            expiresAt: null,
            updatedAt: now,
          },
        })
        .returning();

      await tx
        .update(users)
        .set({ isVerified: true, updatedAt: now })
        .where(eq(users.id, me.id));

      await tx.insert(auditLogs).values({
        actorId: me.id,
        action: 'claim_first_free_verified',
        entityType: 'user',
        entityId: String(me.id),
      });

      const [notif] = await tx
        .insert(notifications)
        .values({
          recipientId: me.id,
          actorId: null,
          type: 'milestone',
          postId: null,
          text: 'Табрик! Шумо галочкаи ягонаи ройгони YouTime-ро гирифтед! ✓',
        })
        .returning();

      return { won: true as const, sub, notif };
    });

    if (!result.won) {
      const freeSlot = await getFreeSlotState();
      res.status(409).json({
        error:
          'Галочкаи ягонаи ройгон аллакай аз ҷониби аккаунти дигар гирифта шудааст. Барои гирифтани галочка тарифи моҳона (5$) ё солона (45$)-ро интихоб кунед.',
        freeSlot,
      });
      return;
    }

    if (result.notif) {
      emitToUser(me.id, 'notification', {
        ...result.notif,
        createdAt: result.notif.createdAt.toISOString(),
        actor: null,
      });
    }

    const freeSlot = await getFreeSlotState();
    res.json({
      ok: true,
      isVerified: true,
      subscription: formatSubscription(result.sub),
      freeSlot,
    });
  } catch (error) {
    console.error('POST /api/premium/claim-free failed:', error);
    res.status(500).json({ error: 'Гирифтани галочкаи ройгон номуваффақ шуд.' });
  }
});

// POST /api/premium/request-plan — Submit a real paid plan request ($5/month or $45/year).
// Strictly NEVER grants isVerified=true without verified payment or admin approval.
premiumRouter.post('/request-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });

    if (me.isSuspended) {
      res.status(403).json({ error: 'Аккаунти шумо маҳкам аст.' });
      return;
    }

    const requestedPlan = String(req.body?.plan ?? '');
    if (requestedPlan !== 'monthly' && requestedPlan !== 'yearly') {
      res.status(400).json({ error: 'Тарифи нодуруст интихоб шудааст.' });
      return;
    }

    if (me.isVerified) {
      res.status(409).json({ error: 'Аккаунти шумо аллакай галочкаи тасдиқ дорад.' });
      return;
    }

    const planDef = PREMIUM_PLANS[requestedPlan];
    const contactNote = String(req.body?.contactNote ?? '').trim().slice(0, 160);
    const now = new Date();

    const [sub] = await db
      .insert(subscriptions)
      .values({
        userId: me.id,
        plan: planDef.id,
        priceCents: planDef.priceCents,
        currency: 'USD',
        status: 'pending_payment',
        isFreeFounder: false,
        contactNote,
        startedAt: null,
        expiresAt: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan: planDef.id,
          priceCents: planDef.priceCents,
          currency: 'USD',
          status: 'pending_payment',
          isFreeFounder: false,
          contactNote,
          startedAt: null,
          expiresAt: null,
          updatedAt: now,
        },
      })
      .returning();

    // Notify platform admin(s) about the real payment request
    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isAdmin, true));

    const planLabel = planDef.id === 'yearly' ? '45$/сол' : '5$/моҳ';
    for (const adm of admins) {
      if (adm.id === me.id) continue;
      const [notif] = await db
        .insert(notifications)
        .values({
          recipientId: adm.id,
          actorId: me.id,
          type: 'milestone',
          postId: null,
          text: `@${me.username} барои галочкаи Premium дархост фиристод (${planLabel}).`,
        })
        .returning();
      if (notif) {
        emitToUser(adm.id, 'notification', {
          ...notif,
          createdAt: notif.createdAt.toISOString(),
          actor: {
            id: me.id,
            username: me.username,
            fullName: me.fullName,
            avatarUrl: me.avatarUrl,
            isVerified: me.isVerified,
          },
        });
      }
    }

    res.status(201).json({
      ok: true,
      paymentRequired: true,
      subscription: formatSubscription(sub),
      message: `Дархост барои тарифи ${planLabel} сабт шуд. Пас аз тасдиқи пардохт галочка фаъол мешавад.`,
    });
  } catch (error) {
    console.error('POST /api/premium/request-plan failed:', error);
    res.status(500).json({ error: 'Сабти дархост номуваффақ шуд.' });
  }
});
