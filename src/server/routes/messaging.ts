import { Router } from 'express';
import { and, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  blockedUsers,
  chatNotes,
  conversationMembers,
  conversations,
  follows,
  messages,
  notifications,
  users,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { validateSafeUrl } from '../../utils/validation.ts';
import { emitToUser } from '../sse.ts';

export const messagingRouter = Router();

async function getParticipantIds(conv: typeof conversations.$inferSelect): Promise<number[]> {
  if (!conv.isGroup) {
    return Array.from(new Set([conv.userAId, conv.userBId]));
  }
  const rows = await db
    .select({ userId: conversationMembers.userId })
    .from(conversationMembers)
    .where(eq(conversationMembers.conversationId, conv.id));
  return Array.from(new Set([conv.userAId, ...rows.map((r) => r.userId)]));
}

async function isParticipant(conv: typeof conversations.$inferSelect, userId: number): Promise<boolean> {
  if (conv.userAId === userId || conv.userBId === userId) return true;
  if (!conv.isGroup) return false;
  const member = await db
    .select({ id: conversationMembers.id })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, conv.id), eq(conversationMembers.userId, userId)))
    .limit(1);
  return Boolean(member[0]);
}

messagingRouter.get('/users/list', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isVerified: users.isVerified,
        lastSeenAt: users.lastSeenAt,
        showActivityStatus: users.showActivityStatus,
      })
      .from(users)
      .where(ne(users.id, me.id))
      .orderBy(desc(users.lastSeenAt))
      .limit(50);

    res.json({
      users: rows.map((u) => ({
        ...u,
        lastSeenAt: u.lastSeenAt.toISOString(),
        isOnline: u.showActivityStatus && Date.now() - u.lastSeenAt.getTime() < 15 * 60 * 1000,
      })),
    });
  } catch (error) {
    console.error('GET /api/messages/users/list failed:', error);
    res.status(500).json({ error: 'Рӯйхати корбарон бор карда нашуд.' });
  }
});

messagingRouter.get('/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const rows = await db
      .select({
        userId: chatNotes.userId,
        note: chatNotes.note,
        updatedAt: chatNotes.updatedAt,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        lastSeenAt: users.lastSeenAt,
        showActivityStatus: users.showActivityStatus,
      })
      .from(chatNotes)
      .innerJoin(users, eq(chatNotes.userId, users.id))
      .orderBy(desc(chatNotes.updatedAt))
      .limit(30);

    const active = rows
      .filter((r) => r.note.trim().length > 0 && Date.now() - r.updatedAt.getTime() < 24 * 60 * 60 * 1000)
      .map((r) => ({
        userId: r.userId,
        username: r.username,
        fullName: r.fullName,
        avatarUrl: r.avatarUrl,
        note: r.note,
        updatedAt: r.updatedAt.toISOString(),
        isOnline: r.showActivityStatus && Date.now() - r.lastSeenAt.getTime() < 15 * 60 * 1000,
      }));

    res.json({ notes: active, myNote: active.find((n) => n.userId === me.id)?.note ?? '' });
  } catch (error) {
    console.error('GET /api/messages/notes failed:', error);
    res.status(500).json({ error: 'Ёддоштҳо бор карда нашуданд.' });
  }
});

messagingRouter.post('/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const note = String(req.body?.note ?? '').trim().slice(0, 80);
    if (!note) {
      await db.delete(chatNotes).where(eq(chatNotes.userId, me.id));
      res.json({ note: '' });
      return;
    }
    await db
      .insert(chatNotes)
      .values({ userId: me.id, note, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: chatNotes.userId,
        set: { note, updatedAt: new Date() },
      });
    res.json({ note });
  } catch (error) {
    console.error('POST /api/messages/notes failed:', error);
    res.status(500).json({ error: 'Ёддошт сабт нашуд.' });
  }
});

