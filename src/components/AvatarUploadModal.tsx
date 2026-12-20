import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  RotateCw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { requireAuthFetch } from '../lib/firebase';
import {
  computeAvatarCropRect,
  normalizeImageDimensions,
  validateAvatarFile,
} from '../utils/validation';

interface AvatarUploadModalProps {
  currentAvatarUrl?: string;
  fullName: string;
  onClose: () => void;
  onSaved: (newAvatarUrl: string) => void;
  onNotify: (msg: string) => void;
}

export function AvatarUploadModal({
  currentAvatarUrl,
  fullName,
  onClose,
  onSaved,
  onNotify,
}: AvatarUploadModalProps) {
  const fileInputId = useId();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [imageVersion, setImageVersion] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [dragOver, setDragOver] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [loadingImage, setLoadingImage] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const hasImage = imageVersion > 0 && workingCanvasRef.current !== null;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const drawCroppedToCanvas = (
    targetCanvas: HTMLCanvasElement,
    sourceCanvas: HTMLCanvasElement,
    targetSize: number,
  ) => {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const quarterTurns = ((rotation % 360) + 360) % 360;
    const swap = quarterTurns === 90 || quarterTurns === 270;
    const rotW = swap ? sourceCanvas.height : sourceCanvas.width;
    const rotH = swap ? sourceCanvas.width : sourceCanvas.height;

    const rotated = document.createElement('canvas');
    rotated.width = rotW;
    rotated.height = rotH;
    const rctx = rotated.getContext('2d');
    if (!rctx) return;

    rctx.fillStyle = '#0F101A';
    rctx.fillRect(0, 0, rotW, rotH);
    rctx.save();
    rctx.translate(rotW / 2, rotH / 2);
    rctx.rotate((quarterTurns * Math.PI) / 180);
    rctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
    rctx.restore();

    const crop = computeAvatarCropRect(rotW, rotH, zoom, offsetX, offsetY);
    targetCanvas.width = targetSize;
    targetCanvas.height = targetSize;
    ctx.clearRect(0, 0, targetSize, targetSize);
    ctx.drawImage(rotated, crop.sx, crop.sy, crop.size, crop.size, 0, 0, targetSize, targetSize);
  };

  useEffect(() => {
    const src = workingCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!hasImage || !src || !preview) return;
    drawCroppedToCanvas(preview, src, 240);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasImage, imageVersion, zoom, offsetX, offsetY, rotation]);

  const loadDataUrlIntoWorkingCanvas = (dataUrl: string) => {
    setLoadingImage(true);
    setError('');
    const img = new Image();
    img.onload = () => {
      try {
        const dims = normalizeImageDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, 1280);
        const canvas = document.createElement('canvas');
        canvas.width = dims.width;
        canvas.height = dims.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, dims.width, dims.height);
        ctx.drawImage(img, 0, 0, dims.width, dims.height);
        workingCanvasRef.current = canvas;
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        setRotation(0);
        setImageVersion((v) => v + 1);
      } catch (err) {
        console.error('Avatar decode error:', err);
        setError('Расм коркард нашуд. Файли JPG ё PNG-ро интихоб кунед.');
      } finally {
        setLoadingImage(false);
      }
    };
    img.onerror = () => {
      setLoadingImage(false);
      setError('Ин формати расм дар ин браузер кушода нашуд (масалан HEIC). Лутфан JPG ё PNG интихоб кунед.');
    };
    img.src = dataUrl;
  };

  const handleFile = (file: File) => {
    const check = validateAvatarFile(file.type, file.size, 25 * 1024 * 1024, file.name);
    if (!check.valid) {
      setError(check.error || 'Файли нодуруст.');
      return;
    }
    stopCamera();
    setLoadingImage(true);
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setLoadingImage(false);
        setError('Файл хонда нашуд. Дубора кӯшиш кунед.');
        return;
      }
      loadDataUrlIntoWorkingCanvas(result);
    };
    reader.onerror = () => {
      setLoadingImage(false);
      setError('Файл хонда нашуд. Дубора кӯшиш кунед.');
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Камера дар ин браузер дастрас нест.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError('Барои гирифтани акс иҷозати камераро фаъол кунед.');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const dims = normalizeImageDimensions(video.videoWidth, video.videoHeight, 1280);
    const snap = document.createElement('canvas');
    snap.width = dims.width;
    snap.height = dims.height;
    const sctx = snap.getContext('2d');
    if (!sctx) return;
    sctx.translate(snap.width, 0);
    sctx.scale(-1, 1);
    sctx.drawImage(video, 0, 0, snap.width, snap.height);
    stopCamera();
    workingCanvasRef.current = snap;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setImageVersion((v) => v + 1);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasImage) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offsetX,
      origY: offsetY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const sensitivity = 120;
    setOffsetX(Math.min(1, Math.max(-1, dragRef.current.origX + dx / sensitivity)));
    setOffsetY(Math.min(1, Math.max(-1, dragRef.current.origY + dy / sensitivity)));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const uploadAndSave = async () => {
    const src = workingCanvasRef.current;
    if (!src) return;
    setSaving(true);
    setError('');
    try {
      const outCanvas = document.createElement('canvas');
      drawCroppedToCanvas(outCanvas, src, 512);
      const dataUrl = outCanvas.toDataURL('image/jpeg', 0.9);
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        throw new Error('Расм омода карда нашуд. Файли дигарро санҷед.');
      }

      const uploadRes = await requireAuthFetch('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok || !uploadData.url) {
        throw new Error(uploadData.error || 'Боргузории расм ба сервер номуваффақ шуд.');
      }

      const saveRes = await requireAuthFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: uploadData.url }),
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        throw new Error(saveData.error || 'Сабти расми профил дар пойгоҳи дода иҷро нашуд.');
      }

      const finalUrl = saveData.user?.avatarUrl || uploadData.url;
      onSaved(finalUrl);
      onNotify('Тасвири профил бо муваффақият сабт шуд.');
      onClose();
    } catch (err) {
      console.error('Avatar upload/save failed:', err);
      setError(err instanceof Error ? err.message : 'Хатогӣ ҳангоми сабти расм.');
    } finally {
      setSaving(false);
    }
  };

  const removeAvatar = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await requireAuthFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: '' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Нест кардан иҷро нашуд.');
      onSaved('');
      onNotify('Тасвири профил нест карда шуд.');
      onClose();
    } catch (err) {
      console.error('Avatar remove failed:', err);
      setError(err instanceof Error ? err.message : 'Нест кардан иҷро нашуд.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-modal-title"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="avatar-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
            Тасвири профил
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={saving}
            aria-label="Пӯшидан"
            className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        {/* Visually hidden native file input bound to visible <label> */}
        <input
          id={fileInputId}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />

        {/* Preview / Camera / Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={`rounded-2xl border border-dashed p-5 flex flex-col items-center justify-center gap-3 transition-colors ${
            dragOver
              ? 'border-violet-500 bg-violet-500/10'
              : 'border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/[0.03]'
          }`}
        >
          {cameraActive ? (
            <>
              <div className="w-52 h-52 rounded-full overflow-hidden border-2 border-violet-500/60 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Camera size={15} />
                  <span>Акс гирифтан</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-white/10 text-xs font-medium text-slate-800 dark:text-white"
                >
                  Бекор кардан
                </button>
              </div>
            </>
          ) : loadingImage ? (
            <div className="py-12 flex flex-col items-center gap-2 text-xs text-slate-500 dark:text-[#9398B0]">
              <Loader2 size={24} className="animate-spin text-violet-500" />
              <span>Расм омода шуда истодааст...</span>
            </div>
          ) : hasImage ? (
            <>
              <div className="relative w-56 h-56 rounded-full overflow-hidden ring-2 ring-violet-500/50 bg-slate-900 cursor-grab active:cursor-grabbing touch-none">
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="w-full h-full block"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#9398B0]">
                Барои ҷойгир кардан расмро кашед
              </p>

              <div className="w-full flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                  aria-label="Хурд кардан"
                  className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-white"
                >
                  <ZoomOut size={15} />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Андозаи расм"
                  className="flex-1 accent-violet-600"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                  aria-label="Калон кардан"
                  className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-white"
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Гардондан 90°"
                  className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-white"
                >
                  <RotateCw size={15} />
                </button>
              </div>
            </>
          ) : (
            <>
              <Avatar src={currentAvatarUrl} name={fullName} size={108} />
              <p className="text-xs text-slate-500 dark:text-[#9398B0] text-center">
                Расмро аз дастгоҳ интихоб кунед ё инҷо кашола намоед
                <br />
                <span className="text-[11px] opacity-80">JPG, PNG, WebP, GIF · то 25 МБ</span>
              </p>
            </>
          )}
        </div>

        {/* Source Picker Actions — using native <label> for 100% mobile & iframe reliability */}
        {!cameraActive && (
          <div className="grid grid-cols-2 gap-2.5">
            <label
              htmlFor={fileInputId}
              className={`min-h-[42px] rounded-xl bg-slate-200/80 dark:bg-white/[0.08] hover:bg-slate-300/70 dark:hover:bg-white/15 text-xs font-medium text-slate-900 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer select-none ${
                saving ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <ImagePlus size={15} />
              <span>{hasImage ? 'Расми дигар' : 'Интихоби расм'}</span>
            </label>
            <button
              type="button"
              onClick={startCamera}
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-slate-200/80 dark:bg-white/[0.08] hover:bg-slate-300/70 dark:hover:bg-white/15 text-xs font-medium text-slate-900 dark:text-white flex items-center justify-center gap-1.5"
            >
              <Camera size={15} />
              <span>Аз камера</span>
            </button>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
          {currentAvatarUrl ? (
            <button
              type="button"
              onClick={removeAvatar}
              disabled={saving}
              className="px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-1.5"
            >
              <Trash2 size={14} />
              <span>Нест кардани расм</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-[#A8AEC4] hover:bg-slate-100 dark:hover:bg-white/10"
            >
              Бекор
            </button>
            {hasImage && (
              <button
                type="button"
                onClick={uploadAndSave}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                <span>{saving ? 'Сабт шуда истодааст...' : 'Сабт кардан'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
