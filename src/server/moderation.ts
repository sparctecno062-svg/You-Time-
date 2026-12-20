import { and, eq, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { comments, notifications, posts, stories, users } from '../db/schema.ts';
import { getGeminiClient, isGeminiConfigured } from '../lib/gemini.ts';
import { emitToUser } from './sse.ts';
import { computeModerationDelaySec } from '../utils/studio.ts';
import { deleteMediaPersistent, readMediaImageBase64 } from './mediaStore.ts';

const BANNED_KEYWORDS = [
  'террор', 'terror', 'террорист', 'игил', 'isis', 'daesh', 'ал-қоида', 'alqaeda',
  'порно', 'porn', 'xxx', 'секс', 'sex', 'nude', 'nsfw', 'эротик', 'erotic',
  'ҳамҷинс', 'таҷовуз', 'қатл', 'суиқасд', 'худкушӣ', 'suicide', 'бомба', 'взрыв',
];

async function cleanupMediaFiles(urls: string[]) {
  await Promise.all(urls.filter(Boolean).map((m) => deleteMediaPersistent(m)));
}

async function sendRedModerationAlert(recipientId: number, text: string) {
  try {
    const [notif] = await db
      .insert(notifications)
      .values({
        recipientId,
        actorId: null,
        type: 'moderation_alert',
        postId: null,
        text,
      })
      .returning();
    if (notif) {
      emitToUser(recipientId, 'notification', {
        ...notif,
        createdAt: notif.createdAt.toISOString(),
        actor: null,
      });
    }
  } catch (err) {
    console.error('sendRedModerationAlert error:', err);
  }
}

function checkBannedKeywords(text: string): string | null {
  const lower = text.toLowerCase();
  return BANNED_KEYWORDS.find((kw) => lower.includes(kw)) ?? null;
}

export interface ModerationVerdict {
  safe: boolean;
  violationCategory: 'none' | 'violence' | 'terrorism' | 'sexual' | 'hate' | 'self_harm';
  reasonTg: string;
}

async function evaluateWithGemini(params: {
  images: Array<{ mimeType: string; data: string }>;
  textSummary: string;
  contextLabel: string;
}): Promise<ModerationVerdict | null> {
  if (!isGeminiConfigured()) return null;
  const ai = getGeminiClient();
  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];

  for (const img of params.images.slice(0, 6)) {
    inputBlocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.data,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: [
      `Inspect this ${params.contextLabel} strictly for ANY policy violation.`,
      'If ANY single image, cover thumbnail, video frame, caption, bio, or hashtag contains violence/gore, terrorism/extremism, weapons propaganda, nudity/explicit sexual content, hate speech, or self-harm, mark safe=false IMMEDIATELY (even if the rest of the post looks benign).',
      params.textSummary,
      'Return JSON with safe (boolean), violationCategory, and a concise reasonTg in Tajik explaining the decision.',
    ].join('\n'),
  });

  const interaction = await Promise.race([
    ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks,
      system_instruction:
        'You are the strict zero-tolerance content safety AI moderator for YouTime. Inspect EVERY attached frame/image independently alongside text/hashtags. Even one violating frame, cover image, avatar, or hashtag MUST return safe=false. Approve genuinely benign everyday life, nature, travel, education, family, food, and music.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            safe: { type: 'boolean' },
            violationCategory: {
              type: 'string',
              enum: ['none', 'violence', 'terrorism', 'sexual', 'hate', 'self_harm'],
            },
            reasonTg: { type: 'string' },
          },
          required: ['safe', 'violationCategory', 'reasonTg'],
        },
      },
    }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('AI moderation timeout (25s)')), 25000),
    ),
  ]);

  const raw = interaction.output_text?.trim();
  if (!raw) return null;
  return JSON.parse(raw) as ModerationVerdict;
}

