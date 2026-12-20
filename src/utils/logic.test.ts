import test from 'node:test';
import assert from 'node:assert/strict';
import {
  safeRate,
  computeEngagementRates,
  computeAgeDistribution,
  formatCompact,
  formatDuration,
  getPeriodStartDate,
} from './analytics';
import { CAMERA_FILTERS, getFilterById } from './filters';
import {
  extractHashtags,
  extractMentions,
  validateUsername,
  validateSafeUrl,
  validateMediaUpload,
  validateAvatarFile,
  computeAvatarCropRect,
  normalizeImageDimensions,
} from './validation';
import { rankPosts } from './recommendations';
import {
  GIFT_CATALOG,
  detectAnalyticsIntent,
  detectMilestoneThreshold,
  filterNotificationsByTab,
  formatTajikCompact,
  formatTrackDuration,
  isValidPhoneE164,
  normalizePhoneE164,
} from './features';
import {
  ALL_STUDIO_STICKERS,
  STUDIO_EFFECTS,
  STUDIO_FONTS,
  canChangeUsername,
  computeModerationDelaySec,
  validateOnboardingPassword,
} from './studio';

test('analytics safeRate handles zero reach without NaN or Infinity', () => {
  assert.equal(safeRate(10, 0), 0);
  assert.equal(safeRate(0, 0), 0);
  assert.equal(safeRate(25, 100), 25);
  assert.equal(safeRate(1, 3), 33.3);
});

test('computeEngagementRates computes all rates safely', () => {
  const rates = computeEngagementRates({
    reach: 200,
    likes: 40,
    comments: 10,
    reposts: 4,
    saves: 16,
    shares: 6,
  });
  assert.deepEqual(rates, {
    likeRate: 20,
    commentRate: 5,
    repostRate: 2,
    saveRate: 8,
    shareRate: 3,
  });
});

test('computeAgeDistribution flags insufficient data when no birth years exist', () => {
  const empty = computeAgeDistribution([null, undefined]);
  assert.equal(empty.hasEnoughData, false);
  const populated = computeAgeDistribution([2005, 2000, 1990], 2026);
  assert.equal(populated.hasEnoughData, true);
  assert.equal(populated.total, 3);
  const b18 = populated.items.find((i) => i.range === '18–24');
  assert.equal(b18?.count, 1);
});

test('formatCompact and formatDuration format Tajik units cleanly', () => {
  assert.equal(formatCompact(950), '950');
  assert.equal(formatCompact(1250), '1.3K');
  assert.equal(formatCompact(2_400_000), '2.4M');
  assert.equal(formatDuration(45), '45 с');
  assert.equal(formatDuration(125), '2 д 5 с');
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(getPeriodStartDate('24h', now).toISOString(), '2026-12-18T12:00:00.000Z');
});

test('camera filters catalog includes more than 60 real filters across categories', () => {
  assert.ok(CAMERA_FILTERS.length >= 61, `Expected >= 61 filters, got ${CAMERA_FILTERS.length}`);
  const ids = new Set(CAMERA_FILTERS.map((f) => f.id));
  assert.equal(ids.size, CAMERA_FILTERS.length, 'Filter IDs must be unique');
  assert.equal(getFilterById('unknown_filter').id, 'normal');
  assert.equal(getFilterById('cinema').id, 'cinema');
});

test('validation extracts Tajik hashtags, mentions, validates usernames and safe URLs', () => {
  assert.deepEqual(extractHashtags('Салом #Тоҷикистон #YouTime #youtime #AI2026'), [
    'тоҷикистон',
    'youtime',
    'ai2026',
  ]);
  assert.deepEqual(extractMentions('Бо @faridun ва @dushanbe.dev'), ['faridun', 'dushanbe.dev']);
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('faridun_tj').valid, true);
  assert.equal(validateSafeUrl('javascript:alert(1)'), '');
  assert.equal(validateSafeUrl('//evil.com/avatar.png'), '');
  assert.equal(validateSafeUrl('/api/media/abc.webp'), '/api/media/abc.webp');
  assert.equal(validateSafeUrl('youtime.tj'), 'https://youtime.tj/');
  assert.equal(validateMediaUpload('image/png', 1024).valid, true);
  assert.equal(validateMediaUpload('application/x-msdownload', 1024).valid, false);
});

