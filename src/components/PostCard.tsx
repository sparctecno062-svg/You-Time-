import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Trash2,
  Flag,
  EyeOff,
  Eye,
  Play,
  Pause,
  Music2,
  Repeat2,
} from 'lucide-react';
import type { PostItem } from '../types';
import { Avatar } from './Avatar';
import { FilterOverlay } from './FilterOverlay';
import { formatCompact, formatRelativeTime } from '../utils/analytics';
import { formatTrackDuration } from '../utils/features';
import { STUDIO_EFFECTS } from '../utils/studio';

function BlueVerified() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" className="shrink-0" aria-label="Тасдиқшуда">
      <path
        fill="#3B82F6"
        d="M12 2l2.6 2.2 3.4-.3 1.1 3.2 2.9 1.7-.9 3.3.9 3.3-2.9 1.7-1.1 3.2-3.4-.3L12 22l-2.6-2.2-3.4.3-1.1-3.2-2.9-1.7.9-3.3-.9-3.3 2.9-1.7 1.1-3.2 3.4.3L12 2z"
      />
      <path fill="#fff" d="M10.5 15.6l-3-3 1.4-1.4 1.6 1.6 4.6-4.6 1.4 1.4-6 6z" />
    </svg>
  );
}

interface PostCardProps {
  post: PostItem;
  currentUserId?: number;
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
}