messagingRouter.get('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });

    const memberConvRows = await db
      .select({ conversationId: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(eq(conversationMembers.userId, me.id));
    const memberConvIds = memberConvRows.map((m) => m.conversationId);

    const rows =
      memberConvIds.length > 0
        ? await db
            .select()
            .from(conversations)
            .where(
              or(
                eq(conversations.userAId, me.id),
                eq(conversations.userBId, me.id),
                inArray(conversations.id, memberConvIds),
              ),
            )
            .orderBy(desc(conversations.isPinned), desc(conversations.lastMessageAt))
        : await db
            .select()
            .from(conversations)
            .where(or(eq(conversations.userAId, me.id), eq(conversations.userBId, me.id)))
            .orderBy(desc(conversations.isPinned), desc(conversations.lastMessageAt));

    const recentUsers = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        lastSeenAt: users.lastSeenAt,
        showActivityStatus: users.showActivityStatus,
      })
      .from(users)
      .where(ne(users.id, me.id))
      .orderBy(desc(users.lastSeenAt))
      .limit(12);

    const activeNotesRows = await db
      .select({
        userId: chatNotes.userId,
        note: chatNotes.note,
        updatedAt: chatNotes.updatedAt,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(chatNotes)
      .innerJoin(users, eq(chatNotes.userId, users.id))
      .orderBy(desc(chatNotes.updatedAt))
      .limit(20);

    const notes = activeNotesRows
      .filter((r) => r.note.trim().length > 0 && Date.now() - r.updatedAt.getTime() < 24 * 60 * 60 * 1000)
      .map((r) => ({
        userId: r.userId,
        username: r.username,
        fullName: r.fullName,
        avatarUrl: r.avatarUrl,
        note: r.note,
        updatedAt: r.updatedAt.toISOString(),
      }));

    if (rows.length === 0) {
      res.json({
        conversations: [],
        activePeers: recentUsers.map((u) => ({
          ...u,
          lastSeenAt: u.lastSeenAt.toISOString(),
          isOnline: u.showActivityStatus && Date.now() - u.lastSeenAt.getTime() < 15 * 60 * 1000,
        })),
        notes,
        unreadTotal: 0,
        requestsCount: 0,
      });
      return;
    }

    const convIds = rows.map((c) => c.id);
    const allGroupMembers = await db
      .select({
        conversationId: conversationMembers.conversationId,
        role: conversationMembers.role,
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(conversationMembers)
      .innerJoin(users, eq(conversationMembers.userId, users.id))
      .where(inArray(conversationMembers.conversationId, convIds));

    const membersByConv = new Map<number, typeof allGroupMembers>();
    for (const m of allGroupMembers) {
      const list = membersByConv.get(m.conversationId) ?? [];
      list.push(m);
      membersByConv.set(m.conversationId, list);
    }

    const peerIds = Array.from(
      new Set(
        rows.flatMap((c) => [c.userAId, c.userBId]).filter((id) => id !== me.id),
      ),
    );
    const peers =
      peerIds.length > 0
        ? await db
            .select({
              id: users.id,
              username: users.username,
              fullName: users.fullName,
              avatarUrl: users.avatarUrl,
              lastSeenAt: users.lastSeenAt,
              showActivityStatus: users.showActivityStatus,
            })
            .from(users)
            .where(inArray(users.id, peerIds))
        : [];
    const peerMap = new Map(peers.map((p) => [p.id, p]));

    const result = [];
    let unreadTotal = 0;
    let requestsCount = 0;

    for (const c of rows) {
      const last = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, c.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const unread = await db
        .select({ id: messages.id })
        .from(messages)
        .where(and(eq(messages.conversationId, c.id), ne(messages.senderId, me.id), isNull(messages.seenAt)));

      const isPendingForMe =
        c.requestStatus === 'pending' && c.createdById !== null && c.createdById !== me.id;
      if (isPendingForMe) {
        requestsCount += 1;
      } else {
        unreadTotal += unread.length;
      }

      const membersList = (membersByConv.get(c.id) ?? []).map((m) => ({
        id: m.id,
        username: m.username,
        fullName: m.fullName,
        avatarUrl: m.avatarUrl,
        role: m.role,
      }));

      let peerObj = peerMap.get(c.userAId === me.id ? c.userBId : c.userAId);
      if (c.isGroup) {
        peerObj = {
          id: 0,
          username: 'group',
          fullName: c.title || 'Гурӯҳ',
          avatarUrl: membersList[0]?.avatarUrl ?? '',
          lastSeenAt: c.lastMessageAt,
          showActivityStatus: true,
        };
      }
      if (!peerObj) continue;

      let senderName: string | undefined;
      if (last[0]) {
        const sender =
          last[0].senderId === me.id
            ? me.fullName
            : peerMap.get(last[0].senderId)?.fullName ??
              membersList.find((m) => m.id === last[0].senderId)?.fullName;
        senderName = sender;
      }

      result.push({
        id: c.id,
        isGroup: c.isGroup,
        title: c.title,
        isPinned: c.isPinned,
        requestStatus: (c.requestStatus === 'pending' ? 'pending' : 'accepted') as 'pending' | 'accepted',
        createdById: c.createdById,
        lastMessageAt: c.lastMessageAt.toISOString(),
        peer: {
          ...peerObj,
          lastSeenAt: peerObj.lastSeenAt.toISOString(),
        },
        members: membersList,
        lastMessage: last[0]
          ? {
              id: last[0].id,
              body: last[0].body,
              attachmentType: last[0].attachmentType,
              senderId: last[0].senderId,
              senderName,
              createdAt: last[0].createdAt.toISOString(),
              seenAt: last[0].seenAt ? last[0].seenAt.toISOString() : null,
            }
          : null,
        unreadCount: unread.length,
      });
    }

    res.json({
      conversations: result,
      activePeers: recentUsers.map((u) => ({
        ...u,
        lastSeenAt: u.lastSeenAt.toISOString(),
        isOnline: u.showActivityStatus && Date.now() - u.lastSeenAt.getTime() < 15 * 60 * 1000,
      })),
      notes,
      unreadTotal,
      requestsCount,
    });
  } catch (error) {
    console.error('GET /api/messages/conversations failed:', error);
    res.status(500).json({ error: 'Рӯйхати чатҳо бор карда нашуд.' });
  }
});

messagingRouter.post('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const targetUserId = Number(req.body?.targetUserId);
    if (!Number.isInteger(targetUserId) || targetUserId === me.id) {
      res.status(400).json({ error: 'Корбари дурустро интихоб кунед.' });
      return;
    }
    const blocked = await db
      .select()
      .from(blockedUsers)
      .where(
        or(
          and(eq(blockedUsers.blockerId, me.id), eq(blockedUsers.blockedId, targetUserId)),
          and(eq(blockedUsers.blockerId, targetUserId), eq(blockedUsers.blockedId, me.id)),
        ),
      )
      .limit(1);
    if (blocked[0]) {
      res.status(403).json({ error: 'Муошират бо ин корбар маҳкам шудааст.' });
      return;
    }
    const existing = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.isGroup, false),
          or(
            and(eq(conversations.userAId, me.id), eq(conversations.userBId, targetUserId)),
            and(eq(conversations.userAId, targetUserId), eq(conversations.userBId, me.id)),
          ),
        ),
      )
      .limit(1);
    if (existing[0]) {
      res.json({ conversation: existing[0] });
      return;
    }

    // If recipient does NOT follow the sender, put this new DM in recipient's Message Requests until accepted
    const targetFollowsMe = await db
      .select({ id: follows.id })
      .from(follows)
      .where(and(eq(follows.followerId, targetUserId), eq(follows.followingId, me.id)))
      .limit(1);
    const requestStatus = targetFollowsMe[0] ? 'accepted' : 'pending';

    const created = await db
      .insert(conversations)
      .values({
        userAId: me.id,
        userBId: targetUserId,
        isGroup: false,
        requestStatus,
        createdById: me.id,
      })
      .returning();
    res.status(201).json({ conversation: created[0] });
  } catch (error) {
    console.error('POST /api/messages/conversations failed:', error);
    res.status(500).json({ error: 'Чат кушода нашуд.' });
  }
});