// ===== 1. STRICT POST MODERATION (Video Frames + Cover + Media + Caption + Hashtags + Linked Story) =====
export async function runPostModeration(postId: number): Promise<void> {
  try {
    const rows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = rows[0];
    if (!post) return;

    const delaySec = computeModerationDelaySec(post.durationSec);
    const readyAt = new Date(Date.now() + delaySec * 1000);
    await db
      .update(posts)
      .set({ moderationStatus: 'pending', moderationReadyAt: readyAt })
      .where(eq(posts.id, post.id));

    const combinedText = `${post.caption} ${post.hashtags.join(' ')} ${post.audioTitle} ${post.location}`;
    const kwHit = checkBannedKeywords(combinedText);

    const frameUrls = Array.from(
      new Set([
        post.coverUrl,
        post.mediaUrl,
        ...(Array.isArray(post.moderationFrames) ? post.moderationFrames : []),
        ...(Array.isArray(post.mediaUrls) ? post.mediaUrls : []),
      ].filter(Boolean)),
    );
    const images = (await Promise.all(frameUrls.map((u) => readMediaImageBase64(u)))).filter(
      (x): x is { mimeType: string; data: string } => Boolean(x),
    );

    let verdict: ModerationVerdict | null = null;
    if (kwHit) {
      verdict = {
        safe: false,
        violationCategory: /порно|porn|xxx|секс|sex|nude|nsfw|эротик/i.test(kwHit) ? 'sexual' : 'terrorism',
        reasonTg: `Дар матн ё хештег калимаи манъшуда («${kwHit}») ошкор шуд.`,
      };
    } else if (isGeminiConfigured()) {
      try {
        verdict = await evaluateWithGemini({
          images,
          textSummary: [
            `Caption: ${post.caption || '(empty)'}`,
            `Hashtags: ${post.hashtags.join(', ') || '(none)'}`,
            `Location: ${post.location || '(none)'}`,
            `Audio: ${post.audioTitle || '(none)'}`,
            `Images/frames inspected: ${images.length}`,
          ].join('\n'),
          contextLabel: 'social video post (including cover image and sampled video frames)',
        });
      } catch (aiErr) {
        console.error('Gemini post moderation error (holding pending — fail-closed):', aiErr);
        // Fail-closed: keep hidden until retry/admin review instead of approving blindly
        await db
          .update(posts)
          .set({
            moderationStatus: 'pending',
            moderationReason: 'Дар интизори санҷиши AI (хатогии муваққатӣ).',
          })
          .where(eq(posts.id, post.id));
        return;
      }
    }

    if (!verdict) {
      // No AI key configured & no banned keywords -> keep safe only if no media, otherwise hold pending
      if (images.length > 0 || post.mediaUrl) {
        await db
          .update(posts)
          .set({
            moderationStatus: 'pending',
            moderationReason: 'Калиди AI барои санҷиши тасвир/видео лозим аст.',
          })
          .where(eq(posts.id, post.id));
        return;
      }
      verdict = { safe: true, violationCategory: 'none', reasonTg: 'Тасдиқ шуд.' };
    }

    if (!verdict.safe) {
      // Delete linked stories created with this post too
      const linkedStories = await db.select().from(stories).where(eq(stories.linkedPostId, post.id));
      const allUrls = [
        post.mediaUrl,
        post.coverUrl,
        post.voiceUrl,
        ...(Array.isArray(post.moderationFrames) ? post.moderationFrames : []),
        ...linkedStories.map((s) => s.mediaUrl),
      ];
      await db.delete(stories).where(eq(stories.linkedPostId, post.id));
      await db.delete(posts).where(eq(posts.id, post.id));
      await cleanupMediaFiles(allUrls);
      await sendRedModerationAlert(
        post.authorId,
        `🚨 Огоҳӣ: Видео ё обложкаи шумо бинобар вайрон кардани қоидаҳо (${verdict.violationCategory}) фавран нест карда шуд. Сабаб: ${verdict.reasonTg}`,
      );
      return;
    }

    // Safe: approve after remaining timer
    const remainingMs = Math.max(0, readyAt.getTime() - Date.now());
    const finalizeApproval = async () => {
      try {
        const updated = await db
          .update(posts)
          .set({
            moderationStatus: 'approved',
            moderationReason: verdict?.reasonTg || 'Тасдиқ шуд',
            updatedAt: new Date(),
          })
          .where(and(eq(posts.id, post.id), eq(posts.moderationStatus, 'pending')))
          .returning();
        if (updated[0]) {
          await db
            .update(stories)
            .set({ moderationStatus: 'approved' })
            .where(eq(stories.linkedPostId, post.id));
          const [notif] = await db
            .insert(notifications)
            .values({
              recipientId: post.authorId,
              actorId: null,
              type: 'moderation',
              postId: post.id,
              text: 'Видеои шумо санҷиши AI-ро гузашт ва ҳоло барои ҳама намоён аст!',
            })
            .returning();
          if (notif) emitToUser(post.authorId, 'notification', notif);
        }
      } catch (err) {
        console.error('finalizeApproval error:', err);
      }
    };

    if (remainingMs <= 1000) {
      await finalizeApproval();
    } else {
      setTimeout(() => {
        void finalizeApproval();
      }, remainingMs);
    }
  } catch (error) {
    console.error('runPostModeration failed for post', postId, error);
    // Fail-closed: leave pending rather than exposing unchecked content
    await db
      .update(posts)
      .set({
        moderationStatus: 'pending',
        moderationReason: 'Хатогии санҷиши бехатарӣ — дар интизори бозрасӣ.',
      })
      .where(and(eq(posts.id, postId), eq(posts.moderationStatus, 'pending')))
      .catch(() => {});
  }
}

