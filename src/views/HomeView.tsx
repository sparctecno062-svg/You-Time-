import React, { useEffect, useRef, useState } from 'react';
import { Heart, Send, Plus, Video, LogIn, Radio, Loader2, ArrowDown } from 'lucide-react';
import type { PostItem, StoryGroup, UserProfile } from '../types';
import { YouTimeLogo } from '../components/YouTimeLogo';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { authFetch } from '../lib/firebase';
import { formatCompact } from '../utils/analytics';
import { t, type AppLang } from '../utils/i18n';

interface RecommendedUser {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  bio: string;
  isVerified: boolean;
  followersCount: number;
}

interface HomeViewProps {
  user: UserProfile | null;
  lang: AppLang;
  posts: PostItem[];
  stories: StoryGroup[];
  loading: boolean;
  feedMode: 'discover' | 'following';
  unreadNotifications: number;
  unreadMessages?: number;
  onChangeFeedMode: (m: 'discover' | 'following') => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenMessages: () => void;
  onOpenLive?: () => void;
  onOpenCreate: (mode: 'clip' | 'video' | 'image' | 'story') => void;
  onOpenStory: (group: StoryGroup) => void;
  onOpenProfile: (username: string) => void;
  onOpenComments: (post: PostItem) => void;
  onLike: (post: PostItem) => void;
  onRepost: (post: PostItem) => void;
  onSave: (post: PostItem) => void;
  onShare: (post: PostItem) => void;
  onFollowAuthor?: (authorId: number) => void;
  onDelete: (post: PostItem) => void;
  onReport: (post: PostItem) => void;
  onNotInterested: (post: PostItem) => void;
  onSearchTag: (tag: string) => void;
  onRequireAuth: () => void;
  onRefresh?: () => Promise<void> | void;
}

