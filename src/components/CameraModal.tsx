import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Camera,
  RotateCcw,
  Zap,
  ZapOff,
  Timer,
  Upload,
  Circle,
  Square,
  Mic,
  MicOff,
  Check,
  Info,
  Music2,
  Search,
  Play,
  Pause,
} from 'lucide-react';
import type { MusicTrack } from '../types';
import { CAMERA_FILTERS, FILTER_CATEGORIES, type FilterCategory, getFilterById } from '../utils/filters';
import { formatTrackDuration } from '../utils/features';
import { FilterOverlay } from './FilterOverlay';
import { VideoStudioModal, type StudioPublishPayload } from './VideoStudioModal';
import { requireAuthFetch } from '../lib/firebase';

export function CameraModal({
  open,
  defaultMode = 'clip',
  onClose,
  onPublished,
  onStartUpload,
  onNotify,
}: {
  open: boolean;
  defaultMode?: 'clip' | 'video' | 'image' | 'story';
  onClose: () => void;
  onPublished: () => void;
  onStartUpload?: (payload: StudioPublishPayload) => void;
  onNotify: (msg: string) => void;
}) {
  const [step, setStep] = useState<'capture' | 'studio' | 'publish'>('capture');
  const [mode, setMode] = useState<'clip' | 'video' | 'image' | 'story'>(defaultMode);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [audioOn, setAudioOn] = useState(true);
  const [timerSec, setTimerSec] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [recording, setRecording] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | FilterCategory>('all');
  const [filterId, setFilterId] = useState('normal');

  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [previewType, setPreviewType] = useState<'image' | 'video'>('image');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [audioTitle, setAudioTitle] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [audioCoverUrl, setAudioCoverUrl] = useState('');
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicNote, setMusicNote] = useState('');
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [quality, setQuality] = useState<'360p' | '480p' | '720p' | '1080p'>('1080p');
  const [audience, setAudience] = useState<'public' | 'followers' | 'private'>('public');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode, open]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    stopCamera();
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Ин браузер камераро дастгирӣ намекунад. Метавонед файлро аз дастгоҳ интихоб кунед.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing },
        audio: audioOn,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError('Ба камера иҷозат дода нашуд ё камера дастрас нест. Тугмаи интихоби файлро истифода баред.');
    }
  };

  useEffect(() => {
    if (!open || step !== 'capture') {
      stopCamera();
      return;
    }
    startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, facing, audioOn]);

  useEffect(() => {
    if (!musicOpen) {
      audioPreviewRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setMusicLoading(true);
      fetch(`/api/music/search?q=${encodeURIComponent(musicQuery.trim())}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          setMusicTracks(Array.isArray(data.tracks) ? data.tracks : []);
          setMusicNote(data.note ?? '');
        })
        .catch(() => {
          if (!cancelled) setMusicTracks([]);
        })
        .finally(() => {
          if (!cancelled) setMusicLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [musicOpen, musicQuery]);

  if (!open) return null;

  const toggleMusicPreview = (track: MusicTrack) => {
    if (!track.previewUrl || !audioPreviewRef.current) return;
    if (playingTrackId === track.id) {
      audioPreviewRef.current.pause();
      setPlayingTrackId(null);
    } else {
      audioPreviewRef.current.src = track.previewUrl;
      audioPreviewRef.current
        .play()
        .then(() => setPlayingTrackId(track.id))
        .catch(() => setPlayingTrackId(null));
    }
  };

  const selectMusicTrack = (track: MusicTrack) => {
    setAudioTitle(`${track.title} — ${track.artist}`);
    setAudioUrl(track.previewUrl);
    setAudioCoverUrl(track.coverUrl);
    audioPreviewRef.current?.pause();
    setPlayingTrackId(null);
    setMusicOpen(false);
  };

  const toggleFlash = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({
        advanced: [{ torch: !flashOn } as MediaTrackConstraintSet],
      });
      setFlashOn((f) => !f);
    } catch {
      onNotify('Ин дастгоҳ Flash-ро дар браузер дастгирӣ намекунад.');
    }
  };

  const capturePhoto = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) {
      onNotify('Аввал камера бояд фаъол шавад ё файл интихоб кунед.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const f = getFilterById(filterId);
    if (f.cssFilter !== 'none') ctx.filter = f.cssFilter;
    if (f.mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPreviewDataUrl(dataUrl);
    setPreviewType('image');
    setStep('studio');
  };

  const beginRecording = () => {
    const stream = streamRef.current;
    if (!stream) {
      onNotify('Камера дастрас нест. Аз галерея видео интихоб кунед.');
      return;
    }
    chunksRef.current = [];
    const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const reader = new FileReader();
      reader.onload = () => {
        setPreviewDataUrl(String(reader.result));
        setPreviewType('video');
        setStep('studio');
      };
      reader.readAsDataURL(blob);
    };
    rec.start();
    recorderRef.current = rec;
    setRecording(true);
  };

  const handleTrigger = () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (timerSec > 0) {
      setCountdown(timerSec);
      const id = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) {
            clearInterval(id);
            if (mode === 'image') capturePhoto();
            else beginRecording();
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return;
    }
    if (mode === 'image') capturePhoto();
    else beginRecording();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) {
      onNotify('Ҳаҷми файл бояд камтар аз 24 МБ бошад.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewDataUrl(String(reader.result));
      setPreviewType(file.type.startsWith('video/') ? 'video' : 'image');
      setStep('studio');
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      let mediaUrl = '';
      if (previewDataUrl) {
        const upRes = await requireAuthFetch('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: previewDataUrl }),
        });
        const upData = await upRes.json();
        if (!upRes.ok) throw new Error(upData.error || 'Боргузории файл номуваффақ шуд.');
        mediaUrl = upData.url;
      }

      if (mode === 'story') {
        if (!mediaUrl) throw new Error('Барои Story акс ё видео интихоб кунед.');
        const res = await requireAuthFetch('/api/stories', {
          method: 'POST',
          body: JSON.stringify({ mediaUrl, mediaType: previewType, caption, filterName: filterId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Story нашр нашуд.');
        onNotify('Story нашр шуд!');
      } else {
        const res = await requireAuthFetch('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            kind: mode,
            caption,
            mediaUrl,
            filterName: filterId,
            audioTitle,
            audioUrl,
            audioCoverUrl,
            location,
            quality,
            audience,
            commentsEnabled,
            hashtagsText,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Нашр номуваффақ шуд.');
        onNotify('Бо муваффақият нашр шуд!');
      }
      setPreviewDataUrl('');
      setCaption('');
      setHashtagsText('');
      setAudioTitle('');
      setAudioUrl('');
      setAudioCoverUrl('');
      setMusicOpen(false);
      setStep('capture');
      onPublished();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Нашр номуваффақ шуд.');
    } finally {
      setPublishing(false);
    }
  };

  const visibleFilters =
    selectedCategory === 'all'
      ? CAMERA_FILTERS
      : CAMERA_FILTERS.filter((f) => f.category === selectedCategory);

  const activeFilter = getFilterById(filterId);

  if (step === 'studio' && previewDataUrl) {
    return (
      <VideoStudioModal
        mode={mode}
        previewDataUrl={previewDataUrl}
        previewType={previewType}
        initialFilterId={filterId}
        onBack={() => setStep('capture')}
        onStartUpload={(payload) => {
          setPreviewDataUrl('');
          setStep('capture');
          if (onStartUpload) {
            onStartUpload(payload);
            onClose();
          } else {
            setCaption(payload.caption);
            setHashtagsText(payload.hashtagsText);
            setStep('publish');
          }
        }}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4">
      <div className="relative w-full h-full sm:max-w-xl sm:h-[90vh] sm:rounded-3xl overflow-hidden bg-[#0A0B12] border border-white/10 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0A0B12]/90">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (step === 'publish') setStep('capture');
                else onClose();
              }}
              aria-label="Баромадан"
              className="min-h-[38px] min-w-[38px] rounded-xl text-white/80 hover:bg-white/10 flex items-center justify-center"
            >
              <X size={20} />
            </button>
            <h2 className="text-sm font-semibold text-white">
              {step === 'capture' ? `Камера ва филтрҳо (${CAMERA_FILTERS.length})` : 'Нашри мавод'}
            </h2>
          </div>

          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl">
            {(
              [
                ['clip', 'Clip'],
                ['video', 'Видео'],
                ['image', 'Акс'],
                ['story', 'Story'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors ${
                  mode === k ? 'bg-violet-600 text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {step === 'capture' ? (
          <>
            {/* Camera Viewport */}
            <div className="relative flex-1 bg-black overflow-hidden">
              <FilterOverlay filterId={filterId} className="w-full h-full">
                {cameraError ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 text-white/75 gap-4">
                    <Camera size={40} className="text-violet-400" />
                    <p className="text-sm max-w-xs">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium flex items-center gap-2"
                    >
                      <Upload size={17} />
                      <span>Интихоби файл аз дастгоҳ</span>
                    </button>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                )}
              </FilterOverlay>

              {countdown > 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <span className="font-display text-7xl font-bold text-white tabular-nums">{countdown}</span>
                </div>
              )}

              {activeFilter.requiresLandmarkNote && (
                <div className="absolute top-3 left-3 right-14 rounded-xl bg-black/70 backdrop-blur-md border border-white/10 px-3 py-2 flex items-start gap-2 text-[11px] text-white/85">
                  <Info size={14} className="text-sky-400 shrink-0 mt-0.5" />
                  <span>{activeFilter.requiresLandmarkNote}</span>
                </div>
              )}

              {/* Camera Side Controls */}
              <div className="absolute top-3 right-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                  aria-label="Иваз кардани камера"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                >
                  <RotateCcw size={18} />
                </button>
                <button
                  type="button"
                  onClick={toggleFlash}
                  aria-label="Flash"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                >
                  {flashOn ? <Zap size={18} className="text-amber-400" /> : <ZapOff size={18} />}
                </button>
                <button
                  type="button"
                  onClick={() => setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 5 : t === 5 ? 10 : 0))}
                  aria-label="Таймер"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 text-white flex flex-col items-center justify-center text-[10px] hover:bg-black/80"
                >
                  <Timer size={15} />
                  {timerSec > 0 && <span className="tabular-nums">{timerSec}s</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setAudioOn((a) => !a)}
                  aria-label="Садо"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                >
                  {audioOn ? <Mic size={17} /> : <MicOff size={17} className="text-rose-400" />}
                </button>
              </div>
            </div>

            {/* Filter Categories + Horizontal Selector */}
            <div className="bg-[#0C0D16] border-t border-white/10 p-3 space-y-2.5">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {FILTER_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategory === cat.id
                        ? 'bg-violet-600 text-white'
                        : 'bg-white/5 text-white/65 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {visibleFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs whitespace-nowrap transition-colors ${
                      filterId === f.id
                        ? 'border-violet-400 bg-violet-600/30 text-white font-medium'
                        : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>

              {/* Shutter Bar */}
              <div className="flex items-center justify-between pt-1 px-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-1 text-white/75 hover:text-white text-[11px]"
                >
                  <Upload size={20} />
                  <span>Галерея</span>
                </button>
                <button
                  type="button"
                  onClick={handleTrigger}
                  aria-label={recording ? 'Қатъи сабт' : 'Оғози сабт'}
                  className={`w-16 h-16 rounded-full border-4 border-white flex items-center justify-center transition-transform active:scale-95 ${
                    recording ? 'bg-rose-600' : 'bg-violet-600'
                  }`}
                >
                  {recording ? <Square size={22} className="text-white fill-white" /> : <Circle size={28} className="text-white" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (mode !== 'story') {
                      setPreviewDataUrl('');
                      setStep('publish');
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap"
                >
                  {mode === 'story' ? 'Акс / Видео' : 'Танҳо матн'}
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {previewDataUrl && (
              <FilterOverlay filterId={filterId} className="rounded-2xl bg-black aspect-[4/3] max-h-64 w-full">
                {previewType === 'video' ? (
                  <video src={previewDataUrl} controls className="w-full h-full object-cover" />
                ) : (
                  <img src={previewDataUrl} alt="Пешнамоиш" className="w-full h-full object-cover" />
                )}
              </FilterOverlay>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-white/70 mb-1">Тавсиф</label>
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  rows={3}
                  placeholder="Дар бораи видео ё паёми худ нависед..."
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-violet-400"
                />
              </div>

              {mode !== 'story' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-white/70 mb-1">Ҳаштегҳо</label>
                      <input
                        value={hashtagsText}
                        onChange={(e) => setHashtagsText(e.target.value)}
                        placeholder="#youtime #тоҷикистон"
                        className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/70 mb-1">Мусиқӣ / Садо (Audio)</label>
                      <button
                        type="button"
                        onClick={() => setMusicOpen((v) => !v)}
                        className="w-full rounded-xl bg-violet-600/20 border border-violet-500/40 px-3 py-2 text-xs font-semibold text-violet-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate flex items-center gap-1.5">
                          <Music2 size={14} className="shrink-0" />
                          {audioTitle || 'Интихоби суруд'}
                        </span>
                        <Search size={13} className="shrink-0" />
                      </button>
                    </div>
                  </div>
                  <audio ref={audioPreviewRef} onEnded={() => setPlayingTrackId(null)} className="hidden" />
                  {musicOpen && (
                    <div className="rounded-2xl bg-[#131524] border border-violet-500/30 p-3 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45" />
                          <input
                            value={musicQuery}
                            onChange={(e) => setMusicQuery(e.target.value)}
                            placeholder="Ҷустуҷӯи суруд (танҳо мусиқӣ)..."
                            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/10 text-xs text-white placeholder:text-white/45 outline-none"
                          />
                        </div>
                        {audioTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              setAudioTitle('');
                              setAudioUrl('');
                              setAudioCoverUrl('');
                            }}
                            className="px-2.5 py-2 rounded-xl bg-white/10 text-[11px] text-rose-300"
                          >
                            Тоза
                          </button>
                        )}
                      </div>
                      {musicNote && <p className="text-[10px] text-white/50">{musicNote}</p>}
                      <div className="max-h-48 overflow-y-auto space-y-1.5">
                        {musicLoading ? (
                          <p className="py-4 text-center text-xs text-white/50">Ҷустуҷӯ...</p>
                        ) : musicTracks.length === 0 ? (
                          <p className="py-4 text-center text-xs text-white/50">Суруд ёфт нашуд.</p>
                        ) : (
                          musicTracks.map((tr) => {
                            const isPlaying = playingTrackId === tr.id;
                            return (
                              <div
                                key={tr.id}
                                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] p-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {tr.coverUrl ? (
                                    <img src={tr.coverUrl} alt={tr.title} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                                  ) : (
                                    <div className="w-9 h-9 rounded-lg bg-violet-500/20 flex items-center justify-center shrink-0">
                                      <Music2 size={14} className="text-violet-300" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-white truncate">{tr.title}</p>
                                    <p className="text-[10px] text-white/55 truncate">
                                      {tr.artist} {tr.durationSec > 0 ? `• ${formatTrackDuration(tr.durationSec)}` : ''}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {tr.previewUrl && (
                                    <button
                                      type="button"
                                      onClick={() => toggleMusicPreview(tr)}
                                      aria-label={isPlaying ? 'Таваққуф' : 'Шунидан'}
                                      className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center"
                                    >
                                      {isPlaying ? <Pause size={12} fill="white" /> : <Play size={12} fill="white" className="ml-0.5" />}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => selectMusicTrack(tr)}
                                    className="px-2.5 py-1 rounded-full bg-violet-600 text-[11px] font-semibold text-white"
                                  >
                                    Интихоб
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-white/70 mb-1">Ҷойгиршавӣ</label>
                      <input
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Душанбе"
                        className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/70 mb-1">Сифат</label>
                      <select
                        value={quality}
                        onChange={(e) => setQuality(e.target.value as '360p' | '480p' | '720p' | '1080p')}
                        className="w-full rounded-xl bg-[#151726] border border-white/10 px-3 py-2 text-sm text-white"
                      >
                        <option value="360p">360p</option>
                        <option value="480p">480p</option>
                        <option value="720p">720p</option>
                        <option value="1080p">1080p</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-white/70 mb-1">Аудитория</label>
                      <select
                        value={audience}
                        onChange={(e) => setAudience(e.target.value as 'public' | 'followers' | 'private')}
                        className="w-full rounded-xl bg-[#151726] border border-white/10 px-3 py-2 text-sm text-white"
                      >
                        <option value="public">Ҳама</option>
                        <option value="followers">Обунашудагон</option>
                        <option value="private">Хусусӣ</option>
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-white/80">
                    <input
                      type="checkbox"
                      checked={commentsEnabled}
                      onChange={(e) => setCommentsEnabled(e.target.checked)}
                      className="rounded accent-violet-500"
                    />
                    <span>Иҷозат ба шарҳҳо</span>
                  </label>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={publishing}
              onClick={handlePublish}
              className="w-full min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Check size={18} />
              <span>{publishing ? 'Дар ҳоли нашр...' : 'Нашр кардан'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
