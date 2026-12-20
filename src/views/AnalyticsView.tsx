import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Upload,
  Eye,
  Heart,
  Share2,
  MessageSquare,
  UserPlus,
  Clock,
  BarChart3,
  Loader2,
  Play,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { requireAuthFetch } from '../lib/firebase';
import { formatCompact, formatDuration, formatRelativeTime } from '../utils/analytics';
import { PostAnalyticsModal } from '../components/PostAnalyticsModal';
import type { PostItem } from '../types';

type DarkPeriod = '7d' | '28d' | '90d';

interface TopVideoRow {
  id: number;
  caption: string;
  kind: string;
  coverUrl: string;
  mediaUrl: string;
  durationSec: number;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  retentionPct: number;
  createdAt: string;
}

interface AnalyticsResponse {
  period: string;
  periodLabel?: string;
  summary: {
    postsCount: number;
    totalViews: number;
    uniqueViewers: number;
    profileViews: number;
    newFollowers: number;
    totalLikes: number;
    totalComments: number;
    totalReposts: number;
    totalSaves: number;
    totalShares: number;
    totalWatchSeconds: number;
    avgWatchSeconds: number;
    retentionRate: number;
    growthPercent?: number;
    followersGrowthPercent?: number;
  };
  retentionCurve?: Array<{ label: string; percent: number; retention: number }>;
  trafficSources?: Array<{ label: string; color: string; count: number; percent: number }>;
  topVideos?: TopVideoRow[];
  countries: Array<{ name: string; count: number; percent: number }>;
}

const PERIOD_PILLS: Array<{ id: DarkPeriod; label: string }> = [
  { id: '7d', label: '7 рӯз' },
  { id: '28d', label: '28 рӯз' },
  { id: '90d', label: '90 рӯз' },
];