test('avatar validation accepts image MIME aliases and extension fallback, rejects non-images', () => {
  assert.equal(validateAvatarFile('image/jpeg', 500_000).valid, true);
  assert.equal(validateAvatarFile('image/jpg', 500_000).valid, true);
  assert.equal(validateAvatarFile('image/webp', 1_000_000).valid, true);
  assert.equal(validateAvatarFile('', 500_000, 25 * 1024 * 1024, 'photo.JPG').valid, true);
  assert.equal(validateAvatarFile('', 500_000, 25 * 1024 * 1024, 'photo.heic').valid, true);
  assert.equal(validateAvatarFile('video/mp4', 500_000).valid, false);
  assert.equal(validateAvatarFile('image/svg+xml', 1000).valid, false);
  assert.equal(validateAvatarFile('', 1000, 25 * 1024 * 1024, 'script.exe').valid, false);
  assert.equal(validateAvatarFile('image/png', 26 * 1024 * 1024).valid, false);
  assert.equal(validateAvatarFile('image/png', 0).valid, false);
});

test('normalizeImageDimensions caps oversized phone photos proportionally', () => {
  assert.deepEqual(normalizeImageDimensions(800, 600, 1280), { width: 800, height: 600 });
  assert.deepEqual(normalizeImageDimensions(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(normalizeImageDimensions(3000, 6000, 1280), { width: 640, height: 1280 });
});

test('computeAvatarCropRect centers and clamps zoom and pan inside image bounds', () => {
  const centered = computeAvatarCropRect(1200, 800, 1, 0, 0);
  assert.deepEqual(centered, { sx: 200, sy: 0, size: 800 });

  const zoomed = computeAvatarCropRect(1000, 1000, 2, 0, 0);
  assert.deepEqual(zoomed, { sx: 250, sy: 250, size: 500 });

  const clampedPan = computeAvatarCropRect(1200, 800, 2, 5, -5);
  assert.equal(clampedPan.sx, 0);
  assert.equal(clampedPan.sy, 400);
  assert.equal(clampedPan.size, 400);
});

test('recommendation engine filters not-interested and diversifies authors', () => {
  const posts = [
    { id: 1, authorId: 10, category: 'tech', viewsCount: 100, likesCount: 50, commentsCount: 10, repostsCount: 2, sharesCount: 3, savesCount: 5, createdAt: new Date() },
    { id: 2, authorId: 10, category: 'tech', viewsCount: 95, likesCount: 45, commentsCount: 9, repostsCount: 2, sharesCount: 2, savesCount: 4, createdAt: new Date() },
    { id: 3, authorId: 20, category: 'music', viewsCount: 50, likesCount: 15, commentsCount: 3, repostsCount: 1, sharesCount: 1, savesCount: 2, createdAt: new Date() },
    { id: 4, authorId: 30, category: 'tech', viewsCount: 500, likesCount: 100, commentsCount: 20, repostsCount: 10, sharesCount: 10, savesCount: 10, createdAt: new Date() },
  ];
  const ranked = rankPosts(posts, {
    followingIds: new Set([10]),
    preferredCategories: new Set(['tech']),
    notInterestedIds: new Set([4]),
  });
  assert.equal(ranked.some((p) => p.id === 4), false);
  assert.equal(ranked[0].authorId, 10);
  assert.equal(ranked[1].authorId, 20);
  assert.equal(ranked[2].authorId, 10);
});

test('detectMilestoneThreshold returns highest crossed view milestone', () => {
  assert.equal(detectMilestoneThreshold(0), null);
  assert.equal(detectMilestoneThreshold(99), null);
  assert.equal(detectMilestoneThreshold(100), 100);
  assert.equal(detectMilestoneThreshold(145), 100);
  assert.equal(detectMilestoneThreshold(1050), 1000);
});

test('filterNotificationsByTab separates likes, follows, comments, and milestones', () => {
  const sample = [
    { id: 1, type: 'like' },
    { id: 2, type: 'follow' },
    { id: 3, type: 'follow_request' },
    { id: 4, type: 'comment' },
    { id: 5, type: 'milestone' },
    { id: 6, type: 'gift' },
  ];
  assert.equal(filterNotificationsByTab(sample, 'all').length, 6);
  assert.deepEqual(filterNotificationsByTab(sample, 'likes').map((x) => x.id), [1]);
  assert.deepEqual(filterNotificationsByTab(sample, 'follows').map((x) => x.id), [2, 3]);
  assert.deepEqual(filterNotificationsByTab(sample, 'comments').map((x) => x.id), [4]);
  assert.deepEqual(filterNotificationsByTab(sample, 'milestones').map((x) => x.id), [5, 6]);
});

test('detectAnalyticsIntent matches Tajik, Russian, and English analytics queries', () => {
  assert.equal(detectAnalyticsIntent('Аналитикаи маро таҳлил кун'), true);
  assert.equal(detectAnalyticsIntent('Чӣ гуна просмотр зиёд кунам?'), true);
  assert.equal(detectAnalyticsIntent('Show my views and followers stats'), true);
  assert.equal(detectAnalyticsIntent('Як шеър дар бораи баҳор навис'), false);
});

test('formatTrackDuration, formatTajikCompact, phone normalization, and gift catalog work correctly', () => {
  assert.equal(formatTrackDuration(0), '0:00');
  assert.equal(formatTrackDuration(30), '0:30');
  assert.equal(formatTrackDuration(185), '3:05');
  assert.equal(formatTajikCompact(850), '850');
  assert.equal(formatTajikCompact(12400), '12.4 ҳазор');
  assert.equal(formatTajikCompact(1500000), '1.5 млн');
  assert.equal(normalizePhoneE164('92 123 4567'), '+992921234567');
  assert.equal(isValidPhoneE164('+992921234567'), true);
  assert.equal(isValidPhoneE164('abc'), false);
  assert.ok(GIFT_CATALOG.length >= 6);
  assert.ok(GIFT_CATALOG.every((g) => g.coins > 0 && g.code.length > 0));
});

test('studio catalog includes 50 fonts, >= 150 stickers, and 20 effects', () => {
  assert.equal(STUDIO_FONTS.length, 50);
  assert.ok(ALL_STUDIO_STICKERS.length >= 150, `Expected >= 150 stickers, got ${ALL_STUDIO_STICKERS.length}`);
  assert.equal(STUDIO_EFFECTS.length, 20);
  assert.equal(new Set(STUDIO_FONTS.map((f) => f.id)).size, STUDIO_FONTS.length);
  assert.equal(new Set(STUDIO_EFFECTS.map((e) => e.id)).size, STUDIO_EFFECTS.length);
});

test('canChangeUsername enforces 10-day cooldown window', () => {
  const now = new Date('2026-12-20T00:00:00Z').getTime();
  assert.deepEqual(canChangeUsername(null, now), { allowed: true, daysLeft: 0 });
  const threeDaysAgo = new Date('2026-12-17T00:00:00Z');
  const blocked = canChangeUsername(threeDaysAgo, now);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.daysLeft, 7);
  const elevenDaysAgo = new Date('2026-12-09T00:00:00Z');
  assert.deepEqual(canChangeUsername(elevenDaysAgo, now), { allowed: true, daysLeft: 0 });
});

test('computeModerationDelaySec scales from 30s to 180s based on video length', () => {
  assert.equal(computeModerationDelaySec(5), 30);
  assert.equal(computeModerationDelaySec(15), 30);
  const mid = computeModerationDelaySec(67.5);
  assert.ok(mid >= 100 && mid <= 110, `Expected ~105s, got ${mid}`);
  assert.equal(computeModerationDelaySec(120), 180);
  assert.equal(computeModerationDelaySec(600), 180);
});

test('validateOnboardingPassword requires at least 8 characters', () => {
  assert.equal(validateOnboardingPassword('1234567').valid, false);
  assert.equal(validateOnboardingPassword('12345678').valid, true);
  assert.equal(validateOnboardingPassword('StrongPass!').valid, true);
});
