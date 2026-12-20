import { Router } from 'express';
import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  aiConversations,
  aiMessages,
  aiSettings,
  follows,
  posts,
  stories,
  storyViews,
} from '../../db/schema.ts';
import { getOrCreateUser } from '../../db/users.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { detectAnalyticsIntent } from '../../utils/features.ts';
import {
  AVAILABLE_AI_MODELS,
  getGeminiClient,
  isGeminiConfigured,
  normalizeAiModel,
} from '../../lib/gemini.ts';

async function buildUserAnalyticsContext(userId: number): Promise<string> {
  const userPosts = await db
    .select({
      id: posts.id,
      kind: posts.kind,
      caption: posts.caption,
      viewsCount: posts.viewsCount,
      likesCount: posts.likesCount,
      commentsCount: posts.commentsCount,
      sharesCount: posts.sharesCount,
      savesCount: posts.savesCount,
      repostsCount: posts.repostsCount,
      createdAt: posts.createdAt,
    })
    .from(posts)
    .where(eq(posts.authorId, userId))
    .orderBy(desc(posts.viewsCount))
    .limit(50);

  const followersRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(follows)
    .where(eq(follows.followingId, userId));
  const followingRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(follows)
    .where(eq(follows.followerId, userId));

  const myStories = await db
    .select({ id: stories.id })
    .from(stories)
    .where(eq(stories.authorId, userId));
  const storyIds = myStories.map((s) => s.id);
  let totalStoryViews = 0;
  if (storyIds.length > 0) {
    const svRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(storyViews)
      .where(inArray(storyViews.storyId, storyIds));
    totalStoryViews = svRes[0]?.count ?? 0;
  }

  const totalViews = userPosts.reduce((s, p) => s + p.viewsCount, 0);
  const totalLikes = userPosts.reduce((s, p) => s + p.likesCount, 0);
  const totalComments = userPosts.reduce((s, p) => s + p.commentsCount, 0);
  const totalShares = userPosts.reduce((s, p) => s + p.sharesCount, 0);
  const totalSaves = userPosts.reduce((s, p) => s + p.savesCount, 0);
  const followersCount = followersRes[0]?.count ?? 0;
  const followingCount = followingRes[0]?.count ?? 0;
  const engagementRate =
    totalViews > 0
      ? (((totalLikes + totalComments + totalShares + totalSaves) / totalViews) * 100).toFixed(1)
      : '0';

  const topPostsSummary = userPosts
    .slice(0, 5)
    .map(
      (p, idx) =>
        `${idx + 1}) [${p.kind}] "${(p.caption || 'Бе тавсиф').slice(0, 45)}" — ${p.viewsCount} тамошо, ${p.likesCount} лайк, ${p.commentsCount} шарҳ, ${p.savesCount} захира`,
    )
    .join('; ');

  return [
    `Аналитикаи ВОҚЕИИ аккаунти ин истифодабаранда аз пойгоҳи додаи YouTime:`,
    `- Шумораи постҳо/клипҳо: ${userPosts.length}`,
    `- Ҳамагӣ тамошоҳо (просмотрҳо): ${totalViews}`,
    `- Ҳамагӣ лайкҳо: ${totalLikes}`,
    `- Ҳамагӣ шарҳҳо: ${totalComments}`,
    `- Ҳамагӣ захираҳо (saves): ${totalSaves}`,
    `- Ҳамагӣ мубодилаҳо (shares): ${totalShares}`,
    `- Обуначиён (followers): ${followersCount}`,
    `- Обунаҳо (following): ${followingCount}`,
    `- Тамошои Story-ҳо: ${totalStoryViews}`,
    `- Дараҷаи фаъолият (Engagement Rate): ${engagementRate}%`,
    topPostsSummary ? `- Беҳтарин постҳо: ${topPostsSummary}` : '- Ҳанӯз ягон пост нашр нашудааст.',
    `Қоида: Агар истифодабаранда дар бораи аналитика, омор, тамошо, лайк ё обуначиён пурсад, маҳз ҳамин рақамҳои воқеиро пешниҳод кун ва маслиҳати амалӣ деҳ. Ҳеҷ гоҳ рақамҳои тахминӣ ё сохта нагӯ.`,
  ].join('\n');
}