export function AnalyticsView({ onClose }: { onClose: () => void }) {
  const [period, setPeriod] = useState<DarkPeriod>('28d');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  useEffect(() => {
    setLoading(true);
    requireAuthFetch(`/api/analytics?period=${period}`)
      .then((r) => r.json())
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [period]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Period', data.periodLabel ?? period],
      ['Total Views', String(data.summary.totalViews)],
      ['Total Likes', String(data.summary.totalLikes)],
      ['Total Shares', String(data.summary.totalShares)],
      ['Total Comments', String(data.summary.totalComments)],
      ['New Followers', String(data.summary.newFollowers)],
      ['Total Watch Seconds', String(Math.round(data.summary.totalWatchSeconds))],
      ['Retention %', String(data.summary.retentionRate)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtime-analytics-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const growthPct = data?.summary.growthPercent ?? 0;
  const followersGrowth = data?.summary.followersGrowthPercent ?? 0;
  const curve = data?.retentionCurve ?? [];
  const sources = data?.trafficSources ?? [];
  const topVideos = data?.topVideos ?? [];

  const openVideoAnalytics = (v: TopVideoRow) => {
    setSelectedPost({
      id: v.id,
      authorId: 0,
      kind: (v.kind === 'video' || v.kind === 'image' || v.kind === 'text' ? v.kind : 'clip'),
      caption: v.caption,
      mediaUrl: v.mediaUrl,
      coverUrl: v.coverUrl,
      mediaUrls: [],
      filterName: 'normal',
      audioTitle: '',
      location: '',
      category: 'general',
      audience: 'public',
      quality: '1080p',
      durationSec: v.durationSec,
      commentsEnabled: true,
      hashtags: [],
      tags: [],
      viewsCount: v.viewsCount,
      likesCount: v.likesCount,
      commentsCount: v.commentsCount,
      repostsCount: 0,
      sharesCount: v.sharesCount,
      savesCount: 0,
      createdAt: v.createdAt,
      author: { id: 0, username: '', fullName: '', avatarUrl: '', isVerified: false },
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0A0B12] text-white">
      {/* Header matching attached dark Аналитика mockup */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.07] bg-[#0A0B12]/90 px-4 py-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Бозгашт"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-lg font-extrabold tracking-tight">Аналитика</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPeriod((p) => (p === '7d' ? '28d' : p === '28d' ? '90d' : '7d'))}
            aria-label="Давра"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 hover:bg-white/10"
          >
            <Calendar className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            aria-label="Содироти CSV"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/15"
          >
            <Upload className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 pb-16 pt-3">
        {/* Period Segmented Pills */}
        <div className="flex items-center gap-2">
          <div className="flex flex-1 rounded-2xl bg-[#141624] p-1 ring-1 ring-white/[0.06]">
            {PERIOD_PILLS.map((p) => {
              const active = period === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-gradient-to-r from-[#FF4D6D] to-[#FF6B8A] text-white shadow-md shadow-rose-500/25'
                      : 'text-[#8C93AE] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            title="Боргирии CSV"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#141624] text-[#A0A8C3] ring-1 ring-white/[0.06] hover:text-white"
          >
            <Calendar className="h-4.5 w-4.5" />
          </button>
        </div>

        {loading || !data ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-fuchsia-400" />
          </div>
        ) : (
          <>
            {/* Real Period-over-Period Growth Highlight Banner */}
            <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-gradient-to-r from-[#1D1530] via-[#1B1328] to-[#2B1424] p-3.5 shadow-lg">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 shadow">
                <BarChart3 className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold leading-tight">
                  {growthPct > 0
                    ? `Биншҳои шумо ${growthPct}% зиёд шуданд`
                    : growthPct < 0
                    ? `Биншҳо ${Math.abs(growthPct)}% кам шуданд`
                    : `Маълумоти воқеии ${data.periodLabel ?? period}`}
                </p>
                <p className="mt-0.5 text-[11px] text-[#9EA5C0]">
                  нисбат ба давраи пешин (аз рӯйдодҳои воқеии база)
                </p>
              </div>
              <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[#8C93AE]" />
            </div>

            {/* 6 KPI Cards Grid (3x2 matching attached mockup!) */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <KpiCard
                icon={Eye}
                iconBg="bg-violet-500/20 text-violet-400"
                label="Биншҳо"
                value={formatCompact(data.summary.totalViews)}
                badge={growthPct !== 0 ? `${growthPct > 0 ? '▲' : '▼'} ${Math.abs(growthPct)}%` : undefined}
                positive={growthPct >= 0}
              />
              <KpiCard
                icon={Heart}
                iconBg="bg-rose-500/20 text-rose-400"
                label="Лайкҳо"
                value={formatCompact(data.summary.totalLikes)}
              />
              <KpiCard
                icon={Share2}
                iconBg="bg-sky-500/20 text-sky-400"
                label="Мубодилатҳо"
                value={formatCompact(data.summary.totalShares + data.summary.totalReposts)}
              />
              <KpiCard
                icon={MessageSquare}
                iconBg="bg-emerald-500/20 text-emerald-400"
                label="Шарҳҳо"
                value={formatCompact(data.summary.totalComments)}
              />
              <KpiCard
                icon={UserPlus}
                iconBg="bg-amber-500/20 text-amber-400"
                label="Обуначиёни нав"
                value={`+${formatCompact(data.summary.newFollowers)}`}
                badge={followersGrowth !== 0 ? `${followersGrowth > 0 ? '▲' : '▼'} ${Math.abs(followersGrowth)}%` : undefined}
                positive={followersGrowth >= 0}
              />
              <KpiCard
                icon={Clock}
                iconBg="bg-cyan-500/20 text-cyan-400"
                label="Вақти тамошо"
                value={formatDuration(data.summary.totalWatchSeconds)}
              />
            </div>

            {/* Audience Retention AreaChart */}
            <section className="rounded-3xl border border-white/[0.07] bg-[#121420] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Нигоҳ доштани аудитория</h2>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-[#9CA3C0]">
                    Миёна: <b className="text-white tabular-nums">{data.summary.retentionRate}%</b>
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-white/85">
                    {data.periodLabel ?? period}
                  </span>
                </div>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={curve} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ytRetGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#FF4D6D" stopOpacity={0.55} />
                        <stop offset="55%" stopColor="#C026D3" stopOpacity={0.42} />
                        <stop offset="100%" stopColor="#7C3AED" stopOpacity={0.28} />
                      </linearGradient>
                      <linearGradient id="ytRetStroke" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#FF4D6D" />
                        <stop offset="100%" stopColor="#A855F7" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#8C93AE', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: '#8C93AE', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171A2B',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [`${String(val)}%`, 'Нигоҳдорӣ']}
                    />
                    <Area
                      type="monotone"
                      dataKey="retention"
                      stroke="url(#ytRetStroke)"
                      strokeWidth={3}
                      fill="url(#ytRetGrad)"
                      activeDot={{ r: 5, fill: '#fff', stroke: '#FF4D6D', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {data.summary.totalViews === 0 && (
                <p className="mt-2 text-center text-[11px] text-[#8C93AE]">
                  Ҳанӯз рӯйдоди тамошо сабт нашудааст — пас аз тамошои видеоҳо график пур мешавад.
                </p>
              )}
            </section>

            {/* Traffic Sources Bars */}
            <section className="rounded-3xl border border-white/[0.07] bg-[#121420] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Манбаъҳои трафик</h2>
                <span className="text-[11px] text-[#8C93AE]">{data.periodLabel ?? period}</span>
              </div>
              {sources.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#8C93AE]">Ҳоло маълумоти трафик нест.</p>
              ) : (
                <div className="space-y-3">
                  {sources.map((s) => (
                    <div key={s.label} className="flex items-center gap-3">
                      <div className="flex w-36 shrink-0 items-center gap-2 text-xs font-medium text-[#D2D6E6]">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        <span className="truncate">{s.label}</span>
                      </div>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(3, s.percent)}%`, backgroundColor: s.color }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-xs font-bold tabular-nums text-white">
                        {s.percent}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Top Videos List (real PostgreSQL posts; click opens PostAnalyticsModal!) */}
            <section className="rounded-3xl border border-white/[0.07] bg-[#121420] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Видеоҳои беҳтарин</h2>
                <span className="text-[11px] font-semibold text-[#C026D3]">
                  {topVideos.length} видео
                </span>
              </div>

              {topVideos.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8C93AE]">
                  Шумо ҳоло ягон видео нашр накардаед.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {topVideos.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => openVideoAnalytics(v)}
                      className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-white/[0.02]"
                    >
                      <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-black">
                        {v.coverUrl ? (
                          <img src={v.coverUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-900 to-fuchsia-900">
                            <Play className="h-5 w-5 text-white/80" />
                          </div>
                        )}
                        {v.durationSec > 0 && (
                          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] font-bold">
                            {formatDuration(v.durationSec)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">{v.caption}</p>
                        <p className="mt-1 text-[10.5px] text-[#8C93AE]">
                          👁 {formatCompact(v.viewsCount)} бинш · {formatRelativeTime(v.createdAt)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-sm font-extrabold text-emerald-400 tabular-nums">
                          {v.retentionPct}%
                        </p>
                        <p className="text-[9.5px] text-[#8C93AE]">retention</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Detailed per-post analytics modal */}
      <PostAnalyticsModal post={selectedPost} onClose={() => setSelectedPost(null)} />
    </div>
  );
}

function KpiCard({
  icon: Icon,
  iconBg,
  label,
  value,
  badge,
  positive = true,
}: {
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  label: string;
  value: string;
  badge?: string;
  positive?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-[#141624] p-3">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10.5px] font-medium text-[#9299B5]">{label}</p>
        <p className="mt-0.5 font-display text-xl font-extrabold leading-tight tabular-nums text-white">
          {value}
        </p>
        {badge && (
          <span
            className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums ${
              positive
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            {badge}
          </span>
        )}
      </div>
    </div>
  );
}
