import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Heart,
  Send,
  Share2,
  Eye,
  Trash2,
  BarChart3,
  Volume2,
  VolumeX,
  MapPin,
  Music2,
  MoreHorizontal,
  Loader2,
  ImageOff,
} from 'lucide-react';
import type { StoryAnalytics, StoryGroup } from '../types';
import { Avatar } from './Avatar';
import { FilterOverlay } from './FilterOverlay';
import { requireAuthFetch } from '../lib/firebase';
import { formatRelativeTime } from '../utils/analytics';

const QUICK_STORY_REACTIONS = [
  { key: 'heart', emoji: '❤️' },
  { key: 'laugh', emoji: '😂' },
  { key: 'wow', emoji: '😮' },
  { key: 'fire', emoji: '🔥' },
  { key: 'clap', emoji: '👏' },
];

export function StoryViewer({
  group,
  currentUserId,
  onClose,
  onDeleted,
  onRequireAuth,
  onNotify,
}: {
  group: StoryGroup | null;
  currentUserId?: number;
  onClose: () => void;
  onDeleted: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [reply, setReply] = useState('');
  const [muted, setMuted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analytics, setAnalytics] = useState<StoryAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaFailed, setMediaFailed] = useState(false);

  useEffect(() => {
    setIndex(0);
    setMenuOpen(false);
    setAnalyticsOpen(false);
    setAnalytics(null);
  }, [group]);

  const currentStory = group?.stories[index];

  useEffect(() => {
    setLiked(Boolean(currentStory?.likedByMe));
    setLikesCount(Number(currentStory?.likesCount ?? 0));
    setMediaLoading(true);
    setMediaFailed(false);
  }, [currentStory?.id, currentStory?.likedByMe, currentStory?.likesCount]);

  useEffect(() => {
    if (!currentStory || !currentUserId) return;
    requireAuthFetch(`/api/stories/${currentStory.id}/view`, { method: 'POST' }).catch(() => {});
  }, [currentStory, currentUserId]);

  if (!group || !currentStory) return null;

  const isOwner = currentUserId === currentStory.authorId;

  const toggleLike = async () => {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/stories/${currentStory.id}/like`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setLiked(Boolean(data.liked));
        setLikesCount(Number(data.likesCount ?? 0));
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const shareStory = async () => {
    const url = `${window.location.origin}/?u=${encodeURIComponent(group.author.username)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Story — @${group.author.username}`,
          text: currentStory.caption || 'Story дар YouTime',
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Пайванди Story нусхабардорӣ шуд.');
    } catch {
      onNotify(url);
    }
  };

  const sendReaction = async (reaction: string, replyText = '') => {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/stories/${currentStory.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ reaction, replyText }),
      });
      if (res.ok) {
        onNotify(replyText ? 'Ҷавоб фиристода шуд' : 'Реаксия фиристода шуд');
        setReply('');
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const loadAnalytics = async () => {
    if (!isOwner) return;
    setLoadingAnalytics(true);
    setAnalyticsOpen(true);
    try {
      const res = await requireAuthFetch(`/api/stories/${currentStory.id}/viewers`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAnalytics({
        totalViews: data.totalViews ?? data.viewers?.length ?? 0,
        uniqueViewers: data.uniqueViewers ?? data.viewers?.length ?? 0,
        viewers: data.viewers ?? [],
        reactions: data.reactions ?? [],
        reactionCounts: data.reactionCounts ?? {},
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Аналитикаи Story бор карда нашуд.');
      setAnalyticsOpen(false);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const deleteStory = async () => {
    setMenuOpen(false);
    try {
      const res = await requireAuthFetch(`/api/stories/${currentStory.id}`, { method: 'DELETE' });
      if (res.ok) {
        onNotify('Story нест карда шуд.');
        onDeleted();
        onClose();
      }
    } catch {
      onNotify('Нест карда нашуд.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-0 sm:p-4">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0A0B12] sm:h-[88vh] sm:max-w-md sm:rounded-3xl sm:border sm:border-white/10">
        {/* Segmented Progress Bars (PDF #34) */}
        <div className="absolute left-3 right-3 top-3 z-20 flex gap-1">
          {group.stories.map((s, idx) => (
            <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <div className={`h-full rounded-full bg-white transition-all ${idx <= index ? 'w-full' : 'w-0'}`} />
            </div>
          ))}
        </div>

        {/* Top Bar (PDF #34) */}
        <div className="absolute left-3 right-3 top-6 z-20 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="yt-story-ring shrink-0 rounded-full p-[2px]">
              <Avatar src={group.author.avatarUrl} name={group.author.fullName} size={36} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white drop-shadow">{group.author.username}</p>
              <p className="text-[11px] text-white/75 drop-shadow">{formatRelativeTime(currentStory.createdAt)}</p>
            </div>
          </div>
          <div className="relative flex items-center gap-1">
            {currentStory.mediaType === 'video' && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Садо"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Имконот"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
            >
              <MoreHorizontal size={18} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Пӯшидани Story"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
            >
              <X size={19} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-11 z-40 w-44 rounded-2xl border border-white/15 bg-[#12131F] py-1 text-xs text-white shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    shareStory();
                  }}
                  className="flex w-full items-center gap-2 px-3.5 py-2.5 hover:bg-white/10"
                >
                  <Share2 size={14} /> Мубодилаи Story
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={deleteStory}
                    className="flex w-full items-center gap-2 px-3.5 py-2.5 text-rose-400 hover:bg-white/10"
                  >
                    <Trash2 size={14} /> Нест кардани Story
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Media */}
        <FilterOverlay filterId={currentStory.filterName} className="relative h-full w-full flex-1 bg-black">
          {mediaFailed ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-violet-950 via-[#0A0B12] to-fuchsia-950 px-8 text-center text-white">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
                <ImageOff size={26} className="text-white/75" />
              </span>
              <p className="text-sm font-bold">Медиаи Story бор нашуд</p>
              <p className="max-w-[240px] text-xs text-white/65">
                Ин файл дастрас нест ё дар сервер ҳазф шудааст. Лутфан аз нав боргузорӣ кунед.
              </p>
            </div>
          ) : currentStory.mediaType === 'video' ? (
            <video
              key={currentStory.id}
              src={currentStory.mediaUrl}
              preload="auto"
              autoPlay
              loop
              muted={muted}
              playsInline
              onLoadedData={() => setMediaLoading(false)}
              onCanPlay={() => setMediaLoading(false)}
              onPlaying={() => setMediaLoading(false)}
              onWaiting={() => setMediaLoading(true)}
              onError={() => {
                setMediaLoading(false);
                setMediaFailed(true);
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              key={currentStory.id}
              src={currentStory.mediaUrl}
              alt={currentStory.caption || 'Story'}
              onLoad={() => setMediaLoading(false)}
              onError={() => {
                setMediaLoading(false);
                setMediaFailed(true);
              }}
              className="h-full w-full object-cover"
            />
          )}

          {mediaLoading && !mediaFailed && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/35">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 backdrop-blur-md">
                <Loader2 className="h-6 w-6 animate-spin text-white" />
              </div>
            </div>
          )}
        </FilterOverlay>

        {/* Floating Location Sticker & Music Chip (PDF #34) */}
        {(currentStory.location || currentStory.audioTitle) && (
          <div className="pointer-events-none absolute left-4 top-28 z-20 flex flex-col items-start gap-2">
            {currentStory.location && (
              <div className="flex items-center gap-2 rounded-2xl border border-white/25 bg-black/35 px-3 py-2 text-white backdrop-blur-md">
                <span className="yt-gradient-btn flex h-7 w-7 items-center justify-center rounded-full">
                  <MapPin size={14} className="text-white" />
                </span>
                <span className="text-xs font-bold leading-tight">{currentStory.location}</span>
              </div>
            )}
            {currentStory.audioTitle && (
              <div className="flex items-center gap-2 rounded-2xl border border-white/25 bg-black/35 px-3 py-1.5 text-white backdrop-blur-md">
                <Music2 size={13} className="text-fuchsia-300" />
                <span className="max-w-[200px] truncate text-[11px] font-semibold">
                  {currentStory.audioTitle}
                </span>
                <span className="flex h-3 items-end gap-[2px]">
                  <span className="yt-eq-1 w-[2px] rounded-full bg-fuchsia-400" />
                  <span className="yt-eq-2 w-[2px] rounded-full bg-violet-400" />
                  <span className="yt-eq-3 w-[2px] rounded-full bg-pink-400" />
                </span>
              </div>
            )}
          </div>
        )}

        {/* Nav Arrows */}
        {index > 0 && (
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            aria-label="Story-и қаблӣ"
            className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {index < group.stories.length - 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => Math.min(group.stories.length - 1, i + 1))}
            aria-label="Story-и навбатӣ"
            className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
          >
            <ChevronRight size={22} />
          </button>
        )}

        {/* Caption, Emoji Reactions & Reply Footer (PDF #34) */}
        <div className="absolute inset-x-0 bottom-0 z-20 space-y-3 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-12">
          {currentStory.caption && (
            <p className="text-sm leading-snug text-white drop-shadow">{currentStory.caption}</p>
          )}

          {isOwner ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadAnalytics}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-white/15 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25"
              >
                <BarChart3 size={15} />
                <span>Аналитика ({likesCount} лайк)</span>
              </button>
              <button
                type="button"
                onClick={shareStory}
                aria-label="Мубодилаи Story"
                className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <Share2 size={16} />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-around px-2">
                {QUICK_STORY_REACTIONS.map((rx) => (
                  <button
                    key={rx.key}
                    type="button"
                    onClick={() => sendReaction(rx.key)}
                    className="text-2xl transition hover:scale-125 active:scale-95"
                  >
                    {rx.emoji}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && reply.trim()) {
                      sendReaction('reply', reply.trim());
                    }
                  }}
                  placeholder={`Ба ${group.author.username} ҷавоб диҳед...`}
                  className="min-h-[42px] flex-1 rounded-full border border-white/25 bg-black/35 px-4 text-sm text-white placeholder:text-white/65 backdrop-blur-md focus:outline-none"
                />
                <button
                  type="button"
                  onClick={toggleLike}
                  aria-label="Лайки Story"
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-white transition ${
                    liked ? 'text-rose-500 scale-110' : 'hover:bg-white/15'
                  }`}
                >
                  <Heart size={23} fill={liked ? 'currentColor' : 'none'} />
                </button>
                {reply.trim() ? (
                  <button
                    type="button"
                    onClick={() => sendReaction('reply', reply.trim())}
                    aria-label="Ирсоли ҷавоб"
                    className="yt-gradient-btn flex h-10 w-10 items-center justify-center rounded-full text-white"
                  >
                    <Send size={18} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={shareStory}
                    aria-label="Мубодила"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    <Send size={21} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Owner-Only Story Analytics Drawer */}
        {analyticsOpen && isOwner && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[68%] space-y-4 overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0F101A] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye size={17} className="text-violet-400" />
                <h4 className="text-sm font-bold text-white">Аналитикаи Story</h4>
              </div>
              <button type="button" onClick={() => setAnalyticsOpen(false)} className="text-white/70">
                <X size={18} />
              </button>
            </div>

            {loadingAnalytics || !analytics ? (
              <p className="py-6 text-center text-xs text-white/60">Боргузорӣ...</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-white/[0.06] p-3">
                    <p className="text-lg font-extrabold text-white tabular-nums">{analytics.totalViews}</p>
                    <p className="text-[10px] text-white/60">Тамошоҳо</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] p-3">
                    <p className="text-lg font-extrabold text-white tabular-nums">{analytics.uniqueViewers}</p>
                    <p className="text-[10px] text-white/60">Аккаунтҳо</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] p-3">
                    <p className="text-lg font-extrabold text-rose-400 tabular-nums">{analytics.reactions.length}</p>
                    <p className="text-[10px] text-white/60">Реаксияҳо</p>
                  </div>
                </div>

                {analytics.reactions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-white/70">Реаксияҳо ва ҷавобҳо</p>
                    {analytics.reactions.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar src={r.user.avatarUrl} name={r.user.fullName} size={30} />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">@{r.user.username}</p>
                            {r.replyText && <p className="truncate text-[11px] text-white/75">{r.replyText}</p>}
                          </div>
                        </div>
                        <span className="shrink-0 text-sm">
                          {QUICK_STORY_REACTIONS.find((x) => x.key === r.reaction)?.emoji ?? '💬'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-white/70">
                    Кадом аккаунтҳо дидаанд ({analytics.viewers.length})
                  </p>
                  {analytics.viewers.length === 0 ? (
                    <p className="text-xs text-white/50">Ҳоло касе надидааст.</p>
                  ) : (
                    analytics.viewers.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar src={v.avatarUrl} name={v.fullName} size={34} />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">{v.fullName}</p>
                            <p className="truncate text-[11px] text-white/60">@{v.username}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] text-white/50">{formatRelativeTime(v.viewedAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