export function HomeView(props: HomeViewProps) {
  const {
    user,
    lang,
    posts,
    stories,
    loading,
    feedMode,
    unreadNotifications,
    unreadMessages = 0,
  } = props;
  const [recommended, setRecommended] = useState<RecommendedUser[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<number>>(new Set());
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullStartYRef = useRef<number | null>(null);

  useEffect(() => {
    authFetch('/api/users/recommended')
      .then((r) => r.json())
      .then((d) => setRecommended(Array.isArray(d.users) ? d.users : []))
      .catch(() => setRecommended([]));
  }, [user?.id]);

  const handleRecFollow = async (targetId: number) => {
    if (!user) {
      props.onRequireAuth();
      return;
    }
    try {
      const res = await authFetch(`/api/users/${targetId}/follow`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setFollowedIds((prev) => {
          const next = new Set(prev);
          if (data.followState === 'following' || data.followState === 'requested') next.add(targetId);
          else next.delete(targetId);
          return next;
        });
      }
    } catch {
      // silent
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!props.onRefresh || refreshing) return;
    if (window.scrollY <= 2) {
      pullStartYRef.current = e.touches[0].clientY;
    } else {
      pullStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartYRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - pullStartYRef.current;
    if (dy > 0 && window.scrollY <= 2) {
      setPullDist(Math.min(86, dy * 0.55));
    } else if (dy < 0) {
      setPullDist(0);
    }
  };

  const handleTouchEnd = async () => {
    if (pullStartYRef.current === null) return;
    pullStartYRef.current = null;
    if (pullDist >= 56 && props.onRefresh && !refreshing) {
      setRefreshing(true);
      setPullDist(52);
      try {
        navigator.vibrate?.(10);
      } catch {
        // ignore
      }
      try {
        await props.onRefresh();
      } finally {
        setRefreshing(false);
        setPullDist(0);
      }
    } else {
      setPullDist(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen pb-24 lg:pb-10 bg-white dark:bg-[#07070D]"
    >
      {/* Sticky Top Header matching Screenshot 3 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#090A12]/95 backdrop-blur-xl border-b border-slate-100 dark:border-white/[0.06] h-14">
        <div className="max-w-2xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <YouTimeLogo size={32} />
            <span className="font-display text-[21px] font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
              You<span className="text-violet-600">Time</span>
            </span>
          </div>

          <div className="flex items-center gap-1">
            {!user && (
              <button
                type="button"
                onClick={props.onRequireAuth}
                className="px-3 py-1.5 mr-1 rounded-full yt-gradient-btn text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-sm"
              >
                <LogIn size={13} />
                <span>{t(lang, 'signIn')}</span>
              </button>
            )}
            {props.onOpenLive && (
              <button
                type="button"
                onClick={props.onOpenLive}
                aria-label="Прямой эфир"
                className="h-9 px-2.5 rounded-full flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold"
              >
                <Radio size={17} />
                <span className="hidden sm:inline">Live</span>
              </button>
            )}
            <button
              type="button"
              onClick={props.onOpenNotifications}
              aria-label={t(lang, 'notifications')}
              className="relative h-10 w-10 rounded-full flex items-center justify-center text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <Heart size={22} strokeWidth={1.9} />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#090A12]" />
              )}
            </button>
            <button
              type="button"
              onClick={props.onOpenMessages}
              aria-label={t(lang, 'messages')}
              className="relative h-10 w-10 rounded-full flex items-center justify-center text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <Send size={21} strokeWidth={1.9} />
              {unreadMessages > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#090A12]" />
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto pt-3 space-y-4">
        {/* Pull-to-refresh indicator */}
        {(pullDist > 0 || refreshing) && (
          <div
            style={{ height: refreshing ? 44 : Math.round(pullDist * 0.65) }}
            className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
          >
            <div className="flex items-center gap-2 rounded-full bg-violet-500/10 px-3.5 py-1.5 text-xs font-semibold text-violet-600 dark:text-violet-300">
              {refreshing ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Навсозӣ...</span>
                </>
              ) : (
                <>
                  <ArrowDown
                    size={14}
                    className={`transition-transform duration-150 ${pullDist >= 56 ? 'rotate-180' : ''}`}
                  />
                  <span>{pullDist >= 56 ? 'Раҳо кунед барои навсозӣ' : 'Ба поён кашед'}</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Stories Strip matching Screenshot 3 (dashed + circle first, gradient ring for real users) */}
        <section aria-label="Stories" className="flex items-center gap-3.5 overflow-x-auto no-scrollbar px-4 pb-2">
          <button
            type="button"
            onClick={() => (user ? props.onOpenCreate('story') : props.onRequireAuth())}
            className="flex flex-col items-center gap-1.5 shrink-0"
          >
            <div className="relative p-[3px] rounded-full border-2 border-dashed border-violet-300 dark:border-violet-500/50">
              <Avatar src={user?.avatarUrl} name={user?.fullName ?? 'YouTime'} size={58} />
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full yt-gradient-btn text-white border-2 border-white dark:border-[#07070D] flex items-center justify-center shadow-sm">
                <Plus size={14} strokeWidth={2.5} />
              </span>
            </div>
            <span className="text-[11px] font-medium text-slate-700 dark:text-[#A8AEC4] w-[70px] text-center truncate">
              {user ? 'Шумо' : 'Илова'}
            </span>
          </button>

          {stories.map((grp) => (
            <button
              key={grp.author.id}
              type="button"
              onClick={() => props.onOpenStory(grp)}
              className="flex flex-col items-center gap-1.5 shrink-0"
            >
              <div
                className={`p-[2.5px] rounded-full ${
                  grp.hasUnseen ? 'yt-story-ring' : 'bg-slate-300 dark:bg-white/20'
                }`}
              >
                <div className="p-[2px] rounded-full bg-white dark:bg-[#07070D]">
                  <Avatar src={grp.author.avatarUrl} name={grp.author.fullName} size={56} />
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-800 dark:text-[#D1D4E5] w-[70px] text-center truncate">
                {grp.author.fullName.split(' ')[0]}
              </span>
            </button>
          ))}
        </section>

        {/* Subtle Feed Switch */}
        <div className="px-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => props.onChangeFeedMode('discover')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all ${
              feedMode === 'discover'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-[#9398B0]'
            }`}
          >
            Барои шумо
          </button>
          <button
            type="button"
            onClick={() => props.onChangeFeedMode('following')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all ${
              feedMode === 'following'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-[#9398B0]'
            }`}
          >
            Обунашудагон
          </button>
        </div>

        {/* Feed Content */}
        {loading ? (
          <div className="space-y-4 px-4" aria-label="Боркунии лента">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="rounded-3xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#0E0F18] p-4 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full yt-shimmer shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-32 rounded-full yt-shimmer" />
                    <div className="h-2.5 w-20 rounded-full yt-shimmer" />
                  </div>
                </div>
                <div className="aspect-[16/10] w-full rounded-2xl yt-shimmer" />
                <div className="flex items-center gap-4 pt-1">
                  <div className="h-5 w-14 rounded-full yt-shimmer" />
                  <div className="h-5 w-14 rounded-full yt-shimmer" />
                  <div className="h-5 w-14 rounded-full yt-shimmer" />
                </div>
                <div className="h-3 w-3/4 rounded-full yt-shimmer" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="mx-4 rounded-3xl border border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0E0F18] px-6 py-16 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl yt-gradient-btn text-white flex items-center justify-center mb-4 shadow-lg shadow-violet-500/20">
              <Video size={26} />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t(lang, 'noVideos')}
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-[#9398B0] max-w-sm">
              Дар YouTime ягон аккаунти қалбакӣ ё бот нест. Аввалин видео, клипс ё Story-и воқеии худро нашр кунед.
            </p>
            <button
              type="button"
              onClick={() => (user ? props.onOpenCreate('video') : props.onRequireAuth())}
              className="mt-6 px-5 py-2.5 rounded-full yt-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-md shadow-violet-500/25"
            >
              <Plus size={18} />
              <span>{user ? t(lang, 'addVideo') : t(lang, 'signIn')}</span>
            </button>
          </div>
        ) : (
          <div className="sm:px-4 space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={user?.id}
                onOpenProfile={props.onOpenProfile}
                onOpenComments={props.onOpenComments}
                onLike={props.onLike}
                onRepost={props.onRepost}
                onSave={props.onSave}
                onShare={props.onShare}
                onFollowAuthor={props.onFollowAuthor}
                onDelete={props.onDelete}
                onReport={props.onReport}
                onNotInterested={props.onNotInterested}
                onSearchTag={props.onSearchTag}
              />
            ))}
          </div>
        )}

        {/* Real "Одамони тавсияшаванда" strictly from PostgreSQL (hidden if empty) */}
        {recommended.length > 0 && (
          <section className="px-4 pt-2 pb-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                Одамони тавсияшаванда
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-3xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#0E0F18] px-3.5">
              {recommended.slice(0, 5).map((acc) => {
                const isFollowed = followedIds.has(acc.id);
                return (
                  <div key={acc.id} className="flex items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => props.onOpenProfile(acc.username)}
                      className="flex items-center gap-3 min-w-0 text-left"
                    >
                      <Avatar src={acc.avatarUrl} name={acc.fullName} size={42} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {acc.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-[#9398B0] truncate">
                          @{acc.username}
                          {acc.followersCount > 0 ? ` • ${formatCompact(acc.followersCount)} обуначӣ` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRecFollow(acc.id)}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                        isFollowed
                          ? 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white'
                          : 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-100'
                      }`}
                    >
                      {isFollowed ? 'Пайравӣ ✓' : 'Пайравӣ'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
