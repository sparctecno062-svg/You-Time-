import React, { useEffect, useState } from 'react';
import { X, Send, Link2, Search, Check, Share2 } from 'lucide-react';
import type { PostItem, ShareRecipient } from '../types';
import { Avatar } from './Avatar';
import { authFetch, requireAuthFetch } from '../lib/firebase';

export function ShareSheet({
  post,
  currentUserId,
  onClose,
  onRequireAuth,
  onShared,
  onNotify,
}: {
  post: PostItem | null;
  currentUserId?: number;
  onClose: () => void;
  onRequireAuth: () => void;
  onShared: (postId: number, sharesCount: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [recipients, setRecipients] = useState<ShareRecipient[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<Set<number>>(new Set());
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!post) return;
    setSentIds(new Set());
    setNote('');
    setQuery('');
    if (!currentUserId) {
      setRecipients([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    requireAuthFetch('/api/share/recipients')
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setRecipients(Array.isArray(d.recipients) ? d.recipients : []);
      })
      .catch(() => {
        if (!cancelled) setRecipients([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post, currentUserId]);

  if (!post) return null;

  const filtered = recipients.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return r.username.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q);
  });

  const handleSendTo = async (rec: ShareRecipient) => {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    setSendingId(rec.id);
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}/share-to`, {
        method: 'POST',
        body: JSON.stringify({ targetUserId: rec.id, note: note.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Фиристода нашуд.');
      setSentIds((prev) => new Set(prev).add(rec.id));
      if (typeof data.sharesCount === 'number') onShared(post.id, data.sharesCount);
      onNotify(`Ба @${rec.username} фиристода шуд!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Фиристода нашуд.');
    } finally {
      setSendingId(null);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?u=${encodeURIComponent(post.author.username)}&p=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Пайванди видео нусхабардорӣ шуд.');
    } catch {
      onNotify(url);
    }
    try {
      const res = await authFetch(`/api/posts/${post.id}/share`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && typeof data.sharesCount === 'number') onShared(post.id, data.sharesCount);
    } catch {
      // ignore
    }
  };

  const handleSystemShare = async () => {
    const url = `${window.location.origin}/?u=${encodeURIComponent(post.author.username)}&p=${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `YouTime — @${post.author.username}`, text: post.caption || 'Видео дар YouTime', url });
        const res = await authFetch(`/api/posts/${post.id}/share`, { method: 'POST' });
        const data = await res.json();
        if (res.ok && typeof data.sharesCount === 'number') onShared(post.id, data.sharesCount);
      } catch {
        // cancelled
      }
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="w-full sm:max-w-md max-h-[82vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Фиристодан"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mt-2.5 sm:hidden" />
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/[0.08]">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Send size={16} className="text-violet-600" />
            <span>Фиристодани видео</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Пӯшидан"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & optional message */}
        <div className="p-3 space-y-2 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ҷустуҷӯи обунаҳо ва чатҳо..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white outline-none"
            />
          </div>
          {currentUserId && (
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Паёми кӯтоҳ ҳамроҳи видео (ихтиёрӣ)..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none"
            />
          )}
        </div>

        {/* Recipients list */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {!currentUserId ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-[#9398B0]">
                Барои фиристодан ба обунаҳо ва чатҳо, ба аккаунт ворид шавед.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
                className="px-4 py-2 rounded-full yt-gradient-btn text-white text-xs font-semibold"
              >
                Воридшавӣ
              </button>
            </div>
          ) : loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-[#9398B0]">
              Ҳоло обуна ё сӯҳбати қаблӣ ёфт нашуд.
            </p>
          ) : (
            filtered.map((rec) => {
              const sent = sentIds.has(rec.id);
              const sending = sendingId === rec.id;
              return (
                <div key={rec.id} className="flex items-center justify-between gap-3 py-1.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={rec.avatarUrl} name={rec.fullName} size={42} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{rec.fullName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#9398B0] truncate">
                        @{rec.username} · {rec.relation === 'chat' ? 'Чат' : rec.relation === 'following' ? 'Обуна' : 'Корбар'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={sent || sending}
                    onClick={() => handleSendTo(rec)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 transition-all ${
                      sent
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'yt-gradient-btn text-white shadow-sm disabled:opacity-60'
                    }`}
                  >
                    {sent ? (
                      <>
                        <Check size={13} /> Фиристода шуд
                      </>
                    ) : sending ? (
                      '...'
                    ) : (
                      <>
                        <Send size={12} /> Фиристодан
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom quick actions */}
        <div className="grid grid-cols-2 gap-2 p-3 border-t border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[42px] rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-white flex items-center justify-center gap-2"
          >
            <Link2 size={15} /> Нусхаи пайванд
          </button>
          <button
            type="button"
            onClick={handleSystemShare}
            className="min-h-[42px] rounded-xl yt-gradient-btn text-xs font-semibold text-white flex items-center justify-center gap-2"
          >
            <Share2 size={15} /> Мубодила
          </button>
        </div>
      </div>
    </div>
  );
}