export function PostCard({
  post,
  currentUserId,
  onOpenProfile,
  onOpenComments,
  onLike,
  onRepost,
  onSave,
  onShare,
  onFollowAuthor,
  onDelete,
  onReport,
  onNotInterested,
  onSearchTag,
}: PostCardProps) {
  const [muted, setMuted] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [heartBurst, setHeartBurst] = useState<{ x: number; y: number; key: number } | null>(null);
  const [heartPopKey, setHeartPopKey] = useState(0);
  const lastTapRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isImageUrl = /\.(png|jpe?g|webp|gif|avif|bmp)(\?.*)?$/i.test(post.mediaUrl);
  const isVideo =
    !isImageUrl &&
    (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(post.mediaUrl) || post.kind === 'clip' || post.kind === 'video');
  const isOwner = currentUserId === post.authorId;
  const activeEffect = STUDIO_EFFECTS.find((e) => e.id === post.effectName);
  const voiceRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, (post.musicVolume ?? 100) / 100));
    if (audioPlaying) {
      el.play().catch(() => setAudioPlaying(false));
    } else {
      el.pause();
    }
  }, [audioPlaying, post.musicVolume]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (post.speedRate && Number.isFinite(post.speedRate)) {
      v.playbackRate = Math.max(0.5, Math.min(2, post.speedRate));
    }
    const vol = Math.max(0, Math.min(1, (post.origVolume ?? 100) / 100));
    v.volume = vol;
    if (voiceRef.current) {
      voiceRef.current.volume = Math.max(0, Math.min(1, (post.voiceVolume ?? 100) / 100));
    }
  }, [post.speedRate, post.origVolume, post.voiceVolume]);

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setVideoPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setVideoPlaying(false);
    }
  };

  const triggerHeartBurst = (clientX: number, clientY: number, rect: DOMRect) => {
    const x = Math.max(12, Math.min(88, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(12, Math.min(88, ((clientY - rect.top) / rect.height) * 100));
    setHeartBurst({ x, y, key: Date.now() });
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => setHeartBurst(null), 820);
    if (!post.likedByMe) {
      onLike(post);
      setHeartPopKey((k) => k + 1);
    }
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore unsupported devices
    }
  };

  const handleMediaTap = (e: React.MouseEvent<HTMLElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    if (now - lastTapRef.current < 270) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      triggerHeartBurst(e.clientX, e.clientY, rect);
      return;
    }
    lastTapRef.current = now;
    if (isVideo) {
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        toggleVideoPlay();
      }, 240);
    }
  };

  return (
    <article className="bg-white dark:bg-[#0E0F18] border-b border-slate-100 dark:border-white/[0.06] sm:border sm:border-slate-200/80 sm:dark:border-white/[0.08] sm:rounded-3xl overflow-hidden transition-colors">
      {/* Header matching Screenshot 3 */}
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => onOpenProfile(post.author.username)}
          className="flex items-center gap-3 text-left min-w-0"
        >
          {post.author.hasActiveStory ? (
            <div className="p-[2px] rounded-full yt-story-ring shrink-0">
              <div className="p-[1.5px] rounded-full bg-white dark:bg-[#0E0F18]">
                <Avatar src={post.author.avatarUrl} name={post.author.fullName} size={38} />
              </div>
            </div>
          ) : (
            <Avatar src={post.author.avatarUrl} name={post.author.fullName} size={40} className="shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[14px] font-bold text-slate-900 dark:text-white truncate">
                {post.author.fullName}
              </span>
              {post.author.isVerified && <BlueVerified />}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#9398B0]">
              {post.location ? (
                <>
                  <span className="truncate">{post.location}</span>
                  <span aria-hidden="true">•</span>
                </>
              ) : null}
              <span className="whitespace-nowrap">{formatRelativeTime(post.createdAt)}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Имконоти пост"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-slate-600 dark:text-[#9398B0] hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-48 z-20 rounded-2xl bg-white dark:bg-[#151726] border border-slate-200 dark:border-white/10 shadow-xl py-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRepost(post);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 dark:text-[#E2E4F0] hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Repeat2 size={15} />
                  <span>{post.repostedByMe ? 'Бекор кардани репост' : 'Репост кардан'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNotInterested(post);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 dark:text-[#E2E4F0] hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <EyeOff size={15} />
                  <span>Шавқовар нест</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport(post);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-amber-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Flag size={15} />
                  <span>Гузориш додан</span>
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(post);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    <Trash2 size={15} />
                    <span>Нест кардан</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!isOwner && onFollowAuthor && (
            <button
              type="button"
              onClick={() => onFollowAuthor(post.authorId)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                post.followingAuthor
                  ? 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white'
                  : 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/30 hover:bg-violet-100'
              }`}
            >
              {post.followingAuthor ? 'Пайравӣ ✓' : '+ Пайравӣ'}
            </button>
          )}
        </div>
      </div>

      {/* Rounded Media matching Screenshot 3 */}
      {post.mediaUrl && (
        <div className="px-3.5">
          {mediaFailed ? (
            <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-violet-950 via-[#121324] to-fuchsia-950 px-6 text-center text-white">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
                <Play size={20} className="text-white/75" />
              </span>
              <p className="text-xs font-semibold text-white/90">
                {isVideo ? 'Видео ҳоло дастрас нест' : 'Тасвир ҳоло дастрас нест'}
              </p>
              <p className="max-w-[260px] text-[11px] text-white/55">
                Ин файли қаблӣ пас аз навсозии сервер дастнорас шудааст. Нашрҳои нав доимӣ захира мешаванд.
              </p>
            </div>
          ) : (
          <div
            onClick={handleMediaTap}
            className="relative rounded-2xl overflow-hidden bg-black select-none"
          >
            {post.voiceUrl && <audio ref={voiceRef} src={post.voiceUrl} loop className="hidden" />}
            <div className={`w-full h-full ${activeEffect?.className || ''}`}>
              <FilterOverlay
                filterId={post.filterName}
                className={post.kind === 'clip' ? 'aspect-[4/5] max-h-[540px] w-full' : 'aspect-video w-full'}
              >
                {isVideo ? (
                  <video
                    ref={videoRef}
                    src={post.mediaUrl}
                    poster={post.coverUrl || undefined}
                    playsInline
                    muted={muted || post.origVolume === 0}
                    loop
                    preload="metadata"
                    onPlay={() => {
                      setVideoPlaying(true);
                      if (voiceRef.current && !muted) voiceRef.current.play().catch(() => {});
                    }}
                    onPause={() => {
                      setVideoPlaying(false);
                      voiceRef.current?.pause();
                    }}
                    onError={() => setMediaFailed(true)}
                    className="w-full h-full object-cover cursor-pointer"
                  />
                ) : (
                  <img
                    src={post.mediaUrl}
                    alt={post.caption || post.author.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setMediaFailed(true)}
                    className="w-full h-full object-cover cursor-pointer"
                  />
                )}
              </FilterOverlay>
            </div>

            {heartBurst && (
              <div
                key={heartBurst.key}
                style={{ left: `${heartBurst.x}%`, top: `${heartBurst.y}%` }}
                className="pointer-events-none absolute z-30 animate-yt-heart-burst drop-shadow-[0_8px_24px_rgba(244,63,94,0.6)]"
                aria-hidden="true"
              >
                <Heart size={86} className="text-rose-500 fill-rose-500" />
              </div>
            )}

            {/* Text Overlays from Video Studio */}
            {Array.isArray(post.textOverlays) && post.textOverlays.map((ov) => (
              <div
                key={ov.id}
                style={{
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  transform: 'translate(-50%, -50%)',
                  fontFamily: ov.font,
                  color: ov.color,
                  backgroundColor: ov.bg,
                  fontSize: `${Math.max(13, Math.round(ov.size * 0.78))}px`,
                }}
                className="pointer-events-none absolute px-2 py-0.5 rounded-lg font-bold whitespace-nowrap shadow"
              >
                {ov.text}
              </div>
            ))}

            {/* Stickers from Video Studio */}
            {Array.isArray(post.stickers) && post.stickers.map((st) => {
              const isBadge = /[A-Za-z]/.test(st.content);
              return (
                <div
                  key={st.id}
                  style={{
                    left: `${st.x}%`,
                    top: `${st.y}%`,
                    transform: `translate(-50%, -50%) rotate(${st.rotate || 0}deg)`,
                    fontSize: isBadge ? `${Math.max(11, Math.round(st.size * 0.32))}px` : `${Math.round(st.size * 0.8)}px`,
                  }}
                  className={`pointer-events-none absolute leading-none ${
                    isBadge ? 'px-2 py-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white font-black shadow' : ''
                  }`}
                >
                  {st.content}
                </div>
              );
            })}

            {/* Top-left "▶ Барои шумо" pill badge + moderation pending badge */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1.5 rounded-full bg-black/45 backdrop-blur-md px-2.5 py-1 text-[11px] font-medium text-white">
                <span className="w-4 h-4 rounded-md bg-violet-600 flex items-center justify-center">
                  <Play size={9} fill="white" className="text-white ml-0.5" />
                </span>
                <span>{post.kind === 'clip' ? 'Клипҳо' : 'Барои шумо'}</span>
              </div>
              {post.moderationStatus === 'pending' && isOwner && (
                <span className="rounded-full bg-amber-500/90 px-2.5 py-1 text-[10px] font-bold text-black">
                  Дар санҷиши AI...
                </span>
              )}
            </div>

            {/* Top-right mute button */}
            {isVideo && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted((m) => !m);
                }}
                aria-label={muted ? 'Фаъол кардани садо' : 'Хомӯш кардани садо'}
                className="absolute top-3 right-3 h-8 w-8 flex items-center justify-center rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/70"
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            )}

            {/* Center play circle overlay when video paused */}
            {isVideo && !videoPlaying && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleVideoPlay();
                }}
                aria-label="Пахши видео"
                className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/40 backdrop-blur-sm border border-white/50 text-white flex items-center justify-center hover:scale-105 transition-transform"
              >
                <Play size={24} fill="white" className="ml-0.5" />
              </button>
            )}

            {/* Bottom-left views badge & bottom-right duration */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/55 backdrop-blur-sm px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
              <Eye size={12} />
              <span>{formatCompact(post.viewsCount)}</span>
            </div>
            {isVideo && post.durationSec > 0 && (
              <div className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/55 backdrop-blur-sm px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                {formatTrackDuration(post.durationSec)}
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Action Row matching Screenshot 3 */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              onLike(post);
              setHeartPopKey((k) => k + 1);
              try {
                navigator.vibrate?.(10);
              } catch {
                // ignore
              }
            }}
            aria-label={post.hideLikes ? 'Лайк' : `Лайк (${post.likesCount})`}
            className={`flex flex-col items-start transition-colors ${
              post.likedByMe ? 'text-rose-500' : 'text-slate-800 dark:text-[#E2E4F0] hover:text-rose-500'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums">
              <Heart
                key={heartPopKey}
                size={22}
                fill={post.likedByMe ? 'currentColor' : 'none'}
                className={heartPopKey > 0 ? 'animate-yt-heart-pop' : ''}
              />
              {!post.hideLikes && <span>{formatCompact(post.likesCount)}</span>}
            </span>
            {post.hideLikes && (
              <span className="text-[10px] font-medium text-slate-500 dark:text-[#9398B0] leading-tight">
                Шумораи лайкҳо пӯшида
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            aria-label={`Шарҳ (${post.commentsCount})`}
            className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums text-slate-800 dark:text-[#E2E4F0] hover:text-violet-600 transition-colors"
          >
            <MessageCircle size={22} />
            <span>{formatCompact(post.commentsCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(post)}
            aria-label={post.hideShares ? 'Фиристодан' : `Фиристодан (${post.sharesCount})`}
            className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums text-slate-800 dark:text-[#E2E4F0] hover:text-violet-600 transition-colors"
          >
            <Send size={20} />
            {!post.hideShares && <span>{formatCompact(post.sharesCount)}</span>}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSave(post)}
          aria-label={`Нигоҳдорӣ (${post.savesCount})`}
          className={`transition-colors ${
            post.savedByMe ? 'text-violet-600 dark:text-violet-400' : 'text-slate-800 dark:text-[#E2E4F0] hover:text-violet-600'
          }`}
        >
          <Bookmark size={22} fill={post.savedByMe ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Caption & Hashtags */}
      {(post.caption || post.hashtags.length > 0) && (
        <div className="px-4 pb-2.5 text-[13.5px] leading-relaxed text-slate-900 dark:text-[#ECEEF8]">
          {post.caption && <p className="whitespace-pre-wrap break-words">{post.caption}</p>}
          {post.hashtags.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-medium text-violet-600 dark:text-violet-400">
              {post.hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSearchTag(tag)}
                  className="hover:underline"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Audio Strip matching Screenshot 3 */}
      {(post.audioTitle || post.audioUrl) && (
        <div className="px-4 pb-3.5">
          {post.audioUrl && (
            <audio
              ref={audioRef}
              src={post.audioUrl}
              loop
              onEnded={() => setAudioPlaying(false)}
              className="hidden"
            />
          )}
          <div className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] px-2.5 py-2 border border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-2.5 min-w-0">
              {post.audioCoverUrl ? (
                <img
                  src={post.audioCoverUrl}
                  alt={post.audioTitle}
                  className="w-7 h-7 rounded-lg object-cover shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-lg bg-violet-100 dark:bg-violet-500/20 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Music2 size={14} />
                </span>
              )}
              <span className="text-xs font-medium text-slate-700 dark:text-[#C5C8DA] truncate">
                ♪ {post.audioTitle || `Садои аслӣ — ${post.author.fullName}`}
              </span>
            </div>

            {post.audioUrl ? (
              <button
                type="button"
                onClick={() => setAudioPlaying((p) => !p)}
                aria-label={audioPlaying ? 'Таваққуфи мусиқӣ' : 'Шунидани мусиқӣ'}
                className="w-7 h-7 rounded-full bg-violet-600 text-white flex items-center justify-center shrink-0"
              >
                {audioPlaying ? <Pause size={12} fill="white" /> : <Play size={12} fill="white" className="ml-0.5" />}
              </button>
            ) : (
              <div className="flex items-end gap-[2px] h-3.5 pr-1 shrink-0" aria-hidden="true">
                <span className="w-[3px] rounded-full bg-violet-500 yt-eq-1" />
                <span className="w-[3px] rounded-full bg-fuchsia-500 yt-eq-2" />
                <span className="w-[3px] rounded-full bg-violet-600 yt-eq-3" />
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