messagingRouter.post('/groups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const title = String(req.body?.title ?? '').trim().slice(0, 80);
    const rawMemberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const memberIds: number[] = Array.from(
      new Set(
        rawMemberIds
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && id > 0 && id !== me.id),
      ),
    );
    if (!title) {
      res.status(400).json({ error: 'Номи гурӯҳро ворид кунед.' });
      return;
    }
    if (memberIds.length === 0) {
      res.status(400).json({ error: 'Ҳадди ақал як корбарро ба гурӯҳ илова кунед.' });
      return;
    }

    const created = await db
      .insert(conversations)
      .values({
        userAId: me.id,
        userBId: memberIds[0],
        isGroup: true,
        title,
        requestStatus: 'accepted',
        createdById: me.id,
        lastMessageAt: new Date(),
      })
      .returning();

    const convId = created[0].id;
    await db
      .insert(conversationMembers)
      .values([
        { conversationId: convId, userId: me.id, role: 'admin' },
        ...memberIds.map((uid) => ({ conversationId: convId, userId: uid, role: 'member' })),
      ])
      .onConflictDoNothing();

    for (const uid of memberIds) {
      const notifText = `${me.fullName} шуморо ба гурӯҳи «${title}» илова кард`;
      await db.insert(notifications).values({
        recipientId: uid,
        actorId: me.id,
        type: 'message',
        text: notifText,
      });
      emitToUser(uid, 'notification', { type: 'message', text: notifText });
      emitToUser(uid, 'chat_message', { conversationId: convId, senderId: me.id, createdAt: new Date().toISOString() });
    }

    res.status(201).json({ conversation: created[0] });
  } catch (error) {
    console.error('POST /api/messages/groups failed:', error);
    res.status(500).json({ error: 'Гурӯҳ сохта нашуд.' });
  }
});

