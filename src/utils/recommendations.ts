export interface RecommendablePost {
  id: number;
  authorId: number;
  category: string;
  hashtags?: string[];
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  sharesCount: number;
  savesCount: number;
  durationSec?: number;
  avgWatchSec?: number;
  completionRate?: number;
  createdAt: string | Date;
}

export interface RecommendationContext {
  followingIds: Set<number>;
  preferredCategories: Set<string>;
  preferredHashtags?: Set<string>;
  preferredAuthorIds?: Set<number>;
  notInterestedIds: Set<number>;
  seenPostIds?: Set<number>;
  skippedPostIds?: Set<number>;
  nowMs?: number;
}

export function scorePostForUser(
  post: RecommendablePost,
  context: RecommendationContext,
): number {
  if (context.notInterestedIds.has(post.id)) return -1;
  const nowMs = context.nowMs ?? Date.now();
  const createdMs =
    typeof post.createdAt === 'string' ? new Date(post.createdAt).getTime() : post.createdAt.getTime();
  const ageHours = Math.max(0.25, (nowMs - createdMs) / 3_600_000);

  // 1. Weighted engagement volume
  const engagementScore =
    post.likesCount * 2.2 +
    post.commentsCount * 3.5 +
    post.repostsCount * 4 +
    post.savesCount * 5 +
    post.sharesCount * 3.8 +
    Math.min(post.viewsCount, 1000) * 0.15;

  // 2. Engagement rate so fresh creators can break into "For You"
  const safeViews = Math.max(1, post.viewsCount);
  const rawInteractions =
    post.likesCount + post.commentsCount * 1.5 + post.savesCount * 2 + post.sharesCount * 1.8;
  const engagementRateBoost = Math.min(28, (rawInteractions / safeViews) * 45);

  // 3. Watch time & completion rate signal
  const completionBoost = Math.min(25, Math.max(0, (post.completionRate ?? 0) * 25));
  const duration = Math.max(1, post.durationSec ?? 15);
  const watchRatio = Math.min(1.5, (post.avgWatchSec ?? 0) / duration);
  const watchTimeBoost = watchRatio * 14;

  // 4. Trending velocity (strong boost for posts rising quickly in first 6 hours)
  const velocityBoost = ageHours <= 6 ? Math.min(22, (rawInteractions / ageHours) * 2.5) : 0;

  // 5. Personalization
  const followBoost = context.followingIds.has(post.authorId) ? 20 : 0;
  const preferredAuthorBoost = context.preferredAuthorIds?.has(post.authorId) ? 12 : 0;
  const categoryBoost = context.preferredCategories.has(post.category) ? 10 : 0;
  let hashtagBoost = 0;
  if (context.preferredHashtags && post.hashtags?.length) {
    const matches = post.hashtags.filter((h) => context.preferredHashtags!.has(h.toLowerCase())).length;
    hashtagBoost = Math.min(16, matches * 5);
  }

  // 6. Freshness decay + seen/skip penalties
  const recencyBoost = Math.max(0, 26 - ageHours * 0.32);
  const seenPenalty = context.seenPostIds?.has(post.id) ? 18 : 0;
  const skipPenalty = context.skippedPostIds?.has(post.id) ? 35 : 0;

  return (
    engagementScore +
    engagementRateBoost +
    completionBoost +
    watchTimeBoost +
    velocityBoost +
    followBoost +
    preferredAuthorBoost +
    categoryBoost +
    hashtagBoost +
    recencyBoost -
    seenPenalty -
    skipPenalty
  );
}

export function rankPosts<T extends RecommendablePost>(
  posts: T[],
  context: RecommendationContext,
): T[] {
  const scored = posts
    .filter((p) => !context.notInterestedIds.has(p.id))
    .map((post) => ({
      post,
      score: scorePostForUser(post, context),
    }))
    .sort((a, b) => b.score - a.score);

  // Author diversity pass so one creator does not dominate consecutive slots
  const result: T[] = [];
  const pool = [...scored];
  while (pool.length > 0) {
    const lastAuthorId = result.length > 0 ? result[result.length - 1].authorId : null;
    const pickIdx = pool.findIndex((item) => item.post.authorId !== lastAuthorId);
    const chosen = pool.splice(pickIdx >= 0 ? pickIdx : 0, 1)[0];
    result.push(chosen.post);
  }
  return result;
}
