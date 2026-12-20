import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Bell,
  X,
  Hash,
  Play,
  Pause,
  Music2,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import type { MusicTrack, PostItem } from '../types';
import { authFetch } from '../lib/firebase';
import { Avatar } from '../components/Avatar';
import { FilterOverlay } from '../components/FilterOverlay';
import { formatTrackDuration } from '../utils/features';

export function SearchView({
  initialQuery = '',
  unreadNotifications = 0,
  onOpenNotifications,
  onOpenProfile,
  onSelectPost,
}: {
  initialQuery?: string;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
  onOpenProfile: (username: string) => void;
  onSelectPost: (post: PostItem) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<'all' | 'accounts' | 'music' | 'videos' | 'clips' | 'hashtags'>('all');
  const [loading, setLoading] = useState(false);
  const [musicLoading, setMusicLoading] = useState(false);
  const [accounts, setAccounts] = useState<Array<{ id: number; username: string; fullName: string; avatarUrl: string; bio: string; isVerified: boolean }>>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [tags, setTags] = useState<Array<{ id: number; name: string; postsCount: number }>>([]);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [musicNote, setMusicNote] = useState('');
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [failedMediaIds, setFailedMediaIds] = useState<Record<number, boolean>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (category === 'music') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      const apiCat = category === 'clips' || category === 'videos' ? category : 'all';
      const sort = query.trim() ? 'relevant' : 'viewed';
      authFetch(`/api/search?q=${encodeURIComponent(query)}&category=${apiCat}&sort=${sort}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          setAccounts(data.accounts ?? []);
          setPosts(data.posts ?? []);
          setTags(data.hashtags ?? []);
        })
        .catch(() => {
          if (!cancelled) {
            setAccounts([]);
            setPosts([]);
            setTags([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, category]);

  useEffect(() => {
    if (category !== 'music') {
      audioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setMusicLoading(true);
      fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          setTracks(Array.isArray(data.tracks) ? data.tracks : []);
          setMusicNote(data.note ?? '');
        })
        .catch(() => {
          if (!cancelled) setTracks([]);
        })
        .finally(() => {
          if (!cancelled) setMusicLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, category]);

  const toggleTrack = (track: MusicTrack) => {
    if (!track.previewUrl) return;
    const el = audioRef.current;
    if (!el) return;
    if (playingTrackId === track.id) {
      el.pause();
      setPlayingTrackId(null);
    } else {
      el.src = track.previewUrl;
      el.play().then(() => setPlayingTrackId(track.id)).catch(() => setPlayingTrackId(null));
    }
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div className="min-h-screen pb-24 lg:pb-10 bg-white dark:bg-[#07070D]">
      <audio ref={audioRef} onEnded={() => setPlayingTrackId(null)} className="hidden" />

      {/* Header matching Screenshot 5 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#090A12]/95 backdrop-blur-xl px-4 pt-3 pb-2.5 space-y-3 border-b border-slate-100 dark:border-white/[0.06]">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <span className="font-display text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Y<span className="text-violet-600">o</span>u<span className="bg-gradient-to-r from-violet-600 to-fuchsia-500 bg-clip-text text-transparent">Time</span>
          </span>
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Огоҳиномаҳо"
              className="relative h-10 w-10 rounded-full flex items-center justify-center text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <Bell size={22} strokeWidth={1.9} />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#090A12]" />
              )}
            </button>
          )}
        </div>

        {/* Violet-bordered rounded search bar matching Screenshot 5 */}
        <div className="max-w-3xl mx-auto relative">
          <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-700 dark:text-slate-300" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ҷустуҷӯ"
            aria-label="Ҷустуҷӯ"
            className="w-full min-h-[46px] pl-11 pr-11 rounded-2xl bg-slate-50/70 dark:bg-white/[0.06] border border-violet-300/80 dark:border-violet-500/40 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Тоза кардан"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-200 dark:bg-white/15 text-slate-600 dark:text-white flex items-center justify-center"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Category tabs appear when searching (or always accessible for Music!) */}
        {(hasQuery || category === 'music') && (
          <div className="max-w-3xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                ['all', 'Ҳама'],
                ['accounts', 'Аккаунтҳо'],
                ['music', 'Мусиқӣ'],
                ['videos', 'Видеоҳо'],
                ['clips', 'Clips'],
                ['hashtags', 'Ҳаштегҳо'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCategory(id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  category === id
                    ? 'yt-gradient-btn text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-[#C5C8DA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="max-w-3xl mx-auto pt-1">
        {/* AUDIO-ONLY Music Search Results */}
        {category === 'music' ? (
          <div className="px-4 pt-3 space-y-3">
            {musicNote && (
              <p className="text-[11px] text-slate-500 dark:text-[#9398B0]">{musicNote}</p>
            )}
            {musicLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 rounded-2xl bg-slate-100 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : tracks.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-[#9398B0]">
                Суруд ёфт нашуд. Номи дигарро ҷустуҷӯ кунед.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {tracks.map((track) => {
                  const isPlaying = playingTrackId === track.id;
                  return (
                    <div key={track.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {track.coverUrl ? (
                          <img
                            src={track.coverUrl}
                            alt={track.title}
                            className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-200"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-500/20 text-violet-600 flex items-center justify-center shrink-0">
                            <Music2 size={20} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {track.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#9398B0] truncate">
                            {track.artist}
                            {track.durationSec > 0 ? ` • ${formatTrackDuration(track.durationSec)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {track.previewUrl ? (
                          <button
                            type="button"
                            onClick={() => toggleTrack(track)}
                            aria-label={isPlaying ? 'Таваққуф' : 'Шунидан'}
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                              isPlaying
                                ? 'yt-gradient-btn text-white shadow-sm'
                                : 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            }`}
                          >
                            {isPlaying ? <Pause size={15} fill="white" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                          </button>
                        ) : track.externalUrl ? (
                          <a
                            href={track.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white flex items-center justify-center"
                          >
                            <ExternalLink size={15} />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : !hasQuery ? (
          /* Empty Query: Tight 3-col Explore Grid of most-viewed real content matching Screenshot 5 */
          loading ? (
            <div className="grid grid-cols-3 gap-0.5 pt-0.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                <div key={i} className="aspect-[3/4] bg-slate-100 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="py-20 text-center px-6 space-y-2 text-slate-500 dark:text-[#9398B0]">
              <p className="text-base font-semibold text-slate-900 dark:text-white">Ҳоло мавод нест</p>
              <p className="text-xs">Аввалин видеои воқеӣ пас аз нашр дар ин ҷо намудор мешавад.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-0.5 pt-0.5">
              {posts.map((p) => {
                const isVid = p.kind === 'video' || p.kind === 'clip' || /\.(mp4|webm|mov)$/i.test(p.mediaUrl);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPost(p)}
                    className="relative aspect-[3/4] overflow-hidden bg-slate-900 text-left group"
                  >
                    <FilterOverlay filterId={p.filterName} className="w-full h-full">
                      {p.mediaUrl && !failedMediaIds[p.id] ? (
                        isVid && /\.(mp4|webm|mov)$/i.test(p.mediaUrl) ? (
                          <video src={p.mediaUrl} muted preload="metadata" className="w-full h-full object-cover" />
                        ) : (
                          <img
                            src={p.mediaUrl}
                            alt={p.caption}
                            onError={() => setFailedMediaIds((prev) => ({ ...prev, [p.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-violet-900/80 to-slate-950 p-2 flex flex-col items-center justify-center gap-1.5 text-center text-[11px] text-white/90">
                          <Play size={18} className="text-white/60" />
                          <span className="line-clamp-3">{p.caption || p.hashtags.map((t) => `#${t}`).join(' ') || 'YouTime'}</span>
                        </div>
                      )}
                    </FilterOverlay>
                    {isVid && (
                      <div className="absolute bottom-1.5 right-1.5 rounded-md bg-black/60 backdrop-blur-sm px-1.5 py-0.5 flex items-center gap-1 text-[10px] font-semibold text-white tabular-nums">
                        <Play size={9} fill="white" />
                        <span>{p.durationSec > 0 ? formatTrackDuration(p.durationSec) : p.viewsCount}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )
        ) : loading ? (
          <div className="px-4 pt-4 grid grid-cols-3 gap-1">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="px-4 pt-4 space-y-6">
            {(category === 'all' || category === 'accounts') && accounts.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#9398B0]">
                  Аккаунтҳо
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onOpenProfile(acc.username)}
                      className="w-full flex items-center gap-3 py-2.5 text-left"
                    >
                      <Avatar src={acc.avatarUrl} name={acc.fullName} size={44} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {acc.fullName}
                          </span>
                          {acc.isVerified && <CheckCircle2 size={14} className="text-sky-500 shrink-0" />}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#9398B0] truncate">@{acc.username}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {(category === 'all' || category === 'hashtags') && tags.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#9398B0]">
                  Ҳаштегҳо
                </h2>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tg) => (
                    <button
                      key={tg.id}
                      type="button"
                      onClick={() => {
                        setQuery(tg.name);
                        setCategory('all');
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-white"
                    >
                      <Hash size={13} className="text-violet-600" />
                      <span>{tg.name}</span>
                      <span className="text-[10px] text-slate-400 tabular-nums">{tg.postsCount}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {(category === 'all' || category === 'videos' || category === 'clips') && posts.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#9398B0]">
                  Видеоҳо ва Clips
                </h2>
                <div className="grid grid-cols-3 gap-1">
                  {posts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPost(p)}
                      className="relative aspect-[3/4] rounded-lg overflow-hidden bg-slate-900"
                    >
                      <FilterOverlay filterId={p.filterName} className="w-full h-full">
                        {p.mediaUrl && !failedMediaIds[p.id] ? (
                          /\.(mp4|webm|mov)$/i.test(p.mediaUrl) ? (
                            <video src={p.mediaUrl} muted preload="metadata" className="w-full h-full object-cover" />
                          ) : (
                            <img
                              src={p.mediaUrl}
                              alt={p.caption}
                              onError={() => setFailedMediaIds((prev) => ({ ...prev, [p.id]: true }))}
                              className="w-full h-full object-cover"
                            />
                          )
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-violet-900 to-slate-950 p-2 flex flex-col items-center justify-center gap-1.5 text-[10px] text-white text-center">
                            <Play size={16} className="text-white/60" />
                            <span className="line-clamp-3">{p.caption || p.hashtags.map((t) => `#${t}`).join(' ') || 'YouTime'}</span>
                          </div>
                        )}
                      </FilterOverlay>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {accounts.length === 0 && posts.length === 0 && tags.length === 0 && (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-[#9398B0]">
                Натиҷа ёфт нашуд
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