export const aiRouter = Router();

aiRouter.get('/status', (_req, res) => {
  res.json({
    connected: isGeminiConfigured(),
    models: AVAILABLE_AI_MODELS,
    message: isGeminiConfigured()
      ? 'Пайваст'
      : 'Модели AI пайваст нест',
  });
});

aiRouter.get('/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const rows = await db.select().from(aiSettings).where(eq(aiSettings.userId, user.id)).limit(1);
    if (!rows[0]) {
      const inserted = await db.insert(aiSettings).values({ userId: user.id }).returning();
      res.json({ settings: inserted[0] });
      return;
    }
    res.json({ settings: rows[0] });
  } catch (error) {
    console.error('GET /api/ai/settings failed:', error);
    res.status(500).json({ error: 'Танзимоти AI бор карда нашуд.' });
  }
});

aiRouter.put('/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const body = req.body ?? {};
    const model = normalizeAiModel(body.model);
    const language = ['tg', 'ru', 'en'].includes(body.language) ? body.language : 'tg';
    const style = ['concise', 'balanced', 'creative', 'technical'].includes(body.style)
      ? body.style
      : 'balanced';
    const thinkingLevel = ['minimal', 'low', 'medium', 'high'].includes(body.thinkingLevel)
      ? body.thinkingLevel
      : 'low';
    const systemInstructions = String(body.systemInstructions ?? '').slice(0, 1500);
    const memoryEnabled = Boolean(body.memoryEnabled);

    const updated = await db
      .insert(aiSettings)
      .values({
        userId: user.id,
        model,
        language,
        style,
        thinkingLevel,
        systemInstructions,
        memoryEnabled,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: aiSettings.userId,
        set: {
          model,
          language,
          style,
          thinkingLevel,
          systemInstructions,
          memoryEnabled,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ settings: updated[0] });
  } catch (error) {
    console.error('PUT /api/ai/settings failed:', error);
    res.status(500).json({ error: 'Танзимоти AI сабт нашуд.' });
  }
});

aiRouter.get('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const q = String(req.query['q'] ?? '').trim();
    const archived = req.query['archived'] === 'true';

    const whereClause = q
      ? and(
          eq(aiConversations.userId, user.id),
          eq(aiConversations.isArchived, archived),
          ilike(aiConversations.title, `%${q}%`),
        )
      : and(eq(aiConversations.userId, user.id), eq(aiConversations.isArchived, archived));

    const rows = await db
      .select()
      .from(aiConversations)
      .where(whereClause)
      .orderBy(desc(aiConversations.isPinned), desc(aiConversations.updatedAt))
      .limit(100);

    res.json({ conversations: rows });
  } catch (error) {
    console.error('GET /api/ai/conversations failed:', error);
    res.status(500).json({ error: 'Таърихи чатҳои AI бор карда нашуд.' });
  }
});

aiRouter.post('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const title = String(req.body?.title ?? 'Сӯҳбати нав').trim().slice(0, 100) || 'Сӯҳбати нав';
    const model = normalizeAiModel(req.body?.model);
    const created = await db
      .insert(aiConversations)
      .values({ userId: user.id, title, model })
      .returning();
    res.status(201).json({ conversation: created[0] });
  } catch (error) {
    console.error('POST /api/ai/conversations failed:', error);
    res.status(500).json({ error: 'Чати нав сохта нашуд.' });
  }
});

