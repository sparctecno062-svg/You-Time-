import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Undo2,
  Redo2,
  Upload,
  Play,
  Pause,
  Volume2,
  VolumeX,
  MoreVertical,
  Maximize2,
  Scissors,
  Gauge,
  Layers,
  Copy,
  Trash2,
  Music2,
  Type,
  Smile,
  Sparkles,
  SlidersHorizontal,
  Crop,
  Mic,
  Square,
  Search,
  X,
  Check,
  MapPin,
  UserPlus,
  Users,
  Heart,
  MessageSquare,
  Share2,
  Eye,
  Download,
  FileText,
  Send,
  Image as ImageIcon,
  RotateCw,
  Plus,
  ShieldCheck,
  Loader2,
  Edit3,
  History,
} from 'lucide-react';
import type { GifItem, MusicTrack, StickerItem, TextOverlayItem } from '../types';
import { CAMERA_FILTERS, FILTER_CATEGORIES, type FilterCategory } from '../utils/filters';
import {
  EFFECT_CATEGORIES,
  STICKER_ANIMATIONS,
  STICKER_CATEGORIES,
  STUDIO_EFFECTS,
  STUDIO_FONTS,
} from '../utils/studio';
import { formatTrackDuration } from '../utils/features';
import { FilterOverlay } from './FilterOverlay';

export interface StudioPublishPayload {
  mode: 'clip' | 'video' | 'image' | 'story';
  previewDataUrl: string;
  previewType: 'image' | 'video';
  coverDataUrl: string;
  moderationFrameDataUrls: string[];
  voiceDataUrl: string;
  caption: string;
  hashtagsText: string;
  filterName: string;
  effectName: string;
  speedRate: number;
  trimStartSec: number;
  trimEndSec: number;
  durationSec: number;
  origVolume: number;
  musicVolume: number;
  voiceVolume: number;
  audioTitle: string;
  audioUrl: string;
  audioCoverUrl: string;
  location: string;
  quality: '360p' | '480p' | '720p' | '1080p';
  audience: 'public' | 'followers' | 'private';
  commentsEnabled: boolean;
  hideLikes: boolean;
  hideShares: boolean;
  isTrialReel: boolean;
  saveToDevice: boolean;
  shareToStory: boolean;
  textOverlays: TextOverlayItem[];
  stickers: StickerItem[];
}

type StudioDock = 'edit' | 'audio' | 'text' | 'stickers' | 'effects' | 'filters' | 'format';

interface ExtendedSticker extends StickerItem {
  anim?: 'none' | 'bounce' | 'spin' | 'shake' | 'pulse';
}

const TEXT_COLORS = ['#FFFFFF', '#0D0F1A', '#A855F7', '#EC4899', '#F59E0B', '#10B981', '#38BDF8', '#F43F5E'];
const TEXT_BGS = ['transparent', 'rgba(0,0,0,0.65)', '#7C3AED', '#EC4899', '#FFFFFF', '#F59E0B'];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const FORMAT_OPTIONS: Array<{ id: '9:16' | '1:1' | '16:9'; label: string; cls: string }> = [
  { id: '9:16', label: '9:16 (Клип)', cls: 'aspect-[9/16]' },
  { id: '1:1', label: '1:1 (Квадрат)', cls: 'aspect-square' },
  { id: '16:9', label: '16:9 (Видео)', cls: 'aspect-video' },
];
const QUICK_HASHTAGS = ['#тренд', '#видео', '#табиат', '#YouTime', '#Тоҷикистон', '#Душанбе'];

const EFFECT_CAT_MAP: Record<string, string> = {
  glitch: 'motion',
  vhs: 'retro',
  zoom_pulse: 'motion',
  shake: 'motion',
  flash: 'light',
  neon_glow: 'light',
  rainbow: 'color',
  cinema: 'video',
  vignette: 'video',
  dreamy: 'light',
  rgb_split: 'motion',
  mirror: 'video',
  vintage: 'retro',
  gold_glow: 'light',
  cyber: 'color',
  sparkle: 'light',
  freeze_bw: 'color',
  warm_sun: 'color',
  ice_blue: 'color',
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Extracts evenly-spaced real JPEG frames from a local video data/object URL.
 * Used both for the Cover strip on the publish screen AND strict fail-closed AI safety moderation.
 */
async function extractVideoFrames(videoSrc: string, ratios: number[]): Promise<string[]> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.crossOrigin = 'anonymous';
    vid.preload = 'auto';
    const frames: string[] = [];
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        vid.src = '';
        vid.load();
      } catch {
        // ignore
      }
      resolve(frames);
    };

    const timeout = setTimeout(finish, 12000);

    vid.onerror = () => {
      clearTimeout(timeout);
      finish();
    };

    vid.onloadedmetadata = async () => {
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 1;
      const vw = vid.videoWidth || 480;
      const vh = vid.videoHeight || 640;
      const maxW = 480;
      const scale = Math.min(1, maxW / vw);
      const cw = Math.max(1, Math.round(vw * scale));
      const ch = Math.max(1, Math.round(vh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        clearTimeout(timeout);
        finish();
        return;
      }

      for (const r of ratios) {
        const targetTime = Math.max(0.05, Math.min(Math.max(0.1, dur - 0.1), dur * r));
        await new Promise<void>((resSeek) => {
          const onSeeked = () => {
            vid.removeEventListener('seeked', onSeeked);
            try {
              ctx.drawImage(vid, 0, 0, cw, ch);
              frames.push(canvas.toDataURL('image/jpeg', 0.72));
            } catch {
              // ignore tainted canvas
            }
            resSeek();
          };
          vid.addEventListener('seeked', onSeeked);
          try {
            vid.currentTime = targetTime;
          } catch {
            vid.removeEventListener('seeked', onSeeked);
            resSeek();
          }
          setTimeout(() => {
            vid.removeEventListener('seeked', onSeeked);
            resSeek();
          }, 2200);
        });
      }
      clearTimeout(timeout);
      finish();
    };

    vid.src = videoSrc;
  });
}

function isUrlSticker(content: string): boolean {
  return content.startsWith('http://') || content.startsWith('https://') || content.startsWith('data:image/');
}

function isTextBadgeSticker(content: string): boolean {
  return !isUrlSticker(content) && content.length > 3 && !/^[\p{Emoji}\s]+$/u.test(content);
}

const WAVE_BARS = [24, 52, 78, 40, 88, 60, 32, 92, 66, 44, 72, 50, 96, 62, 36, 84, 54, 42, 76, 58, 90, 48, 30, 70, 86, 46, 64, 38, 82, 56, 40, 74];

