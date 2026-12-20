export type AnalyticsPeriod = '24h' | '2d' | '1w' | '1m' | '1y';

export const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  '24h': '24 соат',
  '2d': '2 рӯз',
  '1w': '1 ҳафта',
  '1m': '1 моҳ',
  '1y': '1 сол',
};

export function getPeriodStartDate(period: AnalyticsPeriod, now = new Date()): Date {
  const ms = now.getTime();
  switch (period) {
    case '24h':
      return new Date(ms - 24 * 60 * 60 * 1000);
    case '2d':
      return new Date(ms - 2 * 24 * 60 * 60 * 1000);
    case '1w':
      return new Date(ms - 7 * 24 * 60 * 60 * 1000);
    case '1m':
      return new Date(ms - 30 * 24 * 60 * 60 * 1000);
    case '1y':
      return new Date(ms - 365 * 24 * 60 * 60 * 1000);
  }
}

export function safeRate(part: number, reach: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(reach) || reach <= 0) return 0;
  return Number(((part / reach) * 100).toFixed(1));
}

export function computeEngagementRates(params: {
  reach: number;
  likes: number;
  comments: number;
  reposts: number;
  saves: number;
  shares: number;
}) {
  return {
    likeRate: safeRate(params.likes, params.reach),
    commentRate: safeRate(params.comments, params.reach),
    repostRate: safeRate(params.reposts, params.reach),
    saveRate: safeRate(params.saves, params.reach),
    shareRate: safeRate(params.shares, params.reach),
  };
}

export function getAgeBucket(birthYear: number | null | undefined, currentYear = new Date().getFullYear()): string | null {
  if (!birthYear || birthYear < 1900 || birthYear > currentYear) return null;
  const age = currentYear - birthYear;
  if (age < 13) return null;
  if (age <= 17) return '13–17';
  if (age <= 24) return '18–24';
  if (age <= 34) return '25–34';
  if (age <= 44) return '35–44';
  return '45+';
}

export function computeAgeDistribution(birthYears: Array<number | null | undefined>, currentYear = new Date().getFullYear()) {
  const buckets: Record<string, number> = {
    '13–17': 0,
    '18–24': 0,
    '25–34': 0,
    '35–44': 0,
    '45+': 0,
  };
  let total = 0;
  for (const year of birthYears) {
    const b = getAgeBucket(year, currentYear);
    if (b) {
      buckets[b] += 1;
      total += 1;
    }
  }
  return {
    hasEnoughData: total >= 1,
    total,
    items: Object.entries(buckets).map(([range, count]) => ({
      range,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    })),
  };
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(value));
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} с`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m} д ${rem} с` : `${m} д`;
  const h = Math.floor(m / 60);
  return `${h} соат ${m % 60} д`;
}

export function formatRelativeTime(isoDate: string | Date): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'ҳозир';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} дақ пеш`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} соат пеш`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} рӯз пеш`;
  return date.toLocaleDateString('tg-TJ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