aiRouter.patch('/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const id = Number(req.params['id']);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'ID нодуруст аст.' });
      return;
    }
    const existing = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Чат ёфт нашуд.' });
      return;
    }
    const patch: Partial<typeof aiConversations.$inferInsert> = { updatedAt: new Date() };
    if (typeof req.body?.title === 'string') {
      patch.title = req.body.title.trim().slice(0, 100) || existing[0].title;
    }
    if (typeof req.body?.isPinned === 'boolean') patch.isPinned = req.body.isPinned;
    if (typeof req.body?.isArchived === 'boolean') patch.isArchived = req.body.isArchived;
    if (typeof req.body?.model === 'string') patch.model = normalizeAiModel(req.body.model);

    const updated = await db
      .update(aiConversations)
      .set(patch)
      .where(eq(aiConversations.id, id))
      .returning();
    res.json({ conversation: updated[0] });
  } catch (error) {
    console.error('PATCH /api/ai/conversations/:id failed:', error);
    res.status(500).json({ error: 'Чат навсозӣ нашуд.' });
  }
});

aiRouter.delete('/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const id = Number(req.params['id']);
    await db
      .delete(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/ai/conversations/:id failed:', error);
    res.status(500).json({ error: 'Чат нест карда нашуд.' });
  }
});

aiRouter.delete('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    await db.delete(aiConversations).where(eq(aiConversations.userId, user.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/ai/conversations failed:', error);
    res.status(500).json({ error: 'Таърихи чат пок карда нашуд.' });
  }
});

aiRouter.get('/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const id = Number(req.params['id']);
    const conv = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)))
      .limit(1);
    if (!conv[0]) {
      res.status(404).json({ error: 'Чат ёфт нашуд.' });
      return;
    }
    const msgs = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, id))
      .orderBy(aiMessages.createdAt);
    res.json({ conversation: conv[0], messages: msgs });
  } catch (error) {
    console.error('GET /api/ai/conversations/:id/messages failed:', error);
    res.status(500).json({ error: 'Паёмҳои чат бор карда нашуданд.' });
  }
});