export function VideoStudioModal({
  mode,
  previewDataUrl,
  previewType,
  initialFilterId = 'normal',
  onBack,
  onStartUpload,
  onNotify,
}: {
  mode: 'clip' | 'video' | 'image' | 'story';
  previewDataUrl: string;
  previewType: 'image' | 'video';
  initialFilterId?: string;
  onBack: () => void;
  onStartUpload: (payload: StudioPublishPayload) => void;
  onNotify: (msg: string) => void;
}) {
  const [step, setStep] = useState<'edit' | 'publish'>('edit');
  const [activeSheet, setActiveSheet] = useState<StudioDock | null>(null);
  const [dock, setDock] = useState<StudioDock>('edit');

  // Visual studio state
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '1:1' | '16:9'>(
    mode === 'video' ? '16:9' : '9:16',
  );
  const [filterCategory, setFilterCategory] = useState<'all' | FilterCategory>('all');
  const [filterId, setFilterId] = useState(initialFilterId);
  const [effectId, setEffectId] = useState('none');
  const [effectIntensity, setEffectIntensity] = useState(70);
  const [effectCat, setEffectCat] = useState('all');
  const [effectSearch, setEffectSearch] = useState('');
  const [speedRate, setSpeedRate] = useState(1);
  const [showSpeedRow, setShowSpeedRow] = useState(false);

  // Playback & timeline
  const [videoDuration, setVideoDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [frames, setFrames] = useState<string[]>([]);
  const [extractingFrames, setExtractingFrames] = useState(false);

  // Undo/Redo snapshots (lightweight edit history)
  const [history, setHistory] = useState<Array<{ filterId: string; effectId: string; speedRate: number }>>([]);
  const [future, setFuture] = useState<Array<{ filterId: string; effectId: string; speedRate: number }>>([]);

  // Text overlays
  const [textOverlays, setTextOverlays] = useState<TextOverlayItem[]>([]);
  const [draftText, setDraftText] = useState('');
  const [draftFontId, setDraftFontId] = useState(STUDIO_FONTS[0].id);
  const [draftColor, setDraftColor] = useState('#FFFFFF');
  const [draftBg, setDraftBg] = useState('rgba(0,0,0,0.65)');
  const [draftSize, setDraftSize] = useState(22);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);

  // Stickers + API stickers
  const [stickerTab, setStickerTab] = useState<string>('tajik_trend');
  const [stickerSearch, setStickerSearch] = useState('');
  const [apiStickers, setApiStickers] = useState<GifItem[]>([]);
  const [apiStickersLoading, setApiStickersLoading] = useState(false);
  const [stickers, setStickers] = useState<ExtendedSticker[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [showStickerAnimPanel, setShowStickerAnimPanel] = useState(false);

  // Dragging state on preview
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ kind: 'text' | 'sticker'; id: string } | null>(null);

  // Audio mixer
  const [origVolume, setOrigVolume] = useState(100);
  const [musicVolume, setMusicVolume] = useState(80);
  const [voiceVolume, setVoiceVolume] = useState(100);
  const [audioTitle, setAudioTitle] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [audioCoverUrl, setAudioCoverUrl] = useState('');
  const [musicQuery, setMusicQuery] = useState('');
  const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [voiceDataUrl, setVoiceDataUrl] = useState('');
  const [voiceRecording, setVoiceRecording] = useState(false);

  // Publish step state (PDF #30)
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  const [customTagVal, setCustomTagVal] = useState('');
  const [location, setLocation] = useState('');
  const [taggedPeople, setTaggedPeople] = useState('');
  const [quality, setQuality] = useState<'360p' | '480p' | '720p' | '1080p'>('1080p');
  const [audience, setAudience] = useState<'public' | 'followers' | 'private'>('public');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [hideLikes, setHideLikes] = useState(false);
  const [hideShares, setHideShares] = useState(false);
  const [isTrialReel, setIsTrialReel] = useState(false);
  const [saveToDevice, setSaveToDevice] = useState(true);
  const [shareToStory, setShareToStory] = useState(mode === 'story');
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [coverIdx, setCoverIdx] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceRecRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const pushHistory = () => {
    setHistory((h) => [...h.slice(-14), { filterId, effectId, speedRate }]);
    setFuture([]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [{ filterId, effectId, speedRate }, ...f.slice(0, 14)]);
    setHistory((h) => h.slice(0, -1));
    setFilterId(prev.filterId);
    setEffectId(prev.effectId);
    setSpeedRate(prev.speedRate);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h.slice(-14), { filterId, effectId, speedRate }]);
    setFuture((f) => f.slice(1));
    setFilterId(next.filterId);
    setEffectId(next.effectId);
    setSpeedRate(next.speedRate);
  };

  // Auto-extract 4 real frames from video for timeline thumbnails, cover selector & strict AI moderation
  useEffect(() => {
    let cancelled = false;
    if (previewType !== 'video' || !previewDataUrl) {
      setFrames(previewDataUrl ? [previewDataUrl] : []);
      return;
    }
    setExtractingFrames(true);
    extractVideoFrames(previewDataUrl, [0.08, 0.35, 0.65, 0.9]).then((extracted) => {
      if (!cancelled) {
        setFrames(extracted);
        if (extracted.length > 0 && !coverDataUrl) {
          setCoverDataUrl(extracted[0]);
        }
        setExtractingFrames(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [previewDataUrl, previewType]);

  // Music search
  useEffect(() => {
    if (activeSheet !== 'audio') return;
    let cancelled = false;
    const t = setTimeout(() => {
      setMusicLoading(true);
      fetch(`/api/music/search?q=${encodeURIComponent(musicQuery.trim())}`)
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled) setMusicTracks(Array.isArray(d.tracks) ? d.tracks : []);
        })
        .catch(() => {
          if (!cancelled) setMusicTracks([]);
        })
        .finally(() => {
          if (!cancelled) setMusicLoading(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [activeSheet, musicQuery]);

  // API stickers search (real Giphy/Tenor stickers + Tajik trendy vector badges)
  useEffect(() => {
    if (activeSheet !== 'stickers' && stickerTab !== 'api') return;
    if (stickerTab !== 'api' && !stickerSearch.trim()) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setApiStickersLoading(true);
      fetch(`/api/gifs/search?type=stickers&q=${encodeURIComponent(stickerSearch.trim())}`)
        .then((r) => r.json())
        .then((d) => {
          const list = Array.isArray(d.gifs) ? d.gifs : Array.isArray(d.items) ? d.items : [];
          if (!cancelled) setApiStickers(list);
        })
        .catch(() => {
          if (!cancelled) setApiStickers([]);
        })
        .finally(() => {
          if (!cancelled) setApiStickersLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [activeSheet, stickerTab, stickerSearch]);

  // Sync audio & speed
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = speedRate;
    v.volume = Math.max(0, Math.min(1, origVolume / 100));
    v.muted = muted || origVolume === 0;
  }, [speedRate, origVolume, muted]);

  useEffect(() => {
    if (bgMusicRef.current) {
      bgMusicRef.current.volume = Math.max(0, Math.min(1, musicVolume / 100));
      bgMusicRef.current.muted = muted || musicVolume === 0;
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.volume = Math.max(0, Math.min(1, voiceVolume / 100));
      voiceAudioRef.current.muted = muted || voiceVolume === 0;
    }
  }, [musicVolume, voiceVolume, muted]);

  const activeEffect = STUDIO_EFFECTS.find((e) => e.id === effectId);
  const selectedSticker = stickers.find((s) => s.id === selectedStickerId) ?? null;
  const selectedOverlay = textOverlays.find((o) => o.id === selectedOverlayId) ?? null;

  const visibleFilters = useMemo(
    () => (filterCategory === 'all' ? CAMERA_FILTERS : CAMERA_FILTERS.filter((f) => f.category === filterCategory)),
    [filterCategory],
  );

  const visibleEffects = useMemo(() => {
    const q = effectSearch.trim().toLowerCase();
    return STUDIO_EFFECTS.filter((fx) => {
      if (effectCat !== 'all' && fx.id !== 'none' && EFFECT_CAT_MAP[fx.id] !== effectCat) return false;
      if (q && !fx.label.toLowerCase().includes(q) && !fx.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [effectCat, effectSearch]);

  const handleVideoLoaded = () => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    setVideoDuration(v.duration);
    setTrimStart(0);
    setTrimEnd(v.duration);
  };

  const handleVideoTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (trimEnd > trimStart && v.currentTime >= trimEnd) {
      v.currentTime = trimStart;
    }
    if (v.currentTime < trimStart) {
      v.currentTime = trimStart;
    }
    setCurrentTime(v.currentTime);
  };

  const togglePlayPreview = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      bgMusicRef.current?.play().catch(() => {});
      voiceAudioRef.current?.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      bgMusicRef.current?.pause();
      voiceAudioRef.current?.pause();
      setPlaying(false);
    }
  };

  const seekTo = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(videoDuration || 1, sec));
    v.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const addTextOverlay = () => {
    const clean = draftText.trim();
    if (!clean) return;
    const font = STUDIO_FONTS.find((f) => f.id === draftFontId) ?? STUDIO_FONTS[0];
    const item: TextOverlayItem = {
      id: `txt_${Date.now()}`,
      text: clean,
      font: font.family,
      color: draftColor,
      bg: draftBg,
      size: draftSize,
      x: 50,
      y: 28 + (textOverlays.length % 4) * 12,
    };
    setTextOverlays((prev) => [...prev, item]);
    setSelectedOverlayId(item.id);
    setSelectedStickerId(null);
    setDraftText('');
  };

  const addSticker = (content: string) => {
    const item: ExtendedSticker = {
      id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      content,
      x: 50 + ((stickers.length * 10) % 24) - 12,
      y: 44 + ((stickers.length * 12) % 24) - 12,
      size: isUrlSticker(content) ? 88 : isTextBadgeSticker(content) ? 20 : 52,
      rotate: 0,
      anim: 'none',
    };
    setStickers((prev) => [...prev, item]);
    setSelectedStickerId(item.id);
    setSelectedOverlayId(null);
  };

  const duplicateSelected = () => {
    if (selectedSticker) {
      const copy: ExtendedSticker = {
        ...selectedSticker,
        id: `stk_${Date.now()}`,
        x: Math.min(88, selectedSticker.x + 8),
        y: Math.min(88, selectedSticker.y + 8),
      };
      setStickers((prev) => [...prev, copy]);
      setSelectedStickerId(copy.id);
      return;
    }
    if (selectedOverlay) {
      const copy: TextOverlayItem = {
        ...selectedOverlay,
        id: `txt_${Date.now()}`,
        x: Math.min(88, selectedOverlay.x + 6),
        y: Math.min(88, selectedOverlay.y + 8),
      };
      setTextOverlays((prev) => [...prev, copy]);
      setSelectedOverlayId(copy.id);
      return;
    }
    onNotify('Аввал матн ё стикерро дар экран интихоб кунед.');
  };

  const deleteSelected = () => {
    if (selectedStickerId) {
      setStickers((prev) => prev.filter((s) => s.id !== selectedStickerId));
      setSelectedStickerId(null);
      return;
    }
    if (selectedOverlayId) {
      setTextOverlays((prev) => prev.filter((o) => o.id !== selectedOverlayId));
      setSelectedOverlayId(null);
      return;
    }
    if (effectId !== 'none') {
      pushHistory();
      setEffectId('none');
      onNotify('Эффект нест карда шуд.');
    }
  };

  const handleSplitAtPlayhead = () => {
    if (previewType !== 'video' || !videoDuration) {
      onNotify('Ин амал барои видео кор мекунад.');
      return;
    }
    if (currentTime <= trimStart + 0.5 || currentTime >= trimEnd - 0.5) {
      onNotify('Хатти вақтро ба миёнаи видео гузоред.');
      return;
    }
    if (currentTime - trimStart < trimEnd - currentTime) {
      setTrimStart(currentTime);
    } else {
      setTrimEnd(currentTime);
    }
    onNotify(`Қисми видео дар ${fmtTime(currentTime)} ҷудо шуд.`);
  };

  // Pointer drag for stickers & text on preview
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    const box = previewBoxRef.current;
    if (!drag || !box) return;
    const rect = box.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    if (drag.kind === 'sticker') {
      setStickers((prev) => prev.map((s) => (s.id === drag.id ? { ...s, x, y } : s)));
    } else {
      setTextOverlays((prev) => prev.map((o) => (o.id === drag.id ? { ...o, x, y } : o)));
    }
  };

  const startVoiceRecord = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => setVoiceDataUrl(String(reader.result ?? ''));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      voiceRecRef.current = rec;
      setVoiceRecording(true);
    } catch {
      onNotify('Иҷозати микрофон дастрас нест.');
    }
  };

  const stopVoiceRecord = () => {
    voiceRecRef.current?.stop();
    setVoiceRecording(false);
  };

  const toggleTrackPreview = (t: MusicTrack) => {
    const el = audioPreviewRef.current;
    if (!el) return;
    if (playingTrackId === t.id) {
      el.pause();
      setPlayingTrackId(null);
      return;
    }
    el.src = t.previewUrl;
    el.play().catch(() => {});
    setPlayingTrackId(t.id);
  };

  const handleSaveDraft = () => {
    try {
      const drafts = JSON.parse(localStorage.getItem('yt_studio_drafts') || '[]');
      drafts.unshift({
        id: Date.now(),
        mode,
        caption,
        hashtagsText,
        filterId,
        effectId,
        location,
        savedAt: new Date().toISOString(),
      });
      localStorage.setItem('yt_studio_drafts', JSON.stringify(drafts.slice(0, 10)));
      onNotify('Лоиҳа дар дастгоҳ захира шуд.');
    } catch {
      onNotify('Лоиҳа захира нашуд.');
    }
  };

  const handlePublish = () => {
    const effectiveFrames =
      previewType === 'video'
        ? frames.slice(0, 4)
        : [previewDataUrl];
    const effectiveCover = coverDataUrl || effectiveFrames[0] || '';
    const extraTagStr = taggedPeople.trim() ? ` ${taggedPeople.trim()}` : '';

    onStartUpload({
      mode,
      previewDataUrl,
      previewType,
      coverDataUrl: effectiveCover,
      moderationFrameDataUrls: effectiveFrames,
      voiceDataUrl,
      caption: caption.trim(),
      hashtagsText: (hashtagsText + extraTagStr).trim(),
      filterName: filterId,
      effectName: effectId,
      speedRate,
      trimStartSec: trimStart,
      trimEndSec: trimEnd > trimStart ? trimEnd : videoDuration,
      durationSec: trimEnd > trimStart ? trimEnd - trimStart : videoDuration,
      origVolume,
      musicVolume,
      voiceVolume,
      audioTitle,
      audioUrl,
      audioCoverUrl,
      location: location.trim(),
      quality,
      audience,
      commentsEnabled,
      hideLikes,
      hideShares,
      isTrialReel,
      saveToDevice,
      shareToStory,
      textOverlays,
      stickers: stickers.map(({ id, content, x, y, size, rotate }) => ({ id, content, x, y, size, rotate })),
    });
  };

  const totalDur = videoDuration || 1;
  const playheadPct = previewType === 'video' ? Math.max(0, Math.min(100, (currentTime / totalDur) * 100)) : 35;
  const trimLeftPct = previewType === 'video' ? (trimStart / totalDur) * 100 : 0;
  const trimWidthPct = previewType === 'video' ? Math.max(8, ((trimEnd - trimStart) / totalDur) * 100) : 100;
  const previewAspectClass = FORMAT_OPTIONS.find((f) => f.id === aspectRatio)?.cls ?? 'aspect-[9/16]';
  const activeStickerCategory =
    STICKER_CATEGORIES.find((c) => c.id === stickerTab) ?? STICKER_CATEGORIES[0];

  const openDock = (d: StudioDock) => {
    setDock(d);
    if (d === 'edit') {
      setActiveSheet(null);
      setShowStickerAnimPanel(false);
    } else {
      setActiveSheet(d);
    }
  };

  const appendHashtag = (tag: string) => {
    setHashtagsText((prev) => {
      if (prev.includes(tag)) return prev;
      return prev ? `${prev} ${tag}` : tag;
    });
  };

  // ===================== STEP 2: PUBLISH SCREEN (PDF #30) =====================
  if (step === 'publish') {
    const combinedCaptionLen = caption.length;
    return (
      <div className="fixed inset-0 z-[85] flex flex-col bg-[#F7F6FC] text-[#0D0F1A] dark:bg-[#090A12] dark:text-[#F4F5FA]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-black/5 px-4 py-3 dark:border-white/10">
          <button
            type="button"
            onClick={() => setStep('edit')}
            aria-label="Бозгашт"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0D0F1A] shadow-sm dark:bg-white/10 dark:text-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="font-display text-base font-bold">Нашри видео</h2>
          <button
            type="button"
            onClick={handleSaveDraft}
            title="Захира кардани лоиҳа"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0D0F1A] shadow-sm dark:bg-white/10 dark:text-white"
          >
            <Edit3 className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="mx-auto max-w-xl space-y-4">
            {/* Preview + Caption Card */}
            <div className="flex gap-3 rounded-3xl bg-white p-3.5 shadow-sm dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
              <div className="relative h-36 w-28 shrink-0 overflow-hidden rounded-2xl bg-black">
                {coverDataUrl ? (
                  <img src={coverDataUrl} alt="" className="h-full w-full object-cover" />
                ) : previewType === 'video' ? (
                  <video src={previewDataUrl} muted playsInline className="h-full w-full object-cover" />
                ) : (
                  <img src={previewDataUrl} alt="" className="h-full w-full object-cover" />
                )}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-black">
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                  </div>
                </div>
                {videoDuration > 0 && (
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                    {fmtTime(trimEnd > trimStart ? trimEnd - trimStart : videoDuration)}
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <label className="text-[11px] font-semibold text-[#5A6075] dark:text-[#9398B0]">
                  Сарлавҳа ва тавсиф
                </label>
                <textarea
                  value={caption}
                  maxLength={150}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Дар бораи видео нависед..."
                  className="mt-1 flex-1 resize-none bg-transparent text-sm leading-snug text-[#0D0F1A] placeholder-[#9398B0] outline-none dark:text-white"
                />
                {hashtagsText && (
                  <p className="truncate text-xs font-medium text-violet-600 dark:text-violet-400">
                    {hashtagsText}
                  </p>
                )}
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#9398B0]">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    Санҷиши худкори AI
                  </span>
                  <span className="tabular-nums">{combinedCaptionLen} / 150</span>
                </div>
              </div>
            </div>

            {/* Quick Hashtags Row */}
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_HASHTAGS.map((tag) => {
                const active = hashtagsText.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => appendHashtag(tag)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'yt-gradient-btn text-white shadow-sm'
                        : 'bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowCustomTagInput((v) => !v)}
                className="flex items-center gap-1 rounded-full border border-dashed border-violet-300 px-3 py-1.5 text-xs font-semibold text-violet-600 dark:border-violet-500/40 dark:text-violet-300"
              >
                <Plus className="h-3.5 w-3.5" /> Ҳаштег илова кун
              </button>
            </div>
            {showCustomTagInput && (
              <div className="flex gap-2">
                <input
                  value={customTagVal}
                  onChange={(e) => setCustomTagVal(e.target.value)}
                  placeholder="#номи_ҳаштег"
                  className="flex-1 rounded-2xl border border-black/10 bg-white px-3.5 py-2 text-sm outline-none dark:border-white/10 dark:bg-[#12131F]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = customTagVal.trim().replace(/\s+/g, '');
                    if (clean) {
                      appendHashtag(clean.startsWith('#') ? clean : `#${clean}`);
                      setCustomTagVal('');
                    }
                  }}
                  className="yt-gradient-btn rounded-2xl px-4 py-2 text-xs font-bold text-white"
                >
                  Илова
                </button>
              </div>
            )}

            {/* Cover selector strip (PDF #30) */}
            <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold">Обложка</span>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="text-xs font-semibold text-violet-600 dark:text-violet-400"
                >
                  Таҳрир &gt;
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                {(frames.length > 0 ? frames : [previewDataUrl]).map((fr, idx) => {
                  const selected = coverIdx === idx && (!coverDataUrl || coverDataUrl === fr);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCoverIdx(idx);
                        setCoverDataUrl(fr);
                      }}
                      className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                        selected ? 'border-violet-600 ring-2 ring-violet-400/40' : 'border-transparent'
                      }`}
                    >
                      <img src={fr} alt="" className="h-full w-full object-cover" />
                      {selected && (
                        <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="flex h-20 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-violet-300 bg-violet-50/70 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300"
                >
                  <ImageIcon className="h-5 w-5" />
                  <span className="text-[9px] font-bold leading-tight text-center">Аз галерея</span>
                </button>
              </div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => {
                    setCoverDataUrl(String(r.result ?? ''));
                    setCoverIdx(-1);
                  };
                  r.readAsDataURL(f);
                }}
              />
            </div>

            {/* Metadata rows: Location, Tag People, Audience */}
            <div className="divide-y divide-black/5 rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
                  <MapPin className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">Ҷойгиршавӣ</div>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Тоҷикистон, Душанбе..."
                    className="w-full bg-transparent text-xs text-[#5A6075] outline-none placeholder-[#9398B0] dark:text-[#CBD5E1]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-500/20 dark:text-fuchsia-300">
                  <UserPlus className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">Одамонро қайд кун</div>
                  <input
                    value={taggedPeople}
                    onChange={(e) => setTaggedPeople(e.target.value)}
                    placeholder="@корбар"
                    className="w-full bg-transparent text-xs text-[#5A6075] outline-none placeholder-[#9398B0] dark:text-[#CBD5E1]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <span className="flex-1 text-xs font-bold">Шунавандагон</span>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as 'public' | 'followers' | 'private')}
                  className="rounded-xl bg-black/5 px-2.5 py-1.5 text-xs font-semibold outline-none dark:bg-white/10"
                >
                  <option value="public">Ҳама</option>
                  <option value="followers">Обуначиён</option>
                  <option value="private">Танҳо ман</option>
                </select>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300">
                  <SlidersHorizontal className="h-4.5 w-4.5" />
                </div>
                <span className="flex-1 text-xs font-bold">Сифати видео</span>
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as '360p' | '480p' | '720p' | '1080p')}
                  className="rounded-xl bg-black/5 px-2.5 py-1.5 text-xs font-semibold outline-none dark:bg-white/10"
                >
                  <option value="1080p">1080p HD</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                  <option value="360p">360p</option>
                </select>
              </div>
            </div>

            {/* Toggle switches matching PDF #30 */}
            <div className="divide-y divide-black/5 rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
              <SwitchRow
                icon={Heart}
                iconBg="bg-pink-100 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300"
                label="Шумораи лайкҳоро пинҳон кун"
                checked={hideLikes}
                onChange={setHideLikes}
              />
              <SwitchRow
                icon={MessageSquare}
                iconBg="bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300"
                label="Шарҳҳоро иҷозат деҳ"
                checked={commentsEnabled}
                onChange={setCommentsEnabled}
              />
              <SwitchRow
                icon={Share2}
                iconBg="bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300"
                label="Шер ва репостро иҷозат деҳ"
                checked={!hideShares}
                onChange={(v) => setHideShares(!v)}
              />
              <SwitchRow
                icon={Eye}
                iconBg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300"
                label="Видеои пробӣ"
                sublabel="Аввал ба одамони нав нишон дода мешавад"
                checked={isTrialReel}
                onChange={setIsTrialReel}
              />
              <SwitchRow
                icon={Download}
                iconBg="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300"
                label="Ба дастгоҳ захира кун"
                checked={saveToDevice}
                onChange={setSaveToDevice}
              />
              {mode !== 'story' && (
                <SwitchRow
                  icon={History}
                  iconBg="bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
                  label="Илова ба История"
                  sublabel="Ҳамзамон дар История (24 соат) нашр мешавад"
                  checked={shareToStory}
                  onChange={setShareToStory}
                />
              )}
            </div>
          </div>
        </div>

        {/* Bottom CTA Bar (PDF #30) */}
        <div className="flex shrink-0 items-center gap-3 border-t border-black/5 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/10 dark:bg-[#0F101A]">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="flex h-12 items-center gap-2 rounded-full border border-black/10 bg-[#F4F3FA] px-5 text-sm font-bold text-[#0D0F1A] dark:border-white/10 dark:bg-white/10 dark:text-white"
          >
            <FileText className="h-4 w-4" /> Лоиҳа
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={extractingFrames}
            className="yt-gradient-btn flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-bold text-white shadow-lg shadow-violet-500/30 disabled:opacity-60"
          >
            {extractingFrames ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Тайёр кардани кадрҳо...
              </>
            ) : (
              <>
                Нашр кардан <Send className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ===================== STEP 1: DARK CAPCUT-STYLE STUDIO (PDF #28) =====================
  return (
    <div className="fixed inset-0 z-[85] flex flex-col bg-[#090A12] text-white select-none">
      {/* Top Studio Header (PDF #28) */}
      <div className="flex shrink-0 items-center justify-between px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Баромадан"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-white hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <span className="font-display text-sm font-bold">Таҳрири видео</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label="Бозгардон"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 disabled:opacity-30"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              aria-label="Пешбарӣ"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 disabled:opacity-30"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStep('publish')}
          className="yt-gradient-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-lg shadow-fuchsia-500/25"
        >
          Содирот <Upload className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Preview Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-1">
        <div
          ref={previewBoxRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            draggingRef.current = null;
          }}
          onPointerCancel={() => {
            draggingRef.current = null;
          }}
          className={`relative h-full max-h-full ${previewAspectClass} max-w-full overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/10`}
        >
          <FilterOverlay
            filterId={filterId}
            className={`h-full w-full ${activeEffect?.className ?? ''}`}
            style={{ opacity: effectId === 'none' ? 1 : Math.max(0.45, effectIntensity / 100) }}
          >
            {previewType === 'video' ? (
              <video
                ref={videoRef}
                src={previewDataUrl}
                autoPlay
                loop
                playsInline
                onLoadedMetadata={handleVideoLoaded}
                onTimeUpdate={handleVideoTimeUpdate}
                onClick={() => {
                  setSelectedStickerId(null);
                  setSelectedOverlayId(null);
                  togglePlayPreview();
                }}
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                src={previewDataUrl}
                alt=""
                onClick={() => {
                  setSelectedStickerId(null);
                  setSelectedOverlayId(null);
                }}
                className="h-full w-full object-cover"
              />
            )}
          </FilterOverlay>

          {/* Expand icon top-right */}
          <button
            type="button"
            onClick={() =>
              setAspectRatio((r) => (r === '9:16' ? '1:1' : r === '1:1' ? '16:9' : '9:16'))
            }
            aria-label="Тағйири формат"
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-black/45 text-white backdrop-blur"
          >
            <Maximize2 className="h-4 w-4" />
          </button>

          {/* Play/Pause center button when paused or clicked */}
          {previewType === 'video' && !playing && (
            <button
              type="button"
              onClick={togglePlayPreview}
              aria-label="Пахш кардан"
              className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/30 text-white backdrop-blur-md"
            >
              <Play className="ml-0.5 h-7 w-7 fill-white" />
            </button>
          )}

          {/* Text overlays */}
          {textOverlays.map((ov) => (
            <div
              key={ov.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedOverlayId(ov.id);
                setSelectedStickerId(null);
                draggingRef.current = { kind: 'text', id: ov.id };
              }}
              style={{
                left: `${ov.x}%`,
                top: `${ov.y}%`,
                fontFamily: ov.font,
                color: ov.color,
                background: ov.bg,
                fontSize: `${ov.size}px`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-grab whitespace-nowrap rounded-xl px-2.5 py-1 font-bold leading-tight active:cursor-grabbing ${
                selectedOverlayId === ov.id ? 'ring-2 ring-violet-400' : ''
              }`}
            >
              {ov.text}
            </div>
          ))}

          {/* Sticker overlays (PDF #40 with bounding box, rotate, delete!) */}
          {stickers.map((st) => {
            const animCls =
              st.anim === 'bounce'
                ? 'yt-stk-bounce'
                : st.anim === 'spin'
                ? 'yt-stk-spin'
                : st.anim === 'shake'
                ? 'yt-stk-shake'
                : st.anim === 'pulse'
                ? 'yt-stk-pulse'
                : '';
            const isSelected = selectedStickerId === st.id;
            return (
              <div
                key={st.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedStickerId(st.id);
                  setSelectedOverlayId(null);
                  draggingRef.current = { kind: 'sticker', id: st.id };
                }}
                style={{
                  left: `${st.x}%`,
                  top: `${st.y}%`,
                  transform: `translate(-50%, -50%) rotate(${st.rotate}deg)`,
                }}
                className={`absolute cursor-grab touch-none active:cursor-grabbing ${
                  isSelected ? 'rounded-xl border-2 border-white p-1.5 shadow-lg' : ''
                }`}
              >
                {isSelected && (
                  <>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setStickers((prev) => prev.filter((x) => x.id !== st.id));
                        setSelectedStickerId(null);
                      }}
                      className="absolute -left-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setStickers((prev) =>
                          prev.map((x) => (x.id === st.id ? { ...x, rotate: (x.rotate + 25) % 360 } : x)),
                        );
                      }}
                      className="absolute -top-3 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full bg-white text-black shadow"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <div className={animCls}>
                  {isUrlSticker(st.content) ? (
                    <img
                      src={st.content}
                      alt=""
                      draggable={false}
                      style={{ width: `${st.size}px`, height: `${st.size}px` }}
                      className="pointer-events-none object-contain drop-shadow-md"
                    />
                  ) : isTextBadgeSticker(st.content) ? (
                    <span
                      style={{ fontSize: `${st.size}px` }}
                      className="yt-gradient-btn pointer-events-none whitespace-nowrap rounded-full px-3.5 py-1.5 font-extrabold text-white shadow-lg ring-1 ring-white/40"
                    >
                      {st.content}
                    </span>
                  ) : (
                    <span
                      style={{ fontSize: `${st.size}px`, lineHeight: 1 }}
                      className="pointer-events-none drop-shadow-md"
                    >
                      {st.content}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* Bottom overlay bar inside preview (00:12 / 00:47 + mute + 3-dot) */}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3 pb-2 pt-5">
            <span className="font-mono text-[11px] font-semibold tabular-nums text-white">
              {fmtTime(currentTime)} <span className="text-white/60">/ {fmtTime(videoDuration)}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted((m) => !m);
                }}
                aria-label="Садо"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStep('publish');
                }}
                aria-label="Имконот"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Track Visual Timeline (PDF #28) */}
      {!activeSheet && (
        <div className="shrink-0 space-y-2 border-t border-white/10 bg-[#0D0E17] px-3 pb-2 pt-2">
          {/* Speed sub-row when toggled */}
          {showSpeedRow && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-white/5 px-2 py-1.5">
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    pushHistory();
                    setSpeedRate(sp);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    speedRate === sp ? 'yt-gradient-btn text-white' : 'text-white/70 hover:bg-white/10'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          )}

          {/* Time ruler */}
          <div className="flex justify-between px-12 font-mono text-[9px] text-white/45 tabular-nums">
            <span>{fmtTime(0)}</span>
            <span>{fmtTime(totalDur * 0.25)}</span>
            <span>{fmtTime(totalDur * 0.5)}</span>
            <span>{fmtTime(totalDur * 0.75)}</span>
            <span>{fmtTime(totalDur)}</span>
          </div>

          <div className="relative space-y-1.5">
            {/* Playhead line */}
            <div
              style={{ left: `calc(3rem + (100% - 3rem) * ${playheadPct / 100})` }}
              className="pointer-events-none absolute -top-2 bottom-0 z-20 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
            >
              <span className="absolute -left-[4px] -top-1 h-2.5 w-2.5 rotate-45 bg-white" />
            </div>

            {/* Video track with thumbnails */}
            <div className="flex items-center gap-2">
              <div className="flex w-10 shrink-0 items-center justify-center text-[10px] font-bold text-white/70">
                Видео
              </div>
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = (e.clientX - rect.left) / rect.width;
                  seekTo(ratio * totalDur);
                }}
                className="relative flex h-11 flex-1 cursor-pointer overflow-hidden rounded-lg bg-white/5"
              >
                <div className="flex h-full w-full">
                  {(frames.length > 0 ? frames : [previewDataUrl]).map((fr, i) => (
                    <img key={i} src={fr} alt="" className="h-full flex-1 object-cover opacity-85" />
                  ))}
                  {previewType === 'video' && frames.length === 0 && (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-white/40">
                      Кадрҳо...
                    </div>
                  )}
                </div>
                {/* Active trim highlight */}
                <div
                  style={{ left: `${trimLeftPct}%`, width: `${trimWidthPct}%` }}
                  className="pointer-events-none absolute inset-y-0 rounded-lg border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                />
              </div>
            </div>

            {/* Audio waveform track */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDock('audio')}
                className="flex w-10 shrink-0 items-center justify-center rounded bg-white/5 py-1 text-[9px] font-bold text-violet-300"
              >
                <Music2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openDock('audio')}
                className="flex h-7 flex-1 items-center gap-0.5 overflow-hidden rounded-lg bg-violet-950/60 px-2 ring-1 ring-violet-500/30"
              >
                {WAVE_BARS.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${Math.max(18, Math.round(h * 0.7))}%` }}
                    className={`flex-1 rounded-full ${
                      audioTitle ? 'bg-violet-400' : 'bg-violet-500/50'
                    }`}
                  />
                ))}
                {audioTitle && (
                  <span className="ml-2 max-w-[90px] truncate text-[9px] font-semibold text-violet-200">
                    {audioTitle}
                  </span>
                )}
              </button>
            </div>

            {/* Text track */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDock('text')}
                className="flex w-10 shrink-0 items-center justify-center rounded bg-white/5 py-1 text-[9px] font-bold text-pink-300"
              >
                <Type className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openDock('text')}
                className="flex h-6 flex-1 items-center rounded-lg bg-white/5 px-1"
              >
                {textOverlays.length > 0 ? (
                  <span className="truncate rounded-md bg-gradient-to-r from-pink-600 to-rose-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    {textOverlays[0].text} {textOverlays.length > 1 ? `+${textOverlays.length - 1}` : ''}
                  </span>
                ) : (
                  <span className="px-2 text-[10px] text-white/35">+ Иловаи матн</span>
                )}
              </button>
            </div>

            {/* Sticker track */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDock('stickers')}
                className="flex w-10 shrink-0 items-center justify-center rounded bg-white/5 py-1 text-[9px] font-bold text-sky-300"
              >
                <Smile className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openDock('stickers')}
                className="flex h-6 flex-1 items-center rounded-lg bg-white/5 px-1"
              >
                {stickers.length > 0 ? (
                  <span className="truncate rounded-md bg-sky-600/80 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    {stickers.length} стикер фаъол
                  </span>
                ) : (
                  <span className="px-2 text-[10px] text-white/35">+ Иловаи стикер</span>
                )}
              </button>
            </div>

            {/* Effect track */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDock('effects')}
                className="flex w-10 shrink-0 items-center justify-center rounded bg-white/5 py-1 text-[9px] font-bold text-amber-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openDock('effects')}
                className="flex h-6 flex-1 items-center rounded-lg bg-white/5 px-1"
              >
                {effectId !== 'none' ? (
                  <span className="truncate rounded-md bg-amber-600/80 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    ✨ {activeEffect?.label}
                  </span>
                ) : (
                  <span className="px-2 text-[10px] text-white/35">+ Иловаи эффект</span>
                )}
              </button>
            </div>
          </div>

          {/* Quick Action Bar (PDF #28): Тақсим, Суръат, Аниматсия, Нусха, Нест кардан */}
          <div className="flex items-center justify-around pt-1">
            <QuickAct icon={Scissors} label="Тақсим" onClick={handleSplitAtPlayhead} />
            <QuickAct
              icon={Gauge}
              label={`Суръат ${speedRate !== 1 ? `${speedRate}x` : ''}`}
              active={showSpeedRow}
              onClick={() => setShowSpeedRow((v) => !v)}
            />
            <QuickAct
              icon={Layers}
              label="Аниматсия"
              onClick={() => {
                if (stickers.length > 0 && !selectedStickerId) setSelectedStickerId(stickers[0].id);
                setShowStickerAnimPanel(true);
                setActiveSheet('stickers');
              }}
            />
            <QuickAct icon={Copy} label="Нусха" onClick={duplicateSelected} />
            <QuickAct icon={Trash2} label="Нест кардан" danger onClick={deleteSelected} />
          </div>
        </div>
      )}

      {/* Contextual Bottom Sheet for active tool */}
      {activeSheet === 'effects' && (
        /* PDF #37: Effects Sheet */
        <div className="shrink-0 space-y-3 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Эффектҳо</h3>
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
            <Search className="h-4 w-4 text-white/50" />
            <input
              value={effectSearch}
              onChange={(e) => setEffectSearch(e.target.value)}
              placeholder="Ҷустуҷӯи эффект"
              className="w-full bg-transparent text-xs text-white placeholder-white/40 outline-none"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {EFFECT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setEffectCat(c.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  effectCat === c.id ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/70'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="grid max-h-44 grid-cols-4 gap-2 overflow-y-auto">
            {visibleEffects.map((fx) => {
              const selected = effectId === fx.id;
              return (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => {
                    pushHistory();
                    setEffectId(fx.id);
                  }}
                  className="flex flex-col items-center gap-1"
                >
                  <div
                    className={`relative h-14 w-full overflow-hidden rounded-xl border-2 bg-black ${
                      selected ? 'border-violet-500 ring-2 ring-violet-400/40' : 'border-white/10'
                    }`}
                  >
                    {frames[0] ? (
                      <img src={frames[0]} alt="" className={`h-full w-full object-cover ${fx.className}`} />
                    ) : (
                      <div className={`flex h-full w-full items-center justify-center text-xl ${fx.className}`}>
                        {fx.emoji}
                      </div>
                    )}
                    {selected && (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <span className="truncate text-[10px] font-medium text-white/80">{fx.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold text-white/70">Шидат</span>
            <input
              type="range"
              min={15}
              max={100}
              value={effectIntensity}
              onChange={(e) => setEffectIntensity(Number(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <span className="w-8 text-right font-mono text-[11px] tabular-nums text-violet-300">
              {effectIntensity}%
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setEffectId('none');
                setActiveSheet(null);
              }}
              className="flex-1 rounded-full bg-white/10 py-2.5 text-xs font-bold text-white"
            >
              Бекор
            </button>
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="yt-gradient-btn flex-1 rounded-full py-2.5 text-xs font-bold text-white"
            >
              Истифода бар
            </button>
          </div>
        </div>
      )}

      {activeSheet === 'stickers' && (
        /* PDF #38–40: Stickers Panel + Trending + Animation on video */
        <div className="shrink-0 space-y-2.5 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">
              {showStickerAnimPanel ? 'Аниматсияи стикер' : 'Стикерҳо'}
            </h3>
            <div className="flex items-center gap-2">
              {selectedSticker && (
                <button
                  type="button"
                  onClick={() => setShowStickerAnimPanel((v) => !v)}
                  className="rounded-full bg-violet-500/20 px-2.5 py-1 text-[10px] font-bold text-violet-300"
                >
                  {showStickerAnimPanel ? 'Ба стикерҳо' : 'Аниматсия'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveSheet(null);
                  setShowStickerAnimPanel(false);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showStickerAnimPanel && selectedSticker ? (
            /* PDF #40: Sticker animation & size editor */
            <div className="space-y-3">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {STICKER_ANIMATIONS.map((an) => (
                  <button
                    key={an.id}
                    type="button"
                    onClick={() =>
                      setStickers((prev) =>
                        prev.map((s) => (s.id === selectedSticker.id ? { ...s, anim: an.id } : s)),
                      )
                    }
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      (selectedSticker.anim ?? 'none') === an.id
                        ? 'yt-gradient-btn text-white'
                        : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {an.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold text-white/70">Андоза</span>
                <input
                  type="range"
                  min={16}
                  max={140}
                  value={selectedSticker.size}
                  onChange={(e) => {
                    const size = Number(e.target.value);
                    setStickers((prev) =>
                      prev.map((s) => (s.id === selectedSticker.id ? { ...s, size } : s)),
                    );
                  }}
                  className="flex-1 accent-violet-500"
                />
                <span className="w-10 text-right font-mono text-[11px] text-violet-300 tabular-nums">
                  {Math.round(selectedSticker.size)}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={duplicateSelected}
                  className="flex items-center justify-center gap-1 rounded-full bg-white/10 px-4 py-2 text-xs font-bold"
                >
                  <Copy className="h-3.5 w-3.5" /> Нусха
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="flex items-center justify-center gap-1 rounded-full bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Нест кардан
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowStickerAnimPanel(false);
                    setActiveSheet(null);
                  }}
                  className="yt-gradient-btn flex-1 rounded-full py-2 text-xs font-bold text-white"
                >
                  Тайёр
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <Search className="h-4 w-4 text-white/50" />
                <input
                  value={stickerSearch}
                  onChange={(e) => {
                    setStickerSearch(e.target.value);
                    if (e.target.value.trim()) setStickerTab('api');
                  }}
                  placeholder="Ҷустуҷӯи стикер (API + тренд)"
                  className="w-full bg-transparent text-xs text-white placeholder-white/40 outline-none"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setStickerTab('api')}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                    stickerTab === 'api' ? 'yt-gradient-btn text-white' : 'bg-white/10 text-white/75'
                  }`}
                >
                  ✨ Тренд API
                </button>
                {STICKER_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setStickerTab(c.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      stickerTab === c.id ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {stickerTab === 'api' ? (
                apiStickersLoading ? (
                  <div className="flex h-36 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                  </div>
                ) : (
                  <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto">
                    {apiStickers.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addSticker(item.url)}
                        className="flex h-20 items-center justify-center overflow-hidden rounded-xl bg-white/5 p-1 hover:bg-white/15"
                      >
                        <img src={item.previewUrl || item.url} alt={item.title} className="max-h-full max-w-full object-contain" />
                      </button>
                    ))}
                  </div>
                )
              ) : (
                <div className="grid max-h-44 grid-cols-5 gap-2 overflow-y-auto">
                  {activeStickerCategory.items.map((item, idx) => {
                    const isBadge = isTextBadgeSticker(item);
                    return (
                      <button
                        key={`${item}_${idx}`}
                        type="button"
                        onClick={() => addSticker(item)}
                        className={`flex items-center justify-center rounded-xl bg-white/5 p-2 transition hover:bg-white/15 ${
                          isBadge ? 'col-span-2 py-2.5 text-[11px] font-extrabold text-white' : 'text-2xl'
                        }`}
                      >
                        {isBadge ? (
                          <span className="yt-gradient-btn truncate rounded-full px-2.5 py-1">{item}</span>
                        ) : (
                          item
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="flex-1 rounded-full bg-white/10 py-2.5 text-xs font-bold text-white"
                >
                  Бекор
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="yt-gradient-btn flex-1 rounded-full py-2.5 text-xs font-bold text-white"
                >
                  Истифода бар
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeSheet === 'filters' && (
        <div className="shrink-0 space-y-2.5 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Филтрҳо</h3>
            <button type="button" onClick={() => setActiveSheet(null)} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                filterCategory === 'all' ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/75'
              }`}
            >
              Ҳама
            </button>
            {FILTER_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilterCategory(c.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  filterCategory === c.id ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/75'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {visibleFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  pushHistory();
                  setFilterId(f.id);
                }}
                className="flex shrink-0 flex-col items-center gap-1"
              >
                <div
                  className={`h-14 w-14 overflow-hidden rounded-xl border-2 ${
                    filterId === f.id ? 'border-violet-500' : 'border-white/10'
                  }`}
                >
                  <FilterOverlay filterId={f.id} className="h-full w-full">
                    {frames[0] ? (
                      <img src={frames[0]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-violet-500 to-pink-500" />
                    )}
                  </FilterOverlay>
                </div>
                <span className="max-w-[58px] truncate text-[10px] text-white/80">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSheet === 'text' && (
        <div className="shrink-0 space-y-2.5 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Матн ({STUDIO_FONTS.length} шрифт)</h3>
            <button type="button" onClick={() => setActiveSheet(null)} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Матнро ворид кунед..."
              className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs text-white placeholder-white/40 outline-none"
            />
            <button
              type="button"
              onClick={addTextOverlay}
              className="yt-gradient-btn rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              Илова
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {STUDIO_FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDraftFontId(f.id)}
                style={{ fontFamily: f.family }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${
                  draftFontId === f.id ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/80'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDraftColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-6 w-6 rounded-full border-2 ${draftColor === c ? 'border-violet-400 scale-110' : 'border-white/20'}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              {TEXT_BGS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setDraftBg(bg)}
                  style={{ background: bg === 'transparent' ? '#222' : bg }}
                  className={`h-5 w-5 rounded border ${draftBg === bg ? 'border-white' : 'border-white/20'}`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-white/70">Андоза</span>
            <input
              type="range"
              min={14}
              max={48}
              value={draftSize}
              onChange={(e) => setDraftSize(Number(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <span className="font-mono text-[11px] text-violet-300">{draftSize}px</span>
          </div>
        </div>
      )}

      {activeSheet === 'audio' && (
        <div className="shrink-0 space-y-2.5 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Аудио ва овоз</h3>
            <button type="button" onClick={() => setActiveSheet(null)} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Independent Volume Sliders */}
          <div className="space-y-1.5 rounded-2xl bg-white/5 p-3">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-20 text-white/75">Овози аслӣ</span>
              <input type="range" min={0} max={100} value={origVolume} onChange={(e) => setOrigVolume(Number(e.target.value))} className="flex-1 accent-violet-500" />
              <span className="w-9 text-right font-mono tabular-nums">{origVolume}%</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-20 text-white/75">Мусиқӣ</span>
              <input type="range" min={0} max={100} value={musicVolume} onChange={(e) => setMusicVolume(Number(e.target.value))} className="flex-1 accent-pink-500" />
              <span className="w-9 text-right font-mono tabular-nums">{musicVolume}%</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-20 text-white/75">Голос</span>
              <input type="range" min={0} max={100} value={voiceVolume} onChange={(e) => setVoiceVolume(Number(e.target.value))} className="flex-1 accent-emerald-500" />
              <span className="w-9 text-right font-mono tabular-nums">{voiceVolume}%</span>
            </div>
          </div>

          {/* Voice recorder */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={voiceRecording ? stopVoiceRecord : startVoiceRecord}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ${
                voiceRecording ? 'bg-rose-600 text-white' : 'bg-white/10 text-white'
              }`}
            >
              {voiceRecording ? <Square className="h-3.5 w-3.5 fill-white" /> : <Mic className="h-3.5 w-3.5" />}
              {voiceRecording ? 'Ист' : voiceDataUrl ? 'Сабти нав' : 'Сабти овоз'}
            </button>
            <div className="flex flex-1 items-center gap-2 rounded-full bg-white/10 px-3 py-1.5">
              <Search className="h-3.5 w-3.5 text-white/50" />
              <input
                value={musicQuery}
                onChange={(e) => setMusicQuery(e.target.value)}
                placeholder="Ҷустуҷӯи мусиқӣ..."
                className="w-full bg-transparent text-xs text-white placeholder-white/40 outline-none"
              />
            </div>
          </div>

          {/* Tracks list */}
          <div className="max-h-32 space-y-1.5 overflow-y-auto">
            {musicLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
              </div>
            ) : (
              musicTracks.slice(0, 10).map((t) => (
                <div key={t.id} className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2">
                  <button
                    type="button"
                    onClick={() => toggleTrackPreview(t)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"
                  >
                    {playingTrackId === t.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold">{t.title}</div>
                    <div className="truncate text-[10px] text-white/60">
                      {t.artist} · {formatTrackDuration(t.durationSec)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAudioTitle(`${t.artist} — ${t.title}`);
                      setAudioUrl(t.previewUrl);
                      setAudioCoverUrl(t.coverUrl);
                      onNotify(`Мусиқӣ интихоб шуд: ${t.title}`);
                    }}
                    className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                      audioUrl === t.previewUrl ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white'
                    }`}
                  >
                    {audioUrl === t.previewUrl ? 'Интихоб ✓' : 'Илова'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeSheet === 'format' && (
        <div className="shrink-0 space-y-3 rounded-t-3xl border-t border-white/10 bg-[#12131E] px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Формати видео</h3>
            <button type="button" onClick={() => setActiveSheet(null)} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {FORMAT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAspectRatio(f.id)}
                className={`rounded-2xl py-3 text-xs font-bold ${
                  aspectRatio === f.id ? 'yt-gradient-btn text-white' : 'bg-white/10 text-white/75'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {previewType === 'video' && videoDuration > 0 && (
            <div className="space-y-1.5 rounded-2xl bg-white/5 p-3">
              <div className="flex justify-between text-[11px] font-semibold text-white/75">
                <span>Оғоз: {fmtTime(trimStart)}</span>
                <span>Анҷом: {fmtTime(trimEnd)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, trimEnd - 0.5)}
                step={0.1}
                value={trimStart}
                onChange={(e) => setTrimStart(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
              <input
                type="range"
                min={Math.min(videoDuration, trimStart + 0.5)}
                max={videoDuration}
                step={0.1}
                value={trimEnd}
                onChange={(e) => setTrimEnd(Number(e.target.value))}
                className="w-full accent-pink-500"
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Dock (PDF #28): Таҳрир, Аудио, Матн, Стикер, Эффект, Филтр, Формат */}
      <div className="flex shrink-0 items-center justify-around border-t border-white/10 bg-[#090A12] px-1 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <DockBtn icon={Scissors} label="Таҳрир" active={dock === 'edit'} onClick={() => openDock('edit')} />
        <DockBtn icon={Music2} label="Аудио" active={dock === 'audio'} onClick={() => openDock('audio')} />
        <DockBtn icon={Type} label="Матн" active={dock === 'text'} onClick={() => openDock('text')} />
        <DockBtn icon={Smile} label="Стикер" active={dock === 'stickers'} onClick={() => openDock('stickers')} />
        <DockBtn icon={Sparkles} label="Эффект" active={dock === 'effects'} onClick={() => openDock('effects')} />
        <DockBtn icon={SlidersHorizontal} label="Филтр" active={dock === 'filters'} onClick={() => openDock('filters')} />
        <DockBtn icon={Crop} label="Формат" active={dock === 'format'} onClick={() => openDock('format')} />
      </div>

      {/* Hidden audio elements */}
      <audio ref={audioPreviewRef} className="hidden" />
      {audioUrl && <audio ref={bgMusicRef} src={audioUrl} loop className="hidden" />}
      {voiceDataUrl && <audio ref={voiceAudioRef} src={voiceDataUrl} loop className="hidden" />}
    </div>
  );
}

function QuickAct({
  icon: Icon,
  label,
  active,
  danger,
  onClick,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-medium transition ${
        danger
          ? 'text-rose-400 hover:bg-rose-500/10'
          : active
          ? 'text-violet-400'
          : 'text-white/80 hover:bg-white/5'
      }`}
    >
      <Icon className="h-4.5 w-4.5" />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function DockBtn({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center gap-1 px-2 py-1 text-[10px] font-semibold transition ${
        active ? 'text-violet-400' : 'text-white/65 hover:text-white'
      }`}
    >
      <Icon className="h-5 w-5" />
      <span>{label}</span>
      {active && <span className="h-0.5 w-5 rounded-full bg-violet-400" />}
    </button>
  );
}

function SwitchRow({
  icon: Icon,
  iconBg,
  label,
  sublabel,
  checked,
  onChange,
}: {
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  label: string;
  sublabel?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold leading-tight">{label}</div>
        {sublabel && <div className="mt-0.5 text-[10px] text-[#9398B0]">{sublabel}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'yt-gradient-btn' : 'bg-black/15 dark:bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}