messagingRouter.post('/conversations/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    await db
      .update(conversations)
      .set({ requestStatus: 'accepted' })
      .where(eq(conversations.id, convId));
    const peerId = conv[0].userAId === me.id ? conv[0].userBId : conv[0].userAId;
    emitToUser(peerId, 'notification', { type: 'message', text: `${me.fullName} дархости чатро қабул кард` });
    res.json({ ok: true, requestStatus: 'accepted' });
  } catch (error) {
    console.error('POST /api/messages/conversations/:id/accept failed:', error);
    res.status(500).json({ error: 'Дархост қабул нашуд.' });
  }
});

messagingRouter.post('/conversations/:id/decline', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    await db.delete(conversations).where(eq(conversations.id, convId));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/messages/conversations/:id/decline failed:', error);
    res.status(500).json({ error: 'Дархост рад нашуд.' });
  }
});

messagingRouter.post('/conversations/:id/pin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const nextPinned = !conv[0].isPinned;
    await db.update(conversations).set({ isPinned: nextPinned }).where(eq(conversations.id, convId));
    res.json({ isPinned: nextPinned });
  } catch (error) {
    console.error('POST /api/messages/conversations/:id/pin failed:', error);
    res.status(500).json({ error: 'Пинкунӣ иҷро нашуд.' });
  }
});

messagingRouter.post('/conversations/:id/typing', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }
    const isTyping = req.body?.isTyping !== false;
    const participants = await getParticipantIds(conv[0]);
    for (const pid of participants) {
      if (pid === me.id) continue;
      emitToUser(pid, 'chat_typing', {
        conversationId: convId,
        userId: me.id,
        fullName: me.fullName,
        isTyping,
      });
    }
    res.json({ ok: true });
  } catch {
    res.status(200).json({ ok: false });
  }
});

