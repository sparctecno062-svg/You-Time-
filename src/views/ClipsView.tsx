import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Volume2,
  VolumeX,
  Search,
  Video,
  Plus,
  Clapperboard,
  Music2,
  Check,
  Play,
  Pause,
  Loader2,
  X,
  Calendar,
  Eye,
} from 'lucide-react';
import type { PostItem, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { FilterOverlay } from '../components/FilterOverlay';
import { formatTajikCompact } from '../utils/features';
import { STUDIO_EFFECTS } from '../utils/studio';
import { authFetch } from '../lib/firebase';

export function ClipsView({
  clips,
  user,
  onOpenCreate,
  onOpenSearch,
  onOpenProfile,
  onOpenComments,
  onLike,
  onRepost: _onRepost,
  onSave,
  onShare,
  onFollowAuthor,
  onRequireAuth,
  initialClipId = null,
}: {
  clips: PostItem[];
  user: UserProfile | null;
  onOpenCreate: () => void;
  onOpenSearch?: () => void;
  onOpenProfile: (username: string) => void;
  onOpenComments: (post: PostItem) => void;
  onLike: (post: PostItem) => void;
  onRepost: (post: PostItem) => void;
  onSave: (post: PostItem) => void;
  onShare: (post: PostItem) => void;
  onFollowAuthor: (authorId: number) => void;
  onRequireAuth: () => void;
  initialClipId?: number | null;
}) {
  const [muted, setMuted] = useState(true);
  const [mode, setMode] = useState<'forYou' | 'following'>('forYou');
  const [activeIndex, setActiveIndex] = useState(0);
  const [pausedMap, setPausedMap] = useState<Record<number, boolean>>({});
  const [bufferingId, setBufferingId] = useState<number | null>(null);
  const [flashIcon, setFlashIcon] = useState<'play' | 'pause' | null>(null);
  const [detailsClip, setDetailsClip] = useState<PostItem | null>(null);
  const [failedMediaIds, setFailedMediaIds] = useState<Record<number, boolean>>({});
  const [failedDiscIds, setFailedDiscIds] = useState<Record<number, boolean>>({});
  const [heartBurst, setHeartBurst] = useState<{ clipId: number; x: number; y: number; key: number } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const viewedIdsRef = useRef<Set<number>>(new Set());
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<number>(0);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeStartedAtRef = useRef<number>(Date.now());
  const activeClipIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const visibleClips =
    mode === 'following' ? clips.filter((c) => c.followingAuthor || c.authorId === user?.id) : clips;

  useEffect(() => {
    if (!initialClipId) {
      setActiveIndex(0);
      if (containerRef.current) containerRef.current.scrollTop = 0;
      return;
    }
    const idx = visibleClips.findIndex((c) => c.id === initialClipId);
    if (idx >= 0) {
      setActiveIndex(idx);
      requestAnimationFrame(() => {
        if (containerRef.current) {
          containerRef.current.scrollTop = idx * containerRef.current.clientHeight;
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, initialClipId]);

  useEffect(() => {
    const prevId = activeClipIdRef.current;
    const elapsedSec = Math.round((Date.now() - activeStartedAtRef.current) / 1000);
    if (prevId && elapsedSec > 0 && elapsedSec < 3 && !viewedIdsRef.current.has(prevId)) {
      authFetch(`/api/posts/${prevId}/view`, {
        method: 'POST',
        body: JSON.stringify({ watchSeconds: elapsedSec, completed: false, skipped: true }),
      }).catch(() => {});
    }

    const active = visibleClips[activeIndex];
    activeClipIdRef.current = active?.id ?? null;
    activeStartedAtRef.current = Date.now();

    // Auto-play active video and pause inactive ones for crisp performance
    visibleClips.forEach((c, idx) => {
      const v = videoRefs.current[c.id];
      if (!v) return;
      if (idx === activeIndex && !pausedMap[c.id]) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });

    if (!active || viewedIdsRef.current.has(active.id)) return;
    viewedIdsRef.current.add(active.id);
    const timer = setTimeout(() => {
      authFetch(`/api/posts/${active.id}/view`, {
        method: 'POST',
        body: JSON.stringify({
          watchSeconds: 5,
          completed: active.durationSec > 0 && active.durationSec <= 6,
          skipped: false,
          viewerGender: user?.gender || '',
          viewerAge: user?.birthYear ? new Date().getFullYear() - user.birthYear : undefined,
        }),
      }).catch(() => {});
    }, 3200);
    return () => clearTimeout(timer);
  }, [activeIndex, visibleClips, user?.gender, user?.birthYear, pausedMap]);

  // Synchronize external audio preview track with active clip
  useEffect(() => {
    const active = visibleClips[activeIndex];
    const el = audioRef.current;
    if (!el) return;
    const isPaused = active ? Boolean(pausedMap[active.id]) : true;
    if (active?.audioUrl && !muted && !isPaused) {
      if (el.src !== active.audioUrl) el.src = active.audioUrl;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [activeIndex, muted, visibleClips, pausedMap]);

  const togglePlayPause = (clip: PostItem) => {
    const v = videoRefs.current[clip.id];
    const willPause = !pausedMap[clip.id];
    setPausedMap((prev) => ({ ...prev, [clip.id]: willPause }));
    if (v) {
      if (willPause) v.pause();
      else v.play().catch(() => {});
    }
    setFlashIcon(willPause ? 'pause' : 'play');
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashIcon(null), 650);
  };

  const handleClipTap = (e: React.MouseEvent<HTMLElement>, clip: PostItem, isVideo: boolean) => {
    const now = Date.now();
    if (now - lastTapRef.current < 270) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = Math.max(12, Math.min(88, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(15, Math.min(85, ((e.clientY - rect.top) / rect.height) * 100));
      setHeartBurst({ clipId: clip.id, x, y, key: now });
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setHeartBurst(null), 820);
      if (!clip.likedByMe) onLike(clip);
      try {
        navigator.vibrate?.(12);
      } catch {
        // ignore unsupported devices
      }
      return;
    }
    lastTapRef.current = now;
    if (isVideo) {
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        togglePlayPause(clip);
      }, 240);
    }
  };

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < visibleClips.length) {
      setActiveIndex(idx);
    }
  };

  return (
    <div className="relative h-[calc(100vh-60px)] lg:h-screen w-full bg-[#07070D] overflow-hidden flex justify-center">
      <audio ref={audioRef} loop className="hidden" />

      {/* Overlaid Top Bar */}
      <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 pt-4 pb-6 bg-gradient-to-b from-black/60 via-black/20 to-transparent pointer-events-none">
        <div className="flex items-center gap-5 pointer-events-auto">
          <button
            type="button"
            onClick={() => setMode('following')}
            className={`text-[15px] font-semibold pb-1 transition-colors ${
              mode === 'following' ? 'text-white border-b-2 border-white' : 'text-white/70 hover:text-white'
            }`}
          >
            Обунаҳо
          </button>
          <button
            type="button"
            onClick={() => setMode('forYou')}
            className={`text-[15px] font-bold pb-1 transition-colors ${
              mode === 'forYou' ? 'text-white border-b-2 border-white' : 'text-white/70 hover:text-white'
            }`}
          >
            Барои шумо
          </button>
        </div>

        <div className="flex items-center gap-1 pointer-events-auto">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Фаъол кардани садо' : 'Хомӯш кардани садо'}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/15"
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Ҷустуҷӯ"
              className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/15"
            >
              <Search size={20} />
            </button>
          )}
          <button
            type="button"
            onClick={() => (user ? onOpenCreate() : onRequireAuth())}
            aria-label="Илова кардани Clip"
            className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/15"
          >
            <Video size={22} />
          </button>
        </div>
      </div>

      {visibleClips.length === 0 ? (
        <div className="h-full w-full max-w-md flex flex-col items-center justify-center text-center px-6 text-white">
          <div className="w-16 h-16 rounded-2xl yt-gradient-btn text-white flex items-center justify-center mb-4 shadow-lg shadow-violet-500/30">
            <Clapperboard size={32} />
          </div>
          <h2 className="text-xl font-bold">
            {mode === 'following' ? 'Ҳоло аз обунаҳо клип нест' : 'Ҳоло видео нест'}
          </h2>
          <p className="mt-2 text-sm text-white/70">
            Аввалин Clip-и воқеиро бо камера, филтрҳо ва мусиқӣ нашр кунед.
          </p>
          <button
            type="button"
            onClick={() => (user ? onOpenCreate() : onRequireAuth())}
            className="mt-6 px-5 py-2.5 rounded-full yt-gradient-btn text-white text-sm font-semibold flex items-center gap-2"
          >
            <Plus size={18} />
            <span>Сохтани Clip</span>
          </button>
        </div>
      ) : (
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="h-full w-full max-w-[460px] overflow-y-scroll snap-y snap-mandatory no-scrollbar"
        >
          {visibleClips.map((clip, idx) => {
            const isImageUrl = /\.(png|jpe?g|webp|gif|avif|bmp)(\?.*)?$/i.test(clip.mediaUrl);
            const isVideo =
              !isImageUrl &&
              (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(clip.mediaUrl) || clip.kind === 'clip' || clip.kind === 'video');
            const isActive = idx === activeIndex;
            const shouldPreload = idx >= activeIndex - 1 && idx <= activeIndex + 2;
            const isPaused = Boolean(pausedMap[clip.id]);
            const isBuffering = bufferingId === clip.id && !isPaused;
            const hasSeparateAudio = Boolean(clip.audioUrl);
            const activeEffect = STUDIO_EFFECTS.find((e) => e.id === clip.effectName);
            return (
              <section
                key={clip.id}
                onClick={(e) => handleClipTap(e, clip, isVideo)}
                className="relative h-full w-full snap-start snap-always bg-black flex items-center justify-center overflow-hidden cursor-pointer select-none"
              >
                <div className={`w-full h-full ${activeEffect?.className || ''}`}>
                  <FilterOverlay filterId={clip.filterName} className="w-full h-full">
                    {clip.mediaUrl && isVideo && !failedMediaIds[clip.id] ? (
                      <video
                        ref={(el) => {
                          videoRefs.current[clip.id] = el;
                        }}
                        src={clip.mediaUrl}
                        poster={clip.coverUrl || undefined}
                        preload={shouldPreload ? 'auto' : 'metadata'}
                        autoPlay={isActive && !isPaused}
                        loop
                        muted={muted || hasSeparateAudio || clip.origVolume === 0}
                        playsInline
                        onWaiting={() => setBufferingId(clip.id)}
                        onPlaying={() => setBufferingId((curr) => (curr === clip.id ? null : curr))}
                        onCanPlay={() => setBufferingId((curr) => (curr === clip.id ? null : curr))}
                        onError={() => {
                          setBufferingId((curr) => (curr === clip.id ? null : curr));
                          setFailedMediaIds((prev) => ({ ...prev, [clip.id]: true }));
                        }}
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          if (clip.speedRate) v.playbackRate = Math.max(0.5, Math.min(2, clip.speedRate));
                          v.volume = Math.max(0, Math.min(1, (clip.origVolume ?? 100) / 100));
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : clip.mediaUrl && !failedMediaIds[clip.id] ? (
                      <img
                        src={clip.mediaUrl}
                        alt={clip.caption}
                        onError={() => setFailedMediaIds((prev) => ({ ...prev, [clip.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-violet-950 via-[#0C0D16] to-fuchsia-950 flex flex-col items-center justify-center gap-3 p-8 text-center">
                        <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center text-white/80">
                          <Play size={22} />
                        </div>
                        <p className="text-lg font-medium text-white leading-relaxed">{clip.caption || 'Клипи YouTime'}</p>
                      </div>
                    )}
                  </FilterOverlay>
                </div>

                {/* Centered Buffering Spinner */}
                {isActive && isBuffering && (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 backdrop-blur-md">
                      <Loader2 className="h-7 w-7 animate-spin text-white" />
                    </div>
                  </div>
                )}

                {/* Centered Pause / Play Indicator */}
                {isActive && isVideo && (isPaused || flashIcon) && !isBuffering && (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-opacity duration-200 ${
                        isPaused ? 'opacity-100' : 'opacity-90'
                      }`}
                    >
                      {isPaused ? (
                        <Pause className="h-8 w-8 fill-white" />
                      ) : (
                        <Play className="ml-1 h-8 w-8 fill-white" />
                      )}
                    </div>
                  </div>
                )}

                {heartBurst && heartBurst.clipId === clip.id && (
                  <div
                    key={heartBurst.key}
                    style={{ left: `${heartBurst.x}%`, top: `${heartBurst.y}%` }}
                    className="pointer-events-none absolute z-30 animate-yt-heart-burst drop-shadow-[0_8px_28px_rgba(244,63,94,0.7)]"
                    aria-hidden="true"
                  >
                    <Heart size={96} className="text-rose-500 fill-rose-500" />
                  </div>
                )}

                {/* Text Overlays */}
                {Array.isArray(clip.textOverlays) &&
                  clip.textOverlays.map((ov) => (
                    <div
                      key={ov.id}
                      style={{
                        left: `${ov.x}%`,
                        top: `${ov.y}%`,
                        transform: 'translate(-50%, -50%)',
                        fontFamily: ov.font,
                        color: ov.color,
                        backgroundColor: ov.bg,
                        fontSize: `${Math.max(14, Math.round(ov.size * 0.85))}px`,
                      }}
                      className="pointer-events-none absolute px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shadow-md"
                    >
                      {ov.text}
                    </div>
                  ))}

                {/* Stickers */}
                {Array.isArray(clip.stickers) &&
                  clip.stickers.map((st) => {
                    const isUrl = st.content.startsWith('http') || st.content.startsWith('data:image/');
                    const isBadge = !isUrl && st.content.length > 3 && !/^[\p{Emoji}\s]+$/u.test(st.content);
                    return (
                      <div
                        key={st.id}
                        style={{
                          left: `${st.x}%`,
                          top: `${st.y}%`,
                          transform: `translate(-50%, -50%) rotate(${st.rotate || 0}deg)`,
                          fontSize: isBadge
                            ? `${Math.max(11, Math.round(st.size * 0.45))}px`
                            : `${Math.round(st.size * 0.85)}px`,
                        }}
                        className={`pointer-events-none absolute leading-none ${
                          isBadge
                            ? 'px-2.5 py-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white font-black shadow'
                            : ''
                        }`}
                      >
                        {isUrl ? (
                          <img src={st.content} alt="" style={{ width: st.size, height: st.size }} className="object-contain" />
                        ) : (
                          st.content
                        )}
                      </div>
                    );
                  })}

                {/* Bottom scrim */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

                {/* Bottom-left Author Info (tapping caption opens full details sheet!) */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-5 left-4 right-20 z-20 text-white space-y-2"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(clip.author.username)}
                      className="flex items-center gap-2 text-left"
                    >
                      {clip.author.hasActiveStory ? (
                        <div className="p-[2px] rounded-full yt-story-ring">
                          <Avatar src={clip.author.avatarUrl} name={clip.author.fullName} size={36} />
                        </div>
                      ) : (
                        <Avatar src={clip.author.avatarUrl} name={clip.author.fullName} size={38} />
                      )}
                      <span className="text-[15px] font-bold drop-shadow">@{clip.author.username}</span>
                    </button>
                    {user?.id !== clip.authorId && (
                      <button
                        type="button"
                        onClick={() => onFollowAuthor(clip.authorId)}
                        className={`px-3.5 py-1 rounded-full text-xs font-bold transition-colors ${
                          clip.followingAuthor
                            ? 'bg-white/25 text-white backdrop-blur-sm flex items-center gap-1'
                            : 'bg-white text-slate-950 hover:bg-slate-100'
                        }`}
                      >
                        {clip.followingAuthor ? (
                          <>
                            <Check size={12} /> Пайравӣ
                          </>
                        ) : (
                          'Пайравӣ'
                        )}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailsClip(clip)}
                    className="block w-full text-left"
                  >
                    {clip.caption && (
                      <p className="text-[13.5px] text-white/95 line-clamp-2 leading-snug drop-shadow hover:underline">
                        {clip.caption}
                      </p>
                    )}
                    {clip.hashtags.length > 0 && (
                      <p className="text-xs font-semibold text-violet-200/95 line-clamp-1 mt-0.5">
                        {clip.hashtags.map((h) => `#${h}`).join(' ')}
                      </p>
                    )}
                  </button>

                  <div className="flex items-center gap-2 text-xs text-white/90 pt-0.5">
                    <Music2 size={13} className="shrink-0" />
                    <span className="truncate">
                      {clip.audioTitle || `original sound - ${clip.author.username}`}
                    </span>
                    <div className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                      <span className="w-[2.5px] rounded-full bg-violet-400 yt-eq-1" />
                      <span className="w-[2.5px] rounded-full bg-fuchsia-400 yt-eq-2" />
                      <span className="w-[2.5px] rounded-full bg-violet-300 yt-eq-3" />
                    </div>
                  </div>
                </div>

                {/* Right Vertical Action Rail */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-3 bottom-5 z-20 flex flex-col items-center gap-4 text-white"
                >
                  <button
                    type="button"
                    onClick={() => onLike(clip)}
                    className="flex flex-col items-center gap-1 drop-shadow"
                  >
                    <Heart
                      size={29}
                      fill={clip.likedByMe ? '#F43F5E' : 'white'}
                      className={clip.likedByMe ? 'text-rose-500' : 'text-white'}
                    />
                    <span className="text-[10px] font-semibold tabular-nums text-center max-w-[60px] leading-tight">
                      {clip.hideLikes ? 'Пӯшида' : formatTajikCompact(clip.likesCount)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenComments(clip)}
                    className="flex flex-col items-center gap-1 drop-shadow"
                  >
                    <MessageCircle size={27} fill="white" className="text-white" />
                    <span className="text-[11px] font-semibold tabular-nums">
                      {formatTajikCompact(clip.commentsCount)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onShare(clip)}
                    className="flex flex-col items-center gap-1 drop-shadow"
                  >
                    <Send size={25} fill="white" className="text-white" />
                    {!clip.hideShares && (
                      <span className="text-[11px] font-semibold tabular-nums">
                        {formatTajikCompact(clip.sharesCount)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSave(clip)}
                    className="flex flex-col items-center gap-1 drop-shadow"
                  >
                    <Bookmark
                      size={26}
                      fill={clip.savedByMe ? '#A855F7' : 'white'}
                      className={clip.savedByMe ? 'text-violet-400' : 'text-white'}
                    />
                    <span className="text-[11px] font-semibold tabular-nums">
                      {formatTajikCompact(clip.savesCount)}
                    </span>
                  </button>

                  {/* Spinning audio disc thumbnail */}
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label="Садо"
                    className="relative mt-1"
                  >
                    <div
                      className={`w-11 h-11 rounded-full border-2 border-white/80 overflow-hidden bg-slate-900 ${
                        isActive && !muted && !isPaused ? 'animate-yt-spin' : ''
                      }`}
                    >
                      {(clip.audioCoverUrl || clip.author.avatarUrl) && !failedDiscIds[clip.id] ? (
                        <img
                          src={clip.audioCoverUrl || clip.author.avatarUrl}
                          alt="Мусиқӣ"
                          onError={() => setFailedDiscIds((prev) => ({ ...prev, [clip.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full yt-gradient-btn flex items-center justify-center">
                          <Music2 size={16} className="text-white" />
                        </div>
                      )}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-black/85 border border-white/40 flex items-center justify-center">
                      <Music2 size={9} className="text-white" />
                    </span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Video Details Bottom Sheet (opened by clicking caption/description) */}
      {detailsClip && (
        <div
          onClick={() => setDetailsClip(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-white/10 bg-[#11121F] p-5 text-white shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar src={detailsClip.author.avatarUrl} name={detailsClip.author.fullName} size={38} />
                <div>
                  <p className="text-sm font-bold">{detailsClip.author.fullName}</p>
                  <p className="text-xs text-white/60">@{detailsClip.author.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsClip(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            {detailsClip.caption && (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/90">
                {detailsClip.caption}
              </p>
            )}

            {detailsClip.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {detailsClip.hashtags.map((h) => (
                  <span
                    key={h}
                    className="rounded-full bg-violet-500/20 px-2.5 py-1 text-xs font-semibold text-violet-300"
                  >
                    #{h}
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white/5 p-3 text-center">
              <div>
                <p className="text-sm font-extrabold tabular-nums">{detailsClip.viewsCount.toLocaleString()}</p>
                <p className="text-[10px] text-white/60 flex items-center justify-center gap-0.5"><Eye size={10} /> Тамошо</p>
              </div>
              <div>
                <p className="text-sm font-extrabold tabular-nums">
                  {detailsClip.hideLikes ? 'Пӯшида' : detailsClip.likesCount.toLocaleString()}
                </p>
                <p className="text-[10px] text-white/60">Лайкҳо</p>
              </div>
              <div>
                <p className="text-sm font-extrabold tabular-nums">{detailsClip.commentsCount.toLocaleString()}</p>
                <p className="text-[10px] text-white/60">Шарҳҳо</p>
              </div>
              <div>
                <p className="text-sm font-extrabold tabular-nums">{detailsClip.savesCount.toLocaleString()}</p>
                <p className="text-[10px] text-white/60">Захира</p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-white/70">
              <div className="flex items-center gap-2">
                <Calendar size={13} className="text-violet-400" />
                <span>
                  Нашр шуд:{' '}
                  {new Date(detailsClip.createdAt).toLocaleString('tg-TJ', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Music2 size={13} className="text-fuchsia-400" />
                <span className="truncate">
                  {detailsClip.audioTitle || `original sound - ${detailsClip.author.username}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
