import React, { useEffect, useRef, useState } from 'react';
import { X, BarChart3, Clock, Eye, Users, Globe2, Image as ImageIcon, Check, EyeOff, Share2 } from 'lucide-react';
import type { PostAnalyticsData, PostItem } from '../types';
import { requireAuthFetch } from '../lib/firebase';
import { formatCompact, formatDuration, formatRelativeTime } from '../utils/analytics';
import { Avatar } from './Avatar';

export function PostAnalyticsModal({
  post,
  onClose,
}: {
  post: PostItem | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<PostAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!post) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    requireAuthFetch(`/api/posts/${post.id}/analytics`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Аналитика бор нашуд.');
        return json as PostAnalyticsData;
      })
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Хатогӣ');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post]);

  if (!post) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 overflow-hidden shadow-2xl">
        <header className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-violet-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Аналитикаи видео</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Пӯшидан" className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center">
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-2xl bg-slate-100 dark:bg-white/5 animate-pulse" />)}
            </div>
          ) : error || !data ? (
            <p className="py-10 text-center text-sm text-rose-500">{error || 'Маълумот дастрас нест.'}</p>
          ) : (
            <>
              {/* Post header */}
              <div className="flex items-center gap-3 rounded-2xl bg-slate-50 dark:bg-white/[0.04] p-3">
                <div className="w-14 h-16 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                  {post.coverUrl || post.mediaUrl ? (
                    /\.(mp4|webm|mov)$/i.test(post.coverUrl || post.mediaUrl) ? (
                      <video src={post.mediaUrl} muted className="w-full h-full object-cover" />
                    ) : (
                      <img src={post.coverUrl || post.mediaUrl} alt="" className="w-full h-full object-cover" />
                    )
                  ) : null}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                    {data.post.caption || 'Бе тавсиф'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#9398B0] flex items-center gap-1">
                    <Clock size={11} />
                    Нашр: {new Date(data.post.createdAt).toLocaleString('tg-TJ')}
                  </p>
                </div>
              </div>

              {/* Core KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                {[
                  ['Просмотр', formatCompact(data.post.viewsCount), <Eye size={14} className="text-violet-500" />],
                  ['Аккаунтҳои дида', formatCompact(data.uniqueViewersCount), <Users size={14} className="text-sky-500" />],
                  ['Вақти миёна', formatDuration(data.avgWatchSeconds), <Clock size={14} className="text-fuchsia-500" />],
                  ['Пурра дидаанд', `${data.completionRate}%`, <BarChart3 size={14} className="text-emerald-500" />],
                ].map(([label, val, icon]) => (
                  <div key={label as string} className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-white/[0.06] p-3">
                    <div className="flex justify-center mb-1">{icon}</div>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">{val}</p>
                    <p className="text-[10px] text-slate-500 dark:text-[#9398B0]">{label}</p>
                  </div>
                ))}
              </div>

              {/* Engagement Strip */}
              <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                {[
                  ['Лайк', data.post.likesCount],
                  ['Шарҳ', data.post.commentsCount],
                  ['Шаре', data.post.sharesCount],
                  ['Захира', data.post.savesCount],
                  ['Репост', data.post.repostsCount],
                ].map(([lbl, n]) => (
                  <div key={lbl as string} className="rounded-xl bg-violet-50/70 dark:bg-violet-500/10 py-2">
                    <p className="font-bold text-slate-900 dark:text-white tabular-nums">{formatCompact(Number(n))}</p>
                    <p className="text-[10px] text-slate-500 dark:text-[#9398B0]">{lbl}</p>
                  </div>
                ))}
              </div>

              {/* Countries */}
              <div className="rounded-2xl border border-slate-100 dark:border-white/[0.08] p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe2 size={14} className="text-sky-500" /> Аз кадом давлатҳо
                </p>
                {data.countries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">Ҳоло маълумот ҷамъ нашудааст.</p>
                ) : (
                  data.countries.map((c) => (
                    <div key={c.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 dark:text-[#D5D8E8]">{c.label}</span>
                        <span className="font-mono tabular-nums text-slate-500">{c.percent}% ({c.count})</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full" style={{ width: `${c.percent}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Gender & Age */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-100 dark:border-white/[0.08] p-3.5 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Ҷинси тамошобинон</p>
                  {data.genders.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#9398B0]">Маълумоти кофӣ нест.</p>
                  ) : (
                    data.genders.map((g) => (
                      <div key={g.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{g.label}</span>
                          <span className="font-mono tabular-nums">{g.percent}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                          <div className="h-full bg-fuchsia-500 rounded-full" style={{ width: `${g.percent}%` }} />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-2xl border border-slate-100 dark:border-white/[0.08] p-3.5 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Синну сол</p>
                  {data.ages.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#9398B0]">Маълумоти кофӣ нест.</p>
                  ) : (
                    data.ages.map((a) => (
                      <div key={a.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{a.label} сола</span>
                          <span className="font-mono tabular-nums">{a.percent}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                          <div className="h-full bg-violet-500 rounded-full" style={{ width: `${a.percent}%` }} />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Recent viewer accounts */}
              <div className="rounded-2xl border border-slate-100 dark:border-white/[0.08] p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Аккаунтҳои охирин, ки тамошо карданд ({data.recentViewers.length})
                </p>
                {data.recentViewers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">Ҳоло ягон тамошо сабт нашудааст.</p>
                ) : (
                  data.recentViewers.map((v, idx) => (
                    <div key={`${v.id}-${idx}`} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={v.avatarUrl} name={v.fullName} size={32} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{v.fullName}</p>
                          <p className="text-[10px] text-slate-500 truncate">@{v.username} • {v.watchSeconds}с</p>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatRelativeTime(v.viewedAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function PostEditModal({
  post,
  onClose,
  onSaved,
  onNotify,
}: {
  post: PostItem | null;
  onClose: () => void;
  onSaved: (updated: Partial<PostItem> & { id: number }) => void;
  onNotify: (msg: string) => void;
}) {
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [hideLikes, setHideLikes] = useState(false);
  const [hideShares, setHideShares] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!post) return;
    setCaption(post.caption || '');
    setHashtagsText((post.hashtags || []).map((h) => `#${h}`).join(' '));
    setCoverUrl(post.coverUrl || '');
    setHideLikes(Boolean(post.hideLikes));
    setHideShares(Boolean(post.hideShares));
  }, [post]);

  if (!post) return null;

  const handleCoverPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await requireAuthFetch('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: String(reader.result) }),
        });
        const d = await res.json();
        if (res.ok && d.url) setCoverUrl(d.url);
        else throw new Error(d.error || 'Обложка бор нашуд.');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Обложка бор нашуд.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ caption, hashtagsText, coverUrl, hideLikes, hideShares }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Сабт нашуд.');
      onSaved({
        id: post.id,
        caption,
        hashtags: data.hashtags ?? post.hashtags,
        coverUrl,
        hideLikes,
        hideShares,
      });
      onNotify('Тағйирот сабт шуд.');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Сабт нашуд.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-5 space-y-3.5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Таҳрири хештег ва обложка</h3>
          <button type="button" onClick={onClose} aria-label="Пӯшидан">
            <X size={18} className="text-slate-500" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-900 shrink-0">
            {coverUrl || post.mediaUrl ? (
              <img src={coverUrl || post.mediaUrl} alt="" className="w-full h-full object-cover" />
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <ImageIcon size={14} /> Ивази обложка
          </button>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleCoverPick} className="hidden" />
        </div>

        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={3}
          placeholder="Тавсифи видео..."
          className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] p-3 text-sm text-slate-900 dark:text-white outline-none"
        />

        <input
          value={hashtagsText}
          onChange={(e) => setHashtagsText(e.target.value)}
          placeholder="#youtime #тоҷикистон"
          className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
        />

        <div className="space-y-2 text-xs text-slate-700 dark:text-[#D5D8E8]">
          <label className="flex items-center justify-between">
            <span className="flex items-center gap-2"><EyeOff size={14} className="text-rose-500" /> Пинҳон кардани шумораи лайкҳо</span>
            <input type="checkbox" checked={hideLikes} onChange={(e) => setHideLikes(e.target.checked)} className="accent-violet-600 w-4 h-4" />
          </label>
          <label className="flex items-center justify-between">
            <span className="flex items-center gap-2"><Share2 size={14} className="text-sky-500" /> Пинҳон кардани шумораи шаре</span>
            <input type="checkbox" checked={hideShares} onChange={(e) => setHideShares(e.target.checked)} className="accent-violet-600 w-4 h-4" />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-white text-sm font-bold flex items-center justify-center gap-1.5"
        >
          <Check size={16} /> {saving ? 'Дар ҳоли сабт...' : 'Сабт кардан'}
        </button>
      </form>
    </div>
  );
}
