import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Radio,
  Gift,
  Coins,
  Heart,
  Send,
  Users,
  X,
  Info,
  Video,
  Square,
} from 'lucide-react';
import type { GiftItem, LiveCommentItem, LiveStreamItem, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { authFetch, requireAuthFetch } from '../lib/firebase';
import { COIN_PACKAGES, GIFT_CATALOG } from '../utils/features';

export function LiveStreamView({
  user,
  onClose,
  onRequireAuth,
  onNotify,
}: {
  user: UserProfile | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}) {
  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [activeStream, setActiveStream] = useState<LiveStreamItem | null>(null);
  const [isHosting, setIsHosting] = useState(false);
  const [title, setTitle] = useState('');
  const [comments, setComments] = useState<LiveCommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [shopOpen, setShopOpen] = useState(false);
  const [coinsBalance, setCoinsBalance] = useState(user?.coinsBalance ?? 0);
  const [catalog, setCatalog] = useState<GiftItem[]>(GIFT_CATALOG);
  const [paymentConfigured, setPaymentConfigured] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const loadStreams = async () => {
    try {
      const res = await authFetch('/api/live/streams');
      const data = await res.json();
      setStreams(Array.isArray(data.streams) ? data.streams : []);
    } catch {
      setStreams([]);
    }
  };

  const loadGiftShop = async () => {
    if (!user) return;
    try {
      const res = await requireAuthFetch('/api/live/gifts');
      const data = await res.json();
      if (res.ok) {
        setCoinsBalance(data.coinsBalance ?? 0);
        setCatalog(Array.isArray(data.catalog) ? data.catalog : GIFT_CATALOG);
        setPaymentConfigured(Boolean(data.paymentGatewayConfigured));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadStreams();
    if (user) loadGiftShop();
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!activeStream) return;
    const loadComments = () => {
      authFetch(`/api/live/streams/${activeStream.id}/comments`)
        .then((r) => r.json())
        .then((d) => setComments(Array.isArray(d.comments) ? d.comments : []))
        .catch(() => {});
    };
    loadComments();
    const id = setInterval(loadComments, 3000);
    return () => clearInterval(id);
  }, [activeStream]);

  const startLive = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/live/streams', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim() || `Эфири мустақими ${user.fullName}` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActiveStream(data.stream);
      setIsHosting(true);

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          mediaStreamRef.current = media;
          if (videoRef.current) videoRef.current.srcObject = media;
        } catch {
          onNotify('Ба камера иҷозат дода нашуд — эфир дар ҳолати чат кушода шуд.');
        }
      }
      loadStreams();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Оғози эфир номуваффақ шуд.');
    }
  };

  const endLive = async () => {
    if (!activeStream) return;
    try {
      await requireAuthFetch(`/api/live/streams/${activeStream.id}/end`, { method: 'POST' });
    } catch {
      // ignore
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setActiveStream(null);
    setIsHosting(false);
    loadStreams();
    onNotify('Прямой эфир анҷом ёфт.');
  };

  const joinStream = async (stream: LiveStreamItem) => {
    setActiveStream(stream);
    setIsHosting(stream.hostId === user?.id);
    try {
      const res = await authFetch(`/api/live/streams/${stream.id}/join`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setActiveStream((s) => (s ? { ...s, viewersCount: data.viewersCount ?? s.viewersCount } : s));
      }
    } catch {
      // ignore
    }
  };

  const sendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!activeStream || !commentText.trim()) return;
    try {
      const res = await requireAuthFetch(`/api/live/streams/${activeStream.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setComments((prev) => [...prev, data.comment]);
        setCommentText('');
      }
    } catch {
      onNotify('Шарҳ фиристода нашуд.');
    }
  };

  const sendLike = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!activeStream) return;
    try {
      const res = await requireAuthFetch(`/api/live/streams/${activeStream.id}/like`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setActiveStream((s) => (s ? { ...s, likesCount: data.likesCount ?? s.likesCount } : s));
      }
    } catch {
      // ignore
    }
  };

  const sendGift = async (gift: GiftItem) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!activeStream) return;
    try {
      const res = await requireAuthFetch(`/api/live/streams/${activeStream.id}/gift`, {
        method: 'POST',
        body: JSON.stringify({ giftCode: gift.code }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Фиристодани туҳфа номуваффақ шуд.');
        return;
      }
      setCoinsBalance(data.coinsBalance ?? coinsBalance);
      setActiveStream((s) => (s ? { ...s, giftsTotalCoins: s.giftsTotalCoins + gift.coins } : s));
      setShopOpen(false);
      onNotify(`${gift.emoji} ${gift.name} фиристода шуд!`);
    } catch {
      onNotify('Фиристодани туҳфа иҷро нашуд.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07070D] text-white flex flex-col">
      <header className="h-14 px-4 border-b border-white/10 flex items-center justify-between bg-black/50 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => (isHosting ? endLive() : onClose())}
            aria-label="Бозгашт"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10"
          >
            <ArrowLeft size={20} />
          </button>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-[11px] font-bold uppercase">
            <Radio size={12} /> Live
          </span>
          <h1 className="text-sm font-bold truncate">
            {activeStream ? activeStream.title : 'Прямой эфир'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!user) return onRequireAuth();
              loadGiftShop();
              setShopOpen(true);
            }}
            className="px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 tabular-nums"
          >
            <Coins size={14} />
            <span>{coinsBalance}</span>
          </button>
        </div>
      </header>

      {activeStream ? (
        <div className="relative flex-1 flex flex-col overflow-hidden">
          {isHosting ? (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover bg-black"
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-br from-violet-950 via-[#0B0C14] to-rose-950 px-6 text-center space-y-3">
              <Avatar src={activeStream.host.avatarUrl} name={activeStream.host.fullName} size={88} />
              <h2 className="text-xl font-bold">{activeStream.host.fullName}</h2>
              <p className="text-sm text-white/70">{activeStream.title}</p>
              <span className="text-xs px-3 py-1 rounded-full bg-white/10 text-white/80">
                Пахши зинда • Тамошобинон: {activeStream.viewersCount}
              </span>
            </div>
          )}

          {/* Top Stats Overlay */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md text-xs font-semibold tabular-nums">
              <Users size={13} /> {activeStream.viewersCount}
              <span className="text-white/40">•</span>
              <Heart size={13} className="text-rose-400" /> {activeStream.likesCount}
              <span className="text-white/40">•</span>
              <Coins size={13} className="text-amber-400" /> {activeStream.giftsTotalCoins}
            </div>
            {isHosting && (
              <button
                type="button"
                onClick={endLive}
                className="pointer-events-auto px-3.5 py-1.5 rounded-full bg-rose-600 text-xs font-bold flex items-center gap-1.5"
              >
                <Square size={12} className="fill-white" /> Қатъ
              </button>
            )}
          </div>

          {/* Live Chat Overlay */}
          <div className="absolute inset-x-0 bottom-0 p-3 space-y-2 bg-gradient-to-t from-black/90 via-black/55 to-transparent">
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-12">
              {comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2 text-xs">
                  <Avatar src={c.author.avatarUrl} name={c.author.fullName} size={22} />
                  <div className="rounded-xl bg-black/50 px-2.5 py-1">
                    <span className="font-bold text-violet-300 mr-1.5">{c.author.username}</span>
                    <span className="text-white/95">{c.body}</span>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={sendComment} className="flex items-center gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Шарҳ дар эфир..."
                className="flex-1 min-h-[42px] px-4 rounded-full bg-white/15 backdrop-blur-md text-sm text-white placeholder:text-white/60 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!user) return onRequireAuth();
                  loadGiftShop();
                  setShopOpen(true);
                }}
                aria-label="Туҳфа фиристодан"
                className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-pink-500 text-white flex items-center justify-center shrink-0"
              >
                <Gift size={18} />
              </button>
              <button
                type="button"
                onClick={sendLike}
                aria-label="Лайк"
                className="w-10 h-10 rounded-full bg-rose-600/85 text-white flex items-center justify-center shrink-0"
              >
                <Heart size={18} fill="white" />
              </button>
              <button
                type="submit"
                aria-label="Фиристодан"
                className="w-10 h-10 rounded-full yt-gradient-btn text-white flex items-center justify-center shrink-0"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto space-y-5">
          {/* Start Live Broadcast Card */}
          <div className="rounded-3xl bg-gradient-to-br from-violet-900/50 via-[#121422] to-rose-900/40 border border-white/10 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-600 flex items-center justify-center">
                <Video size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold">Оғози прямой эфир</h2>
                <p className="text-xs text-white/65">Бо тамошобинон мустақим сӯҳбат кунед ва туҳфа гиред</p>
              </div>
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Мавзӯи эфир (масалан: Саволу ҷавоб бо обуначиён)"
              className="w-full min-h-[42px] rounded-xl bg-black/40 border border-white/15 px-3.5 text-sm text-white placeholder:text-white/45 outline-none"
            />
            <button
              type="button"
              onClick={startLive}
              className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-rose-600 to-fuchsia-600 text-sm font-bold flex items-center justify-center gap-2 shadow-lg"
            >
              <Radio size={17} />
              <span>Оғоз кардани эфир</span>
            </button>
          </div>

          {/* Gift Shop preview shortcut */}
          <button
            type="button"
            onClick={() => {
              if (!user) return onRequireAuth();
              loadGiftShop();
              setShopOpen(true);
            }}
            className="w-full rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between hover:bg-white/10"
          >
            <div className="flex items-center gap-3">
              <Gift size={20} className="text-amber-400" />
              <div className="text-left">
                <p className="text-sm font-bold">Мағозаи туҳфаҳои эфир</p>
                <p className="text-xs text-white/60">Тавозуни шумо: {coinsBalance} танга</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-violet-300">Кушодан</span>
          </button>

          {/* Active Streams strictly from PostgreSQL */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-white/85">Эфирҳои воқеӣ</h3>
            {streams.length === 0 ? (
              <div className="py-12 text-center text-sm text-white/55 rounded-2xl bg-white/[0.03] border border-white/10">
                Ҳоло ягон прямой эфир фаъол нест. Аввалин эфирро оғоз кунед!
              </div>
            ) : (
              streams.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => joinStream(st)}
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10 text-left hover:bg-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={st.host.avatarUrl} name={st.host.fullName} size={46} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold truncate">{st.title}</span>
                        {st.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-[9px] font-bold uppercase shrink-0">
                            LIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/60 truncate">
                        @{st.host.username} • {st.viewersCount} тамошобин
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-amber-300 flex items-center gap-1 shrink-0 tabular-nums">
                    <Coins size={13} /> {st.giftsTotalCoins}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Gift Shop & Coin Balance Modal */}
      {shopOpen && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-[#111320] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift size={19} className="text-amber-400" />
                <h3 className="text-base font-bold">Туҳфаҳои прямой эфир</h3>
              </div>
              <button type="button" onClick={() => setShopOpen(false)}>
                <X size={19} className="text-white/70" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-amber-500/15 border border-amber-400/30 px-4 py-3">
              <span className="text-xs text-amber-200">Тавозуни ҷорӣ</span>
              <span className="text-lg font-extrabold text-amber-300 flex items-center gap-1.5 tabular-nums">
                <Coins size={18} /> {coinsBalance} танга
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {catalog.map((g) => (
                <button
                  key={g.code}
                  type="button"
                  onClick={() =>
                    activeStream
                      ? sendGift(g)
                      : onNotify('Барои фиристодани туҳфа ба ягон эфир ворид шавед.')
                  }
                  className="rounded-2xl bg-white/[0.06] hover:bg-violet-600/30 border border-white/10 p-2.5 text-center space-y-1 transition-colors"
                >
                  <div className="text-2xl">{g.emoji}</div>
                  <p className="text-[10px] font-semibold truncate">{g.name}</p>
                  <p className="text-[10px] text-amber-300 font-bold tabular-nums">{g.coins}</p>
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-xs font-bold text-white/80">Бастаҳои тангаҳо</p>
              <div className="grid grid-cols-2 gap-2">
                {COIN_PACKAGES.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() =>
                      onNotify(
                        paymentConfigured
                          ? 'Пуркунии ҳисоб тавассути системаи пардохт иҷро мешавад.'
                          : 'Системаи пардохти онлайн (корт/ҳамён) ҳанӯз пайваст нашудааст.',
                      )
                    }
                    className="rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2.5 text-left hover:border-amber-400/40"
                  >
                    <p className="text-sm font-bold text-amber-300 tabular-nums">
                      {pkg.coins} танга {pkg.bonus && <span className="text-[10px] text-emerald-400">{pkg.bonus}</span>}
                    </p>
                    <p className="text-[11px] text-white/60">{pkg.priceLabel}</p>
                  </button>
                ))}
              </div>
              {!paymentConfigured && (
                <div className="flex items-start gap-2 rounded-xl bg-sky-500/10 border border-sky-400/30 px-3 py-2 text-[11px] text-sky-200 leading-relaxed">
                  <Info size={14} className="shrink-0 mt-0.5" />
                  <span>
                    Барои хариди воқеии тангаҳо бо пул пайваст кардани шлюзи пардохт (Stripe / DC / Alif) лозим аст. Ҳеҷ тангаи қалбакӣ илова намешавад.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
