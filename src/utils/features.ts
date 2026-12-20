export interface GiftCatalogItem {
  code: string;
  name: string;
  emoji: string;
  coins: number;
  tier: 'classic' | 'premium' | 'royal';
}

export const GIFT_CATALOG: GiftCatalogItem[] = [
  { code: 'rose', name: 'Гул', emoji: '🌹', coins: 10, tier: 'classic' },
  { code: 'tea', name: 'Чои тоҷикӣ', emoji: '🍵', coins: 20, tier: 'classic' },
  { code: 'heart', name: 'Дили тиллоӣ', emoji: '💜', coins: 50, tier: 'classic' },
  { code: 'fire', name: 'Оташ', emoji: '🔥', coins: 100, tier: 'premium' },
  { code: 'star', name: 'Ситора', emoji: '⭐', coins: 250, tier: 'premium' },
  { code: 'crown', name: 'Тоҷ', emoji: '👑', coins: 500, tier: 'royal' },
  { code: 'diamond', name: 'Алмос', emoji: '💎', coins: 1000, tier: 'royal' },
  { code: 'rocket', name: 'Мушак', emoji: '🚀', coins: 2000, tier: 'royal' },
];

export const COIN_PACKAGES = [
  { id: 'pack_100', coins: 100, priceLabel: '12 TJS', bonus: '' },
  { id: 'pack_500', coins: 500, priceLabel: '55 TJS', bonus: '+5%' },
  { id: 'pack_1200', coins: 1200, priceLabel: '120 TJS', bonus: '+15%' },
  { id: 'pack_3000', coins: 3000, priceLabel: '280 TJS', bonus: '+25%' },
];

export const MILESTONE_THRESHOLDS = [100, 500, 1000, 5000, 10000] as const;

export function detectMilestoneThreshold(viewsCount: number): number | null {
  if (!Number.isFinite(viewsCount) || viewsCount < MILESTONE_THRESHOLDS[0]) {
    return null;
  }
  let highest: number | null = null;
  for (const threshold of MILESTONE_THRESHOLDS) {
    if (viewsCount >= threshold) highest = threshold;
  }
  return highest;
}

export type NotificationFilterTab = 'all' | 'likes' | 'follows' | 'comments' | 'milestones';

export function filterNotificationsByTab<T extends { type: string }>(
  items: T[],
  tab: NotificationFilterTab,
): T[] {
  switch (tab) {
    case 'likes':
      return items.filter((n) => n.type === 'like' || n.type === 'comment_like' || n.type === 'story');
    case 'follows':
      return items.filter((n) => n.type === 'follow' || n.type === 'follow_request');
    case 'comments':
      return items.filter((n) => n.type === 'comment' || n.type === 'reply' || n.type === 'mention' || n.type === 'repost');
    case 'milestones':
      return items.filter((n) => n.type === 'milestone' || n.type === 'gift');
    case 'all':
    default:
      return items;
  }
}

export function detectAnalyticsIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const keywords = [
    'аналитик',
    'таҳлил',
    'тахлил',
    'омор',
    'статистик',
    'просмотр',
    'тамошо',
    'лайк',
    'обуначи',
    'обуначӣ',
    'подписчик',
    'охват',
    'рейтинг',
    'натиҷа',
    'натича',
    'афзоиш',
    'зиёд кун',
    'анализ',
    'analytics',
    'stats',
    'views',
    'likes',
    'followers',
    'growth',
    'insights',
    'постҳо',
    'постхо',
    'аккаунт',
  ];
  return keywords.some((kw) => lower.includes(kw));
}

export function formatTrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTajikCompact(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')} млн`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')} ҳазор`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(value));
}

export function isValidPhoneE164(phone: string): boolean {
  const cleaned = phone.replace(/[\s()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(cleaned);
}

export function normalizePhoneE164(phone: string): string {
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
  return `+992${cleaned.replace(/^0+/, '')}`;
}
