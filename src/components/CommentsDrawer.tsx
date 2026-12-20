import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Send,
  Heart,
  MoreHorizontal,
  Pencil,
  Trash2,
  AtSign,
  Flag,
  Image as ImageIcon,
  Search,
  Check,
  Pin,
  Smile,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { CommentItem, GifItem, PostItem } from '../types';
import { Avatar } from './Avatar';
import { authFetch, requireAuthFetch } from '../lib/firebase';
import { formatRelativeTime } from '../utils/analytics';

const QUICK_EMOJIS = ['❤️', '🔥', '😂', '👏', '👍'];
const MORE_EMOJIS = ['😍', '🤩', '😮', '😢', '🙌', '💯', '✨', '🙏', '🥳', '😎', '🇹🇯', '🎉'];

export function CommentsDrawer({
  post,
  currentUserId,
  onClose,
  onRequireAuth,
  onCommentCountChange,
  onNotify,
}: {
  post: PostItem | null;
  currentUserId?: number;
  onClose: () => void;
  onRequireAuth: () => void;
  onCommentCountChange: (postId: number, delta: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editingComment, setEditingComment] = useState<CommentItem | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  // GIF, Image & Emoji attachments
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentType, setAttachmentType] = useState<'' | 'image' | 'gif'>('');
  const [gifOpen, setGifOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifNote, setGifNote] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!post) return;
    let cancelled = false;
    setLoading(true);
    setOpenMenuId(null);
    setEditingComment(null);
    setAttachmentUrl('');
    setAttachmentType('');
    setGifOpen(false);
    setEmojiOpen(false);
    authFetch(`/api/posts/${post.id}/comments?sort=${sort}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setComments(data.comments ?? []);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post, sort]);

  useEffect(() => {
    if (!gifOpen) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setGifLoading(true);
      fetch(`/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`)
        .then((r) => r.json())
        .then((d) => {
          if (cancelled) return;
          setGifs(Array.isArray(d.gifs) ? d.gifs : []);
          setGifNote(typeof d.note === 'string' ? d.note : '');
        })
        .catch(() => {
          if (!cancelled) setGifs([]);
        })
        .finally(() => {
          if (!cancelled) setGifLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [gifOpen, gifQuery]);

  // Group top-level vs nested replies
  const { rootComments, repliesByParent } = useMemo(() => {
    const roots: CommentItem[] = [];
    const map = new Map<number, CommentItem[]>();
    for (const c of comments) {
      if (c.parentId) {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      } else {
        roots.push(c);
      }
    }
    return { rootComments: roots, repliesByParent: map };
  }, [comments]);

  if (!post) return null;

  const isPostOwner = currentUserId === post.authorId;

  const uploadCommentImage = async (dataUrl: string, kind: 'image' | 'gif') => {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Тасвир бор нашуд.');
      setAttachmentUrl(data.url);
      setAttachmentType(kind);
      setGifOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Тасвир бор нашуд.');
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('Ҳаҷми тасвир бояд камтар аз 10 МБ бошад.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const kind = file.type === 'image/gif' ? 'gif' : 'image';
      uploadCommentImage(String(reader.result), kind);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    const clean = text.trim();

    if (editingComment) {
      if (!clean) return;
      setSubmitting(true);
      try {
        const res = await requireAuthFetch(`/api/comments/${editingComment.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ body: clean }),
        });
        if (!res.ok) throw new Error('Таҳрир нашуд.');
        setComments((prev) =>
          prev.map((item) =>
            item.id === editingComment.id ? { ...item, body: clean, updatedAt: new Date().toISOString() } : item,
          ),
        );
        setEditingComment(null);
        setText('');
        onNotify('Шарҳ таҳрир шуд.');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Таҳрир нашуд.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!clean && !attachmentUrl) return;
    setSubmitting(true);
    try {
      const parentId = replyTo ? (replyTo.parentId ?? replyTo.id) : null;
      const res = await requireAuthFetch(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: clean,
          parentId,
          attachmentUrl,
          attachmentType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Шарҳ сабт нашуд.');
      setComments((prev) => [data.comment, ...prev]);
      if (parentId) {
        setExpandedThreads((prev) => new Set(prev).add(parentId));
      }
      setText('');
      setReplyTo(null);
      setAttachmentUrl('');
      setAttachmentType('');
      setGifOpen(false);
      setEmojiOpen(false);
      onCommentCountChange(post.id, 1);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Шарҳ сабт нашуд.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (c: CommentItem) => {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/comments/${c.id}/like`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setComments((prev) =>
          prev.map((item) =>
            item.id === c.id ? { ...item, likedByMe: data.liked, likesCount: data.likesCount } : item,
          ),
        );
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const handlePin = async (c: CommentItem) => {
    setOpenMenuId(null);
    try {
      const res = await requireAuthFetch(`/api/comments/${c.id}/pin`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Пин карда нашуд.');
      setComments((prev) =>
        prev
          .map((item) =>
            item.id === c.id
              ? { ...item, isPinned: data.isPinned }
              : data.isPinned
              ? { ...item, isPinned: false }
              : item,
          )
          .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))),
      );
      onNotify(data.isPinned ? 'Шарҳ пин карда шуд.' : 'Пин бекор шуд.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Пин карда нашуд.');
    }
  };

  const handleDelete = async (c: CommentItem) => {
    setOpenMenuId(null);
    try {
      const res = await requireAuthFetch(`/api/comments/${c.id}`, { method: 'DELETE' });
      if (res.ok) {
        setComments((prev) => prev.filter((item) => item.id !== c.id));
        onCommentCountChange(post.id, -1);
        onNotify('Шарҳ нест карда шуд.');
      }
    } catch {
      onNotify('Шарҳ нест карда нашуд.');
    }
  };

  const handleMention = (c: CommentItem) => {
    setOpenMenuId(null);
    const mention = `@${c.author.username} `;
    setText((prev) => (prev.startsWith(mention) ? prev : `${mention}${prev}`));
    setReplyTo(c);
    inputRef.current?.focus();
  };

  const handleEdit = (c: CommentItem) => {
    setOpenMenuId(null);
    setEditingComment(c);
    setReplyTo(null);
    setText(c.body);
    inputRef.current?.focus();
  };

  const handleReport = async (c: CommentItem) => {
    setOpenMenuId(null);
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'comment', targetId: c.id, reason: 'Inappropriate Content' }),
      });
      if (res.ok) onNotify('Гузориш фиристода шуд.');
    } catch {
      onNotify('Гузориш фиристода нашуд.');
    }
  };

  const toggleThread = (parentId: number) => {
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  };

  const renderComment = (c: CommentItem, isReply = false) => {
    const isAuthor = currentUserId === c.authorId;
    const menuOpen = openMenuId === c.id;
    const replies = !isReply ? repliesByParent.get(c.id) ?? [] : [];
    const expanded = expandedThreads.has(c.id);

    return (
      <div key={c.id} className={isReply ? 'ml-10 mt-2.5' : ''}>
        <div className="flex gap-2.5">
          <Avatar src={c.author.avatarUrl} name={c.author.fullName} size={isReply ? 28 : 36} />
          <div className="min-w-0 flex-1">
            {c.isPinned && (
              <div className="mb-0.5 flex items-center gap-1 text-[10.5px] font-bold text-violet-600 dark:text-violet-400">
                <Pin className="h-3 w-3 fill-violet-500" />
                <span>Пин шудааст</span>
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="truncate font-bold text-slate-900 dark:text-white">
                    @{c.author.username}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400 dark:text-[#7E849C]">
                    {formatRelativeTime(c.createdAt)}
                  </span>
                </div>
                {c.body && (
                  <p className="mt-0.5 break-words text-[13.5px] leading-snug text-slate-800 dark:text-[#E7E9F5]">
                    {c.body}
                  </p>
                )}
              </div>

              <div className="relative flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOpenMenuId(menuOpen ? null : c.id)}
                  aria-label="Имконоти шарҳ"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <MoreHorizontal size={16} />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-7 z-30 w-44 rounded-2xl border border-slate-200 bg-white py-1 text-xs shadow-xl dark:border-white/10 dark:bg-[#171929]">
                    <button
                      type="button"
                      onClick={() => handleMention(c)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-slate-700 hover:bg-slate-100 dark:text-[#E2E4F0] dark:hover:bg-white/5"
                    >
                      <AtSign size={14} className="text-violet-500" />
                      <span>Упоминят (@)</span>
                    </button>
                    {isPostOwner && !isReply && (
                      <button
                        type="button"
                        onClick={() => handlePin(c)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-slate-700 hover:bg-slate-100 dark:text-[#E2E4F0] dark:hover:bg-white/5"
                      >
                        <Pin size={14} className="text-fuchsia-500" />
                        <span>{c.isPinned ? 'Бекор кардани пин' : 'Пин кардан'}</span>
                      </button>
                    )}
                    {isAuthor && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleEdit(c)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-slate-700 hover:bg-slate-100 dark:text-[#E2E4F0] dark:hover:bg-white/5"
                        >
                          <Pencil size={14} className="text-sky-500" />
                          <span>Редактироват</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-rose-600 hover:bg-slate-100 dark:text-rose-400 dark:hover:bg-white/5"
                        >
                          <Trash2 size={14} />
                          <span>Удалит</span>
                        </button>
                      </>
                    )}
                    {!isAuthor && (
                      <button
                        type="button"
                        onClick={() => handleReport(c)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-amber-600 hover:bg-slate-100 dark:text-amber-400 dark:hover:bg-white/5"
                      >
                        <Flag size={14} />
                        <span>Гузориш</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {c.attachmentUrl && (
              <div className="relative mt-2 inline-block max-w-[210px] overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-100 dark:border-white/10 dark:bg-white/5">
                <img
                  src={c.attachmentUrl}
                  alt={c.attachmentType === 'gif' ? 'GIF' : 'Тасвир'}
                  className="max-h-44 w-full object-cover"
                />
                {c.attachmentType === 'gif' && (
                  <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-white">
                    GIF
                  </span>
                )}
              </div>
            )}

            <div className="mt-1.5 flex items-center justify-between pr-1 text-xs text-slate-500 dark:text-[#9398B0]">
              <button
                type="button"
                onClick={() => {
                  setReplyTo(c);
                  setEditingComment(null);
                  inputRef.current?.focus();
                }}
                className="font-semibold hover:text-slate-900 dark:hover:text-white"
              >
                Ҷавоб додан
              </button>
              <button
                type="button"
                onClick={() => handleLike(c)}
                className={`flex items-center gap-1 font-semibold ${
                  c.likedByMe ? 'text-rose-500' : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Heart size={14} fill={c.likedByMe ? 'currentColor' : 'none'} />
                <span className="tabular-nums">{c.likesCount}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible nested replies (PDF #31-33) */}
        {replies.length > 0 && (
          <div className="mt-1.5">
            {expanded && replies.map((rep) => renderComment(rep, true))}
            <button
              type="button"
              onClick={() => toggleThread(c.id)}
              className="ml-12 mt-1.5 flex items-center gap-1 text-xs font-bold text-violet-600 hover:underline dark:text-violet-400"
            >
              <span>
                {expanded ? 'Пинҳон кардани ҷавобҳо' : `Дидани ҷавобҳо (${replies.length})`}
              </span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center">
      <div
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl dark:border-white/10 dark:bg-[#0F101A]"
        role="dialog"
        aria-modal="true"
        aria-label="Шарҳҳо"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />

        {/* Header with Машҳур / Нав tabs (PDF #33) */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">Шарҳҳо</h3>
            <span className="text-xs font-semibold text-slate-400 tabular-nums">{comments.length}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSort('top')}
                className={`pb-0.5 transition ${
                  sort === 'top'
                    ? 'border-b-2 border-violet-600 text-slate-900 dark:text-white'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                Машҳур
              </button>
              <button
                type="button"
                onClick={() => setSort('new')}
                className={`pb-0.5 transition ${
                  sort === 'new'
                    ? 'border-b-2 border-violet-600 text-slate-900 dark:text-white'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                Нав
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Пӯшидани шарҳҳо"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Comments list */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
              ))}
            </div>
          ) : rootComments.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-[#9398B0]">
              Ҳоло шарҳ нест. Аввалин шуда нависед ё GIF фиристед!
            </p>
          ) : (
            rootComments.map((c) => renderComment(c))
          )}
        </div>

        {/* GIF Picker */}
        {gifOpen && (
          <div className="max-h-56 space-y-2 overflow-y-auto border-t border-slate-200 bg-slate-50 p-3 dark:border-white/[0.08] dark:bg-[#131524]">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Ҷустуҷӯи GIF..."
                className="w-full rounded-xl bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none dark:bg-white/10 dark:text-white"
              />
            </div>
            {gifNote && <p className="text-[10px] text-slate-500 dark:text-white/50">{gifNote}</p>}
            {gifLoading ? (
              <p className="py-3 text-center text-xs text-slate-400">Ҷустуҷӯ...</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {gifs.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setAttachmentUrl(g.url);
                      setAttachmentType('gif');
                      setGifOpen(false);
                    }}
                    className="aspect-square overflow-hidden rounded-xl bg-slate-200/70 hover:ring-2 hover:ring-violet-500 dark:bg-white/10"
                  >
                    <img src={g.previewUrl || g.url} alt={g.title} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Extra Emoji Popover */}
        {emojiOpen && (
          <div className="flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#131524]">
            {MORE_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setText((prev) => `${prev}${em}`)}
                className="rounded-xl bg-white p-1.5 text-xl shadow-sm hover:scale-110 dark:bg-white/10"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Quick Emoji Bar (PDF #33) */}
        {post.commentsEnabled && (
          <div className="flex items-center justify-around border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 dark:border-white/[0.05] dark:bg-[#11121D]">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setText((prev) => `${prev}${em}`);
                  inputRef.current?.focus();
                }}
                className="rounded-full p-1 text-xl transition hover:scale-125"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="space-y-2 border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/[0.08] dark:bg-[#0F101A]"
        >
          {(replyTo || editingComment) && (
            <div className="flex items-center justify-between px-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              <span>{editingComment ? 'Таҳрири шарҳ' : `Ҷавоб ба @${replyTo?.author.username}`}</span>
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null);
                  setEditingComment(null);
                  setText('');
                }}
                className="hover:underline"
              >
                Бекор
              </button>
            </div>
          )}

          {attachmentUrl && (
            <div className="relative inline-block">
              <img src={attachmentUrl} alt="Замима" className="h-16 rounded-xl border border-violet-300 object-cover" />
              <button
                type="button"
                onClick={() => {
                  setAttachmentUrl('');
                  setAttachmentType('');
                }}
                aria-label="Нест кардани тасвир"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white"
              >
                <X size={11} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <Avatar src="" name="You" size={32} />
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={post.commentsEnabled ? 'Шарҳ нависед...' : 'Шарҳгузорӣ хомӯш аст'}
              disabled={!post.commentsEnabled}
              className="min-h-[40px] flex-1 rounded-full bg-slate-100 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 dark:bg-white/[0.07] dark:text-white"
            />
            {!editingComment && (
              <>
                <button
                  type="button"
                  disabled={!post.commentsEnabled}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Ирсоли тасвир"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
                >
                  <ImageIcon size={18} />
                </button>
                <button
                  type="button"
                  disabled={!post.commentsEnabled}
                  onClick={() => {
                    setEmojiOpen(false);
                    setGifOpen((v) => !v);
                  }}
                  aria-label="Интихоби GIF"
                  className={`rounded-lg border px-1.5 py-0.5 text-[10px] font-black transition ${
                    gifOpen
                      ? 'border-violet-600 bg-violet-600 text-white'
                      : 'border-violet-400 text-violet-600 dark:text-violet-300'
                  }`}
                >
                  GIF
                </button>
                <button
                  type="button"
                  disabled={!post.commentsEnabled}
                  onClick={() => {
                    setGifOpen(false);
                    setEmojiOpen((v) => !v);
                  }}
                  aria-label="Эмоҷӣ"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-amber-500 hover:bg-amber-50 dark:hover:bg-white/10"
                >
                  <Smile size={19} />
                </button>
                <input ref={fileInputRef} type="file" accept="image/*,image/gif" onChange={handleImagePick} className="hidden" />
              </>
            )}
            <button
              type="submit"
              disabled={submitting || (!text.trim() && !attachmentUrl) || !post.commentsEnabled}
              aria-label="Ирсоли шарҳ"
              className="yt-gradient-btn flex h-9 w-9 items-center justify-center rounded-full text-white shadow disabled:opacity-40"
            >
              {editingComment ? <Check size={16} /> : <Send size={15} />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