// ===== 2. STRICT STORY MODERATION =====
export async function runStoryModeration(storyId: number, extraFrames: string[] = []): Promise<void> {
  try {
    const rows = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    const st = rows[0];
    if (!st) return;

    const kwHit = checkBannedKeywords(`${st.caption} ${st.location} ${st.audioTitle}`);
    const urls = Array.from(new Set([st.mediaUrl, ...extraFrames].filter(Boolean)));
    const images = (await Promise.all(urls.map((u) => readMediaImageBase64(u)))).filter(
      (x): x is { mimeType: string; data: string } => Boolean(x),
    );

    let verdict: ModerationVerdict | null = null;
    if (kwHit) {
      verdict = {
        safe: false,
        violationCategory: 'sexual',
        reasonTg: `Дар Story калимаи манъшуда («${kwHit}») ошкор шуд.`,
      };
    } else if (isGeminiConfigured()) {
      try {
        verdict = await evaluateWithGemini({
          images,
          textSummary: `Caption: ${st.caption || '(empty)'}\nLocation: ${st.location || '(none)'}\nAudio: ${st.audioTitle || '(none)'}`,
          contextLabel: 'YouTime Story',
        });
      } catch (aiErr) {
        console.error('Gemini story moderation error (holding pending):', aiErr);
        return;
      }
    }

    if (!verdict) {
      if (images.length === 0 && !st.mediaUrl) {
        await db.update(stories).set({ moderationStatus: 'approved' }).where(eq(stories.id, st.id));
      }
      return;
    }

    if (!verdict.safe) {
      await db.delete(stories).where(eq(stories.id, st.id));
      await cleanupMediaFiles([st.mediaUrl, ...extraFrames]);
      await sendRedModerationAlert(
        st.authorId,
        `🚨 Огоҳӣ: Историяи шумо бинобар вайрон кардани қоидаҳо (${verdict.violationCategory}) фавран нест карда шуд. Сабаб: ${verdict.reasonTg}`,
      );
      return;
    }

    await db.update(stories).set({ moderationStatus: 'approved' }).where(eq(stories.id, st.id));
  } catch (err) {
    console.error('runStoryModeration error:', err);
  }
}