messagingRouter.get('/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ ба ин чат манъ аст.' });
      return;
    }
    await db
      .update(messages)
      .set({ seenAt: new Date() })
      .where(and(eq(messages.conversationId, convId), ne(messages.senderId, me.id), isNull(messages.seenAt)));

    const participants = await getParticipantIds(conv[0]);
    for (const pid of participants) {
      if (pid === me.id) continue;
      emitToUser(pid, 'messages_seen', { conversationId: convId });
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(messages.createdAt)
      .limit(250);

    const senderIds = Array.from(new Set(msgs.map((m) => m.senderId)));
    const senderRows =
      senderIds.length > 0
        ? await db
            .select({ id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl })
            .from(users)
            .where(inArray(users.id, senderIds))
        : [];
    const senderMap = new Map(senderRows.map((s) => [s.id, s]));

    res.json({
      messages: msgs.map((m) => ({
        ...m,
        senderName: senderMap.get(m.senderId)?.fullName ?? '',
        senderAvatarUrl: senderMap.get(m.senderId)?.avatarUrl ?? '',
        reactions: m.reactions ?? {},
        deliveredAt: m.deliveredAt.toISOString(),
        seenAt: m.seenAt ? m.seenAt.toISOString() : null,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/messages/conversations/:id failed:', error);
    res.status(500).json({ error: 'Паёмҳо бор карда нашуданд.' });
  }
});

messagingRouter.post('/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const convId = Number(req.params['id']);
    const conv = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ ба ин чат манъ аст.' });
      return;
    }
    const body = String(req.body?.body ?? '').trim().slice(0, 2000);
    const attachmentUrlRaw = String(req.body?.attachmentUrl ?? '').trim();
    const attachmentUrl = attachmentUrlRaw.startsWith('data:image/svg+xml')
      ? attachmentUrlRaw.slice(0, 12000)
      : validateSafeUrl(attachmentUrlRaw);
    const rawType = String(req.body?.attachmentType ?? '');
    const attachmentType = ['image', 'gif', 'video', 'audio', 'file', 'post', ''].includes(rawType)
      ? rawType
      : '';
    const replyToId = req.body?.replyToId ? Number(req.body.replyToId) : null;
    if (!body && !attachmentUrl) {
      res.status(400).json({ error: 'Паём холӣ аст.' });
      return;
    }

    // Explicitly NO AI safety filtering inside private or group chats
    const inserted = await db
      .insert(messages)
      .values({ conversationId: convId, senderId: me.id, body, attachmentUrl, attachmentType, replyToId })
      .returning();
    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, convId));

    const msgPayload = {
      ...inserted[0],
      senderName: me.fullName,
      senderAvatarUrl: me.avatarUrl,
      reactions: inserted[0].reactions ?? {},
      deliveredAt: inserted[0].deliveredAt.toISOString(),
      seenAt: null,
      createdAt: inserted[0].createdAt.toISOString(),
    };

    const labelMap: Record<string, string> = {
      audio: 'Паёми овозӣ фиристод',
      video: 'Видео фиристод',
      gif: 'GIF фиристод',
      image: 'Акс фиристод',
      file: 'Файл фиристод',
    };
    const preview = body ? body.slice(0, 50) : labelMap[attachmentType] ?? 'Файл фиристод';
    const notifText = conv[0].isGroup
      ? `${conv[0].title} • ${me.fullName}: ${preview}`
      : `${me.fullName}: ${preview}`;

    const participants = await getParticipantIds(conv[0]);
    for (const pid of participants) {
      if (pid === me.id) continue;
      emitToUser(pid, 'chat_message', msgPayload);
      await db.insert(notifications).values({
        recipientId: pid,
        actorId: me.id,
        type: 'message',
        text: notifText,
      });
      emitToUser(pid, 'notification', { type: 'message', text: notifText });
    }
    res.status(201).json({ message: msgPayload });
  } catch (error) {
    console.error('POST /api/messages/conversations/:id failed:', error);
    res.status(500).json({ error: 'Паём фиристода нашуд.' });
  }
});

messagingRouter.post('/:id/react', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const msgId = Number(req.params['id']);
    const emoji = String(req.body?.emoji ?? '❤️').trim().slice(0, 8) || '❤️';

    const rows = await db.select().from(messages).where(eq(messages.id, msgId)).limit(1);
    const msg = rows[0];
    if (!msg) {
      res.status(404).json({ error: 'Паём ёфт нашуд.' });
      return;
    }
    const conv = await db.select().from(conversations).where(eq(conversations.id, msg.conversationId)).limit(1);
    if (!conv[0] || !(await isParticipant(conv[0], me.id))) {
      res.status(403).json({ error: 'Дастрасӣ манъ аст.' });
      return;
    }

    const reactions: Record<string, number[]> = { ...(msg.reactions ?? {}) };
    const existing = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
    const idx = existing.indexOf(me.id);
    if (idx >= 0) {
      existing.splice(idx, 1);
    } else {
      existing.push(me.id);
    }
    if (existing.length > 0) reactions[emoji] = existing;
    else delete reactions[emoji];

    await db.update(messages).set({ reactions }).where(eq(messages.id, msgId));

    const participants = await getParticipantIds(conv[0]);
    for (const pid of participants) {
      emitToUser(pid, 'chat_reaction', {
        conversationId: msg.conversationId,
        messageId: msgId,
        reactions,
      });
    }
    res.json({ reactions });
  } catch (error) {
    console.error('POST /api/messages/:id/react failed:', error);
    res.status(500).json({ error: 'Реаксия сабт нашуд.' });
  }
});

messagingRouter.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
    const id = Number(req.params['id']);
    await db.delete(messages).where(and(eq(messages.id, id), eq(messages.senderId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/messages/:id failed:', error);
    res.status(500).json({ error: 'Паём нест карда нашуд.' });
  }
});