aiRouter.post('/conversations/:id/stream', requireAuth, async (req: AuthRequest, res) => {
  const prompt = String(req.body?.prompt ?? '').trim();
  if (!prompt || prompt.length > 8000) {
    res.status(400).json({ error: 'Паём бояд аз 1 то 8000 аломат бошад.' });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'Модели AI пайваст нест' });
    return;
  }

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const id = Number(req.params['id']);
    const convRows = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)))
      .limit(1);
    const conv = convRows[0];
    if (!conv) {
      res.status(404).json({ error: 'Чат ёфт нашуд.' });
      return;
    }

    const settingsRows = await db
      .select()
      .from(aiSettings)
      .where(eq(aiSettings.userId, user.id))
      .limit(1);
    const settings = settingsRows[0];
    const model = normalizeAiModel(req.body?.model ?? conv.model ?? settings?.model);
    const langPref = settings?.language ?? user.language ?? 'tg';
    const stylePref = settings?.style ?? 'balanced';
    const memoryEnabled = settings?.memoryEnabled ?? true;
    const rawThinking = settings?.thinkingLevel ?? 'low';
    const thinkingLevel: 'minimal' | 'low' | 'medium' | 'high' =
      rawThinking === 'minimal' || rawThinking === 'low' || rawThinking === 'medium' || rawThinking === 'high'
        ? rawThinking
        : 'low';

    const styleMap: Record<string, string> = {
      concise: 'Кӯтоҳ ва мухтасар посух деҳ.',
      balanced: 'Дақиқ, фаҳмо ва бо тавозуни хуб посух деҳ.',
      creative: 'Бо услуби эҷодӣ, зебо ва илҳомбахш посух деҳ.',
      technical: 'Бо тафсилоти дақиқи техникӣ ва сохтори равшан посух деҳ.',
    };
    const langMap: Record<string, string> = {
      tg: 'Агар истифодабаранда ба тоҷикӣ нависад, ба тоҷикии фаҳмо ва адабӣ ҷавоб деҳ. Ҳамеша забони паёми истифодабарандаро пайравӣ кун (тоҷикӣ, русӣ ё англисӣ).',
      ru: 'Отвечай на русском языке, если пользователь пишет по-русски. Всегда соответствуй языку сообщения пользователя.',
      en: 'Respond in English when the user writes in English. Always match the language of the user message.',
    };
    const analyticsRequested = detectAnalyticsIntent(prompt);
    let analyticsBlock = '';
    try {
      analyticsBlock = await buildUserAnalyticsContext(user.id);
    } catch (statsErr) {
      console.warn('Could not load AI analytics context:', statsErr);
    }

    const systemInstruction = [
      'Ту YouTime AI ҳастӣ — ёвари зеҳни сунъии дохили шабакаи иҷтимоии видеоии YouTime.',
      `Номи истифодабаранда: ${user.fullName} (@${user.username}).`,
      langMap[langPref] ?? langMap['tg'],
      styleMap[stylePref] ?? styleMap['balanced'],
      settings?.systemInstructions ? `Дастури иловагии истифодабаранда: ${settings.systemInstructions}` : '',
      analyticsBlock,
      analyticsRequested
        ? 'Истифодабаранда ҳоло таҳлил/аналитика пурсидааст — посухи сохторӣ бо рақамҳои дақиқ, нуқтаҳои қавӣ ва 3 тавсияи амалӣ барои афзоиши тамошо деҳ.'
        : '',
      'Ҳеҷ гоҳ маълумоти истифодабарандагони дигарро истифода набар. Аз Markdown-и тоза истифода бар.',
    ]
      .filter(Boolean)
      .join('\n\n');

    await db.insert(aiMessages).values({
      conversationId: id,
      role: 'user',
      content: prompt,
      model,
    });

    const isDefaultTitle = conv.title === 'Сӯҳбати нав' || conv.title === 'Чати нав';
    const nextTitle = isDefaultTitle ? prompt.slice(0, 56) : conv.title;

    // Build history context for stateless store: false call when memory is enabled
    let inputPayload: string | Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> = prompt;
    if (memoryEnabled) {
      const priorMsgs = await db
        .select()
        .from(aiMessages)
        .where(eq(aiMessages.conversationId, id))
        .orderBy(aiMessages.createdAt)
        .limit(24);
      if (priorMsgs.length > 1) {
        inputPayload = priorMsgs.map((m) => ({
          type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
          content: [{ type: 'text' as const, text: m.content }],
        }));
      }
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const ai = getGeminiClient();
    const stream = await ai.interactions.create({
      model,
      input: inputPayload,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: thinkingLevel },
      stream: true,
      store: false,
    });

    let fullText = '';
    for await (const event of stream) {
      if (closed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        sendEvent('delta', { text: event.delta.text });
      }
    }

    if (fullText.trim().length > 0) {
      const saved = await db
        .insert(aiMessages)
        .values({
          conversationId: id,
          role: 'model',
          content: fullText,
          model,
        })
        .returning();
      await db
        .update(aiConversations)
        .set({
          title: nextTitle,
          model,
          updatedAt: new Date(),
        })
        .where(eq(aiConversations.id, id));
      sendEvent('done', { message: saved[0], title: nextTitle });
    } else if (!closed) {
      sendEvent('error', { error: 'AI ҷавоби холӣ баргардонд. Дубора кӯшиш кунед.' });
    }
    res.end();
  } catch (error) {
    console.error('AI stream failed:', error);
    const errMsg =
      error instanceof Error && error.message.includes('API_KEY')
        ? 'Модели AI пайваст нест'
        : 'Пайвастшавӣ бо AI муваққатан дастнорас аст. Дубора кӯшиш кунед.';
    if (!res.headersSent) {
      res.status(502).json({ error: errMsg });
    } else if (!closed) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: errMsg })}\n\n`);
      res.end();
    }
  }
});