// ===== 3. STRICT COMMENT MODERATION (Text + Image/GIF) =====
export async function runCommentModeration(commentId: number): Promise<void> {
  try {
    const rows = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
    const c = rows[0];
    if (!c) return;

    const kwHit = checkBannedKeywords(c.body);
    const img = c.attachmentUrl ? await readMediaImageBase64(c.attachmentUrl) : null;

    let verdict: ModerationVerdict | null = null;
    if (kwHit) {
      verdict = {
        safe: false,
        violationCategory: 'hate',
        reasonTg: `Дар шарҳ калимаи манъшуда («${kwHit}») ошкор шуд.`,
      };
    } else if (isGeminiConfigured() && (img || c.body.length > 0)) {
      try {
        verdict = await evaluateWithGemini({
          images: img ? [img] : [],
          textSummary: `Comment text: ${c.body || '(empty)'}`,
          contextLabel: 'comment (text and/or attached image/GIF)',
        });
      } catch (aiErr) {
        console.error('Gemini comment moderation error:', aiErr);
        return;
      }
    }

    if (verdict && !verdict.safe) {
      await db.delete(comments).where(eq(comments.id, c.id));
      await db
        .update(posts)
        .set({ commentsCount: sql`GREATEST(${posts.commentsCount} - 1, 0)` })
        .where(eq(posts.id, c.postId));
      if (c.attachmentUrl) await cleanupMediaFiles([c.attachmentUrl]);
      await sendRedModerationAlert(
        c.authorId,
        `🚨 Огоҳӣ: Шарҳи шумо бинобар вайрон кардани қоидаҳо фавран нест карда шуд. Сабаб: ${verdict.reasonTg}`,
      );
      return;
    }

    await db.update(comments).set({ moderationStatus: 'approved' }).where(eq(comments.id, c.id));
  } catch (err) {
    console.error('runCommentModeration error:', err);
  }
}

// ===== 4. STRICT PROFILE AVATAR & BIO MODERATION =====
export async function runProfileModeration(userId: number, checkAvatarUrl: string, checkBio: string): Promise<void> {
  try {
    const kwHit = checkBannedKeywords(checkBio);
    const img = checkAvatarUrl ? await readMediaImageBase64(checkAvatarUrl) : null;

    let badAvatar = false;
    let badBio = Boolean(kwHit);
    let reasonTg = kwHit ? `Дар био калимаи манъшуда («${kwHit}») ошкор шуд.` : '';

    if (isGeminiConfigured() && (img || checkBio.trim().length > 0)) {
      try {
        const verdict = await evaluateWithGemini({
          images: img ? [img] : [],
          textSummary: `Profile Bio: ${checkBio || '(empty)'}`,
          contextLabel: 'user profile avatar and bio',
        });
        if (verdict && !verdict.safe) {
          if (img) badAvatar = true;
          if (checkBio.trim()) badBio = true;
          reasonTg = verdict.reasonTg || 'Мундариҷаи мамнӯъ дар профил.';
        }
      } catch (aiErr) {
        console.error('Gemini profile moderation error:', aiErr);
        return;
      }
    }

    if (badAvatar || badBio) {
      const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      if (badAvatar) patch.avatarUrl = '';
      if (badBio && kwHit) patch.bio = '';
      await db.update(users).set(patch).where(eq(users.id, userId));
      if (badAvatar && checkAvatarUrl) await cleanupMediaFiles([checkAvatarUrl]);
      await sendRedModerationAlert(
        userId,
        `🚨 Огоҳӣ: Тасвири профил ё биои шумо бинобар вайрон кардани қоидаҳо фавран нест карда шуд. Сабаб: ${reasonTg}`,
      );
    }
  } catch (err) {
    console.error('runProfileModeration error:', err);
  }
}

export async function promoteDuePendingPosts(): Promise<void> {
  // Intentionally do NOT blindly approve pending posts that failed/skipped AI moderation.
  // Only promote posts whose moderationReason explicitly states they were cleared.
  try {
    await db
      .update(posts)
      .set({
        moderationStatus: 'approved',
      })
      .where(
        and(
          eq(posts.moderationStatus, 'pending'),
          eq(posts.moderationReason, 'Тасдиқ шуд'),
          lte(posts.moderationReadyAt, new Date()),
        ),
      );
  } catch {
    // non-fatal
  }
}
