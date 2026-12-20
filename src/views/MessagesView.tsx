import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Camera,
  SquarePen,
  Search,
  Pin,
  Users,
  Mic,
  Square,
  Send,
  Plus,
  Phone,
  Video,
  Check,
  CheckCheck,
  Image as ImageIcon,
  Smile,
  Heart,
  Play,
  Pause,
  X,
  Trash2,
  Loader2,
  UserPlus,
} from 'lucide-react';
import type { ChatMessageItem, ChatNoteItem, ConversationItem, GifItem, UserProfile } from '../types';
import { requireAuthFetch } from '../lib/firebase';
import { Avatar } from '../components/Avatar';
import { formatRelativeTime } from '../utils/analytics';

interface ActivePeer {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  lastSeenAt: string;
  isOnline: boolean;
}

interface TypingEvent {
  conversationId: number;
  userId: number;
  fullName: string;
  isTyping: boolean;
}

interface ReactionEvent {
  conversationId: number;
  messageId: number;
  reactions: Record<string, number[]>;
}

const MINI_WAVE = [32, 68, 44, 88, 56, 78, 36, 94, 52, 70, 40, 82, 60, 46, 74, 38, 64, 50];
const QUICK_CHAT_EMOJIS = ['❤️', '😂', '🔥', '👍', '😍', '🙏', '😮', '👏', '✨', '💯'];

export function MessagesView({
  user,
  initialConvId,
  liveMessage,
  liveTyping,
  liveReaction,
  onClose,
  onUnreadChange,
  onNotify,
}: {
  user: UserProfile;
  initialConvId?: number | null;
  liveMessage?: ChatMessageItem | null;
  liveTyping?: TypingEvent | null;
  liveReaction?: ReactionEvent | null;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activePeers, setActivePeers] = useState<ActivePeer[]>([]);
  const [notes, setNotes] = useState<ChatNoteItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'groups' | 'requests'>('all');

  const [activeConvId, setActiveConvId] = useState<number | null>(initialConvId ?? null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  // Composer state (PDF #29)
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [showGifEmoji, setShowGifEmoji] = useState(false);
  const [gifTab, setGifTab] = useState<'emoji' | 'gif'>('gif');
  const [gifQuery, setGifQuery] = useState('');
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [typingMap, setTypingMap] = useState<Record<number, string>>({});

  // Modals: New Note, New Group / Compose
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTab, setComposeTab] = useState<'dm' | 'group'>('dm');
  const [allUsers, setAllUsers] = useState<ActivePeer[]>([]);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Voice playback state
  const [playingAudioId, setPlayingAudioId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const listBottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);

  const loadConversations = useCallback(async () => {
    try {
      const res = await requireAuthFetch('/api/messages/conversations');
      const data = await res.json();
      if (res.ok) {
        setConversations(data.conversations ?? []);
        setActivePeers(data.activePeers ?? []);
        setNotes(data.notes ?? []);
        if (onUnreadChange) {
          onUnreadChange((data.unreadTotal ?? 0) + (data.requestsCount ?? 0));
        }
      }
    } catch {
      onNotify('Рӯйхати чатҳо бор карда нашуд.');
    } finally {
      setLoadingList(false);
    }
  }, [onNotify, onUnreadChange]);

  const loadMessages = useCallback(async (convId: number) => {
    setLoadingMsgs(true);
    try {
      const res = await requireAuthFetch(`/api/messages/conversations/${convId}`);
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages ?? []);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
        );
      }
    } catch {
      onNotify('Паёмҳо бор карда нашуданд.');
    } finally {
      setLoadingMsgs(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeConvId) loadMessages(activeConvId);
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    listBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingMap]);

  // Real-time incoming message
  useEffect(() => {
    if (!liveMessage) return;
    if (liveMessage.conversationId === activeConvId && liveMessage.id) {
      setMessages((prev) =>
        prev.some((m) => m.id === liveMessage.id) ? prev : [...prev, liveMessage],
      );
    }
    loadConversations();
  }, [liveMessage, activeConvId, loadConversations]);

  // Real-time typing indicator
  useEffect(() => {
    if (!liveTyping) return;
    setTypingMap((prev) => {
      const next = { ...prev };
      if (liveTyping.isTyping) {
        next[liveTyping.conversationId] = liveTyping.fullName || 'Корбар';
      } else {
        delete next[liveTyping.conversationId];
      }
      return next;
    });
    if (liveTyping.isTyping) {
      const id = liveTyping.conversationId;
      setTimeout(() => {
        setTypingMap((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }, 4000);
    }
  }, [liveTyping]);

  // Real-time message reaction
  useEffect(() => {
    if (!liveReaction) return;
    if (liveReaction.conversationId !== activeConvId) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === liveReaction.messageId ? { ...m, reactions: liveReaction.reactions } : m,
      ),
    );
  }, [liveReaction, activeConvId]);

  // GIF search inside chat
  useEffect(() => {
    if (!showGifEmoji || gifTab !== 'gif') return;
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`)
        .then((r) => r.json())
        .then((d) => {
          const list = Array.isArray(d.gifs) ? d.gifs : Array.isArray(d.items) ? d.items : [];
          if (!cancelled) setGifs(list);
        })
        .catch(() => {
          if (!cancelled) setGifs([]);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [showGifEmoji, gifTab, gifQuery]);

  // Recording timer
  useEffect(() => {
    if (!recording) {
      setRecSec(0);
      return;
    }
    const timer = setInterval(() => setRecSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  const openComposeModal = async (tab: 'dm' | 'group' = 'dm') => {
    setComposeTab(tab);
    setComposeOpen(true);
    try {
      const res = await requireAuthFetch('/api/messages/users/list');
      const d = await res.json();
      if (res.ok) setAllUsers(d.users ?? []);
    } catch {
      // ignore
    }
  };

  const emitTyping = (convId: number, isTyping: boolean) => {
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1800) return;
    lastTypingSentRef.current = now;
    requireAuthFetch(`/api/messages/conversations/${convId}/typing`, {
      method: 'POST',
      body: JSON.stringify({ isTyping }),
    }).catch(() => {});
  };

  const sendMessage = async (
    bodyText: string,
    attachmentUrl = '',
    attachmentType = '',
  ) => {
    if (!activeConvId) return;
    if (!bodyText.trim() && !attachmentUrl) return;
    setSending(true);
    try {
      const res = await requireAuthFetch(`/api/messages/conversations/${activeConvId}`, {
        method: 'POST',
        body: JSON.stringify({ body: bodyText.trim(), attachmentUrl, attachmentType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
      );
      setText('');
      emitTyping(activeConvId, false);
      loadConversations();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Паём фиристода нашуд.');
    } finally {
      setSending(false);
    }
  };

  const handleUploadAttachment = async (file: File) => {
    if (!activeConvId) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const upRes = await requireAuthFetch('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: String(reader.result ?? '') }),
        });
        const upData = await upRes.json();
        if (!upRes.ok) throw new Error(upData.error);
        const type = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
          ? 'audio'
          : file.type.startsWith('image/')
          ? 'image'
          : 'file';
        await sendMessage('', upData.url, type);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Файл фиристода нашуд.');
      }
    };
    reader.readAsDataURL(file);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        stream.getTracks().forEach((t) => t.stop());
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const upRes = await requireAuthFetch('/api/uploads', {
              method: 'POST',
              body: JSON.stringify({ dataUrl: String(reader.result ?? '') }),
            });
            const upData = await upRes.json();
            if (upRes.ok && upData.url) {
              await sendMessage('', upData.url, 'audio');
            }
          } catch {
            onNotify('Паёми овозӣ фиристода нашуд.');
          }
        };
        reader.readAsDataURL(blob);
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecording(true);
    } catch {
      onNotify('Иҷозати микрофон дастрас нест.');
    }
  };

  const stopRecording = () => {
    mediaRecRef.current?.stop();
    setRecording(false);
  };

  const toggleReaction = async (msgId: number, emoji = '❤️') => {
    try {
      const res = await requireAuthFetch(`/api/messages/${msgId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      const d = await res.json();
      if (res.ok) {
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, reactions: d.reactions } : m)),
        );
      }
    } catch {
      // ignore
    }
  };

  const startDmWith = async (targetUserId: number) => {
    try {
      const res = await requireAuthFetch('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setComposeOpen(false);
      await loadConversations();
      setActiveConvId(d.conversation.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Чат кушода нашуд.');
    }
  };

  const handleCreateGroup = async () => {
    if (!groupTitle.trim() || selectedMemberIds.length === 0) {
      onNotify('Номи гурӯҳ ва ҳадди ақал як корбарро интихоб кунед.');
      return;
    }
    setCreatingGroup(true);
    try {
      const res = await requireAuthFetch('/api/messages/groups', {
        method: 'POST',
        body: JSON.stringify({ title: groupTitle.trim(), memberIds: selectedMemberIds }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setGroupTitle('');
      setSelectedMemberIds([]);
      setComposeOpen(false);
      await loadConversations();
      setActiveConvId(d.conversation.id);
      onNotify('Гурӯҳ бо муваффақият сохта шуд!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Гурӯҳ сохта нашуд.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleSaveNote = async () => {
    try {
      const res = await requireAuthFetch('/api/messages/notes', {
        method: 'POST',
        body: JSON.stringify({ note: noteDraft.trim() }),
      });
      if (res.ok) {
        setNoteModalOpen(false);
        loadConversations();
        onNotify(noteDraft.trim() ? 'Ёддошт нашр шуд!' : 'Ёддошт нест карда шуд.');
      }
    } catch {
      onNotify('Ёддошт сабт нашуд.');
    }
  };

  const togglePin = async (convId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await requireAuthFetch(`/api/messages/conversations/${convId}/pin`, {
        method: 'POST',
      });
      if (res.ok) loadConversations();
    } catch {
      // ignore
    }
  };

  const handleAcceptRequest = async (convId: number) => {
    try {
      const res = await requireAuthFetch(`/api/messages/conversations/${convId}/accept`, {
        method: 'POST',
      });
      if (res.ok) {
        loadConversations();
        onNotify('Дархост қабул шуд! Акнун озодона чат кунед.');
      }
    } catch {
      onNotify('Дархост қабул нашуд.');
    }
  };

  const handleDeclineRequest = async (convId: number) => {
    try {
      const res = await requireAuthFetch(`/api/messages/conversations/${convId}/decline`, {
        method: 'POST',
      });
      if (res.ok) {
        setActiveConvId(null);
        loadConversations();
        onNotify('Дархост рад карда шуд.');
      }
    } catch {
      onNotify('Дархост рад нашуд.');
    }
  };

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;
  const isIncomingRequest =
    activeConv &&
    activeConv.requestStatus === 'pending' &&
    activeConv.createdById !== null &&
    activeConv.createdById !== user.id;

  const unreadCountTab = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.unreadCount > 0 &&
          !(c.requestStatus === 'pending' && c.createdById !== user.id),
      ).length,
    [conversations, user.id],
  );
  const requestsCountTab = useMemo(
    () =>
      conversations.filter(
        (c) => c.requestStatus === 'pending' && c.createdById !== null && c.createdById !== user.id,
      ).length,
    [conversations, user.id],
  );

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const isReq =
        c.requestStatus === 'pending' && c.createdById !== null && c.createdById !== user.id;
      if (filterTab === 'requests') {
        if (!isReq) return false;
      } else {
        if (isReq) return false;
        if (filterTab === 'unread' && c.unreadCount === 0) return false;
        if (filterTab === 'groups' && !c.isGroup) return false;
      }
      if (q) {
        const hay = `${c.title} ${c.peer.fullName} ${c.peer.username} ${c.lastMessage?.body ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [conversations, filterTab, search, user.id]);

  const myNoteObj = notes.find((n) => n.userId === user.id);

  // ================= FRIEND / GROUP CHAT SCREEN (PDF #29) =================
  if (activeConv) {
    const typingName = typingMap[activeConv.id];
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[#F5F3FC] text-[#0D0F1A] dark:bg-[#090A12] dark:text-[#F4F5FA]">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-black/5 bg-white/95 px-3 py-2.5 backdrop-blur-xl dark:border-white/10 dark:bg-[#0F101A]/95">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveConvId(null)}
              aria-label="Бозгашт"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="relative shrink-0">
              {activeConv.isGroup ? (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white">
                  <Users className="h-5 w-5" />
                </div>
              ) : (
                <>
                  <Avatar src={activeConv.peer.avatarUrl} name={activeConv.peer.fullName} size={40} />
                  {activeConv.peer.showActivityStatus && (
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#0F101A]" />
                  )}
                </>
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold leading-tight">
                {activeConv.isGroup ? activeConv.title : activeConv.peer.fullName}
              </div>
              <div className="truncate text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {typingName
                  ? `${typingName} менависад...`
                  : activeConv.isGroup
                  ? `${activeConv.members?.length ?? 0} аъзо`
                  : activeConv.peer.showActivityStatus &&
                    Date.now() - new Date(activeConv.peer.lastSeenAt).getTime() < 15 * 60 * 1000
                  ? '● Онлайн'
                  : `@${activeConv.peer.username}`}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNotify('Занги овозӣ дар версияи оянда фаъол мешавад.')}
              aria-label="Занги овозӣ"
              className="flex h-9 w-9 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
            >
              <Phone className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => onNotify('Занги видеоӣ дар версияи оянда фаъол мешавад.')}
              aria-label="Занги видеоӣ"
              className="flex h-9 w-9 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
            >
              <Video className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Message Request Banner */}
        {isIncomingRequest && (
          <div className="mx-3 mt-3 rounded-2xl border border-violet-200 bg-white p-3.5 shadow-sm dark:border-violet-500/30 dark:bg-[#141524]">
            <p className="text-xs font-semibold">
              {activeConv.peer.fullName} ба шумо паёми нав фиристод. Оё ин дархости чатро қабул мекунед?
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => handleDeclineRequest(activeConv.id)}
                className="flex-1 rounded-full bg-rose-50 py-2 text-xs font-bold text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
              >
                Рад кардан
              </button>
              <button
                type="button"
                onClick={() => handleAcceptRequest(activeConv.id)}
                className="yt-gradient-btn flex-1 rounded-full py-2 text-xs font-bold text-white"
              >
                Қабул кардан
              </button>
            </div>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-4">
          <div className="mb-3 flex justify-center">
            <span className="rounded-full bg-black/5 px-3 py-1 text-[10px] font-semibold text-[#5A6075] dark:bg-white/10 dark:text-[#A1A7BD]">
              Имрӯз
            </span>
          </div>

          {loadingMsgs ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
            </div>
          ) : messages.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#9398B0]">
              Паёми аввалро фиристед!
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === user.id;
              const reactionsEntries = Object.entries(m.reactions ?? {}).filter(
                ([, ids]) => Array.isArray(ids) && ids.length > 0,
              );
              const timeStr = new Date(m.createdAt).toLocaleTimeString('tg-TJ', {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={m.id}
                  className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  {!mine && (
                    <Avatar
                      src={m.senderAvatarUrl || activeConv.peer.avatarUrl}
                      name={m.senderName || activeConv.peer.fullName}
                      size={28}
                    />
                  )}
                  <div
                    onDoubleClick={() => toggleReaction(m.id, '❤️')}
                    className={`group relative max-w-[78%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}
                  >
                    {activeConv.isGroup && !mine && m.senderName && (
                      <span className="mb-0.5 ml-2 text-[10px] font-bold text-violet-600 dark:text-violet-400">
                        {m.senderName}
                      </span>
                    )}

                    {/* Attachment previews */}
                    {m.attachmentUrl && (m.attachmentType === 'image' || m.attachmentType === 'gif') && (
                      <div className="relative mb-1 overflow-hidden rounded-2xl shadow-sm">
                        <img
                          src={m.attachmentUrl}
                          alt=""
                          className="max-h-60 w-full max-w-[240px] object-cover"
                        />
                        {m.attachmentType === 'gif' && (
                          <span className="absolute left-2 top-2 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                            GIF
                          </span>
                        )}
                      </div>
                    )}
                    {m.attachmentUrl && m.attachmentType === 'video' && (
                      <video
                        src={m.attachmentUrl}
                        controls
                        playsInline
                        className="mb-1 max-h-60 max-w-[240px] rounded-2xl bg-black"
                      />
                    )}
                    {m.attachmentUrl && m.attachmentType === 'audio' && (
                      <div
                        className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-sm ${
                          mine
                            ? 'yt-gradient-btn text-white'
                            : 'bg-white text-[#0D0F1A] dark:bg-[#171828] dark:text-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const el = audioRef.current;
                            if (!el) return;
                            if (playingAudioId === m.id) {
                              el.pause();
                              setPlayingAudioId(null);
                            } else {
                              el.src = m.attachmentUrl;
                              el.play().catch(() => {});
                              setPlayingAudioId(m.id);
                            }
                          }}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            mine ? 'bg-white/25 text-white' : 'yt-gradient-btn text-white'
                          }`}
                        >
                          {playingAudioId === m.id ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                          )}
                        </button>
                        <div className="flex h-6 items-center gap-0.5">
                          {MINI_WAVE.map((h, i) => (
                            <span
                              key={i}
                              style={{ height: `${Math.round(h * 0.24)}px` }}
                              className={`w-[2.5px] rounded-full ${
                                mine ? 'bg-white/80' : 'bg-violet-500/75'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[10px] opacity-80">{timeStr}</span>
                      </div>
                    )}

                    {/* Text bubble */}
                    {m.body && (
                      <div
                        className={`rounded-2xl px-3.5 py-2 text-[13.5px] leading-snug shadow-sm ${
                          mine
                            ? 'yt-gradient-btn rounded-br-md text-white'
                            : 'rounded-bl-md bg-white text-[#0D0F1A] dark:bg-[#171828] dark:text-[#F4F5FA]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                            mine ? 'text-white/75' : 'text-[#9398B0]'
                          }`}
                        >
                          <span>{timeStr}</span>
                          {mine &&
                            (m.seenAt ? (
                              <CheckCheck className="h-3 w-3 text-sky-200" />
                            ) : (
                              <Check className="h-3 w-3" />
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Heart reaction badge */}
                    {reactionsEntries.length > 0 && (
                      <div className={`-mt-2 flex gap-1 ${mine ? 'mr-2' : 'ml-2'}`}>
                        {reactionsEntries.map(([em, ids]) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => toggleReaction(m.id, em)}
                            className="flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-[11px] shadow ring-1 ring-black/5 dark:bg-[#1C1E30]"
                          >
                            <span>{em}</span>
                            {ids.length > 1 && (
                              <span className="text-[9px] font-bold text-[#5A6075]">{ids.length}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick heart react button */}
                    <button
                      type="button"
                      onClick={() => toggleReaction(m.id, '❤️')}
                      title="Реаксия"
                      className={`absolute -top-2 ${
                        mine ? '-left-6' : '-right-6'
                      } hidden h-5 w-5 items-center justify-center rounded-full bg-white text-rose-500 shadow group-hover:flex dark:bg-[#1C1E30]`}
                    >
                      <Heart className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Seen label */}
          {messages.length > 0 &&
            messages[messages.length - 1].senderId === user.id &&
            messages[messages.length - 1].seenAt && (
              <div className="flex items-center justify-end gap-1 pr-1 text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                <span>Дида шуд</span>
                <CheckCheck className="h-3.5 w-3.5" />
              </div>
            )}

          {/* Live typing indicator (PDF #29) */}
          {typingName && (
            <div className="flex items-center gap-2">
              <Avatar src={activeConv.peer.avatarUrl} name={typingName} size={28} />
              <div className="flex items-center gap-1 rounded-2xl bg-white px-3.5 py-2.5 shadow-sm dark:bg-[#171828]">
                <span className="yt-dot-1 h-1.5 w-1.5 rounded-full bg-violet-500" />
                <span className="yt-dot-2 h-1.5 w-1.5 rounded-full bg-fuchsia-500" />
                <span className="yt-dot-3 h-1.5 w-1.5 rounded-full bg-pink-400" />
              </div>
              <span className="text-[11px] font-medium text-[#7C8299]">Менависад</span>
            </div>
          )}
          <div ref={listBottomRef} />
        </div>

        {/* GIF & Emoji Drawer */}
        {showGifEmoji && (
          <div className="shrink-0 space-y-2 border-t border-black/5 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#11121D]">
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGifTab('gif')}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    gifTab === 'gif' ? 'yt-gradient-btn text-white' : 'bg-black/5 dark:bg-white/10'
                  }`}
                >
                  GIF
                </button>
                <button
                  type="button"
                  onClick={() => setGifTab('emoji')}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    gifTab === 'emoji' ? 'yt-gradient-btn text-white' : 'bg-black/5 dark:bg-white/10'
                  }`}
                >
                  Эмоҷӣ
                </button>
              </div>
              <button type="button" onClick={() => setShowGifEmoji(false)}>
                <X className="h-4 w-4 text-[#9398B0]" />
              </button>
            </div>
            {gifTab === 'emoji' ? (
              <div className="flex flex-wrap gap-2 py-1">
                {QUICK_CHAT_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setText((prev) => `${prev}${em}`)}
                    className="rounded-xl bg-black/5 p-2 text-xl hover:bg-black/10 dark:bg-white/10"
                  >
                    {em}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <input
                  value={gifQuery}
                  onChange={(e) => setGifQuery(e.target.value)}
                  placeholder="Ҷустуҷӯи GIF..."
                  className="w-full rounded-xl bg-black/5 px-3 py-1.5 text-xs outline-none dark:bg-white/10"
                />
                <div className="grid max-h-36 grid-cols-3 gap-1.5 overflow-y-auto">
                  {gifs.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        sendMessage('', g.url, 'gif');
                        setShowGifEmoji(false);
                      }}
                      className="h-20 overflow-hidden rounded-xl bg-black/5 dark:bg-white/5"
                    >
                      <img src={g.previewUrl || g.url} alt={g.title} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Composer Bar matching PDF #29 */}
        <div className="shrink-0 border-t border-black/5 bg-white px-2.5 py-2 pb-[max(0.55rem,env(safe-area-inset-bottom))] dark:border-white/10 dark:bg-[#0F101A]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Файл ё акс"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/5 text-[#5A6075] hover:bg-black/10 dark:bg-white/10 dark:text-white"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Камера"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
            >
              <Camera className="h-5 w-5" />
            </button>
            <div className="flex flex-1 items-center gap-1.5 rounded-full bg-[#F3F2FA] px-3 py-1.5 dark:bg-white/10">
              <input
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  emitTyping(activeConv.id, true);
                  if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
                  typingTimerRef.current = setTimeout(() => emitTyping(activeConv.id, false), 2200);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(text);
                  }
                }}
                placeholder={recording ? `Сабти овоз... 0:${String(recSec).padStart(2, '0')}` : 'Паём нависед...'}
                className="w-full bg-transparent text-sm outline-none placeholder-[#9398B0]"
              />
              <button
                type="button"
                onClick={() => setShowGifEmoji((v) => !v)}
                aria-label="GIF ва эмоҷӣ"
                className="text-violet-600 dark:text-violet-400"
              >
                <Smile className="h-5 w-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              aria-label="Сабти овоз"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                recording ? 'bg-rose-600 text-white animate-pulse' : 'text-violet-600 dark:text-violet-400'
              }`}
            >
              {recording ? <Square className="h-4 w-4 fill-white" /> : <Mic className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => sendMessage(text)}
              disabled={sending || !text.trim()}
              aria-label="Фиристодан"
              className="yt-gradient-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-md disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadAttachment(f);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*,video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadAttachment(f);
              e.target.value = '';
            }}
          />
          <audio
            ref={audioRef}
            onEnded={() => setPlayingAudioId(null)}
            className="hidden"
          />
        </div>
      </div>
    );
  }

  // ================= MESSAGES INBOX (ATTACHED MOCKUP «Паёмҳо») =================
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-[#0D0F1A] dark:bg-[#07070D] dark:text-[#F4F5FA]">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between px-4 pb-2 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Бозгашт"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Паёмҳо</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openComposeModal('dm')}
            aria-label="Паёми нав"
            className="flex h-9 w-9 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
          >
            <Camera className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => openComposeModal('group')}
            aria-label="Гурӯҳи нав"
            className="flex h-9 w-9 items-center justify-center rounded-full text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-white/10"
          >
            <SquarePen className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Search */}
      <div className="px-4 py-1.5">
        <div className="flex items-center gap-2.5 rounded-2xl bg-[#F3F3F8] px-3.5 py-2.5 dark:bg-white/[0.07]">
          <Search className="h-4 w-4 text-[#9398B0]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ҷустуҷӯи чат"
            className="w-full bg-transparent text-sm outline-none placeholder-[#9398B0]"
          />
        </div>
      </div>

      {/* Active now strip */}
      <div className="px-4 pb-2 pt-2">
        <div className="mb-2 text-xs font-bold text-[#0D0F1A] dark:text-white">Active now</div>
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
          {/* My Note button */}
          <button
            type="button"
            onClick={() => {
              setNoteDraft(myNoteObj?.note ?? '');
              setNoteModalOpen(true);
            }}
            className="flex w-16 shrink-0 flex-col items-center gap-1"
          >
            <div className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-violet-400 bg-violet-50/70 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
              {myNoteObj ? (
                <span className="truncate px-1 text-center text-[9px] font-bold">
                  {myNoteObj.note}
                </span>
              ) : (
                <Plus className="h-6 w-6" />
              )}
            </div>
            <span className="w-full truncate text-center text-[10px] font-semibold text-[#5A6075] dark:text-[#A1A7BD]">
              Ёддошти ман
            </span>
          </button>

          {activePeers.map((peer) => {
            const pNote = notes.find((n) => n.userId === peer.id);
            return (
              <button
                key={peer.id}
                type="button"
                onClick={() => startDmWith(peer.id)}
                className="relative flex w-16 shrink-0 flex-col items-center gap-1"
              >
                <div className="relative rounded-full p-[2px] yt-story-ring">
                  <div className="rounded-full bg-white p-[1.5px] dark:bg-[#07070D]">
                    <Avatar src={peer.avatarUrl} name={peer.fullName} size={48} />
                  </div>
                  {peer.isOnline && (
                    <span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#07070D]" />
                  )}
                </div>
                {pNote && (
                  <span className="max-w-[64px] truncate rounded-full bg-violet-100 px-1.5 py-0.5 text-[8px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    {pNote.note}
                  </span>
                )}
                <span className="w-full truncate text-center text-[10px] font-semibold text-[#3C4155] dark:text-[#C5C8DA]">
                  {peer.fullName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Pills: Ҳама / Нахонда / Гурӯҳҳо / Дархостҳо */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 py-2">
        {(
          [
            { id: 'all', label: 'Ҳама', count: 0 },
            { id: 'unread', label: 'Нахонда', count: unreadCountTab },
            { id: 'groups', label: 'Гурӯҳҳо', count: 0 },
            { id: 'requests', label: 'Дархостҳо', count: requestsCountTab },
          ] as const
        ).map((t) => {
          const active = filterTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                active
                  ? 'yt-gradient-btn text-white shadow-sm'
                  : 'bg-[#F3F2FA] text-[#454A60] dark:bg-white/[0.08] dark:text-[#C5C8DA]'
              }`}
            >
              <span>{t.label}</span>
              {t.count > 0 && (
                <span
                  className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-violet-600 text-white'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto px-2 pb-6">
        {loadingList ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
          </div>
        ) : visibleConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
            <p className="text-sm font-semibold text-[#5A6075] dark:text-[#9398B0]">
              {filterTab === 'requests'
                ? 'Дархости паёми нав нест'
                : filterTab === 'groups'
                ? 'Ҳоло гурӯҳе сохта нашудааст'
                : 'Дар ин бахш чат ёфт нашуд'}
            </p>
            <button
              type="button"
              onClick={() => openComposeModal(filterTab === 'groups' ? 'group' : 'dm')}
              className="yt-gradient-btn flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white"
            >
              <UserPlus className="h-4 w-4" />
              {filterTab === 'groups' ? 'Сохтани гурӯҳ' : 'Оғози чат'}
            </button>
          </div>
        ) : (
          visibleConversations.map((c) => {
            const typingWho = typingMap[c.id];
            const lm = c.lastMessage;
            const isMineLast = lm?.senderId === user.id;
            const previewText = typingWho
              ? 'Менависад...'
              : lm?.body
              ? c.isGroup && lm.senderName
                ? `${lm.senderName.split(' ')[0]}: ${lm.body}`
                : lm.body
              : lm?.attachmentType === 'audio'
              ? '🎤 Овозӣ паём'
              : lm?.attachmentType === 'image'
              ? '🖼️ Фото'
              : lm?.attachmentType === 'gif'
              ? 'GIF'
              : lm?.attachmentType === 'video'
              ? '🎥 Видео'
              : 'Чат оғоз шуд';
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveConvId(c.id)}
                onKeyDown={(e) => e.key === 'Enter' && setActiveConvId(c.id)}
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-[#F5F4FB] dark:hover:bg-white/[0.04]"
              >
                <div className="relative shrink-0">
                  {c.isGroup ? (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-sm">
                      <Users className="h-5 w-5" />
                    </div>
                  ) : (
                    <>
                      <Avatar src={c.peer.avatarUrl} name={c.peer.fullName} size={48} />
                      {c.peer.showActivityStatus &&
                        Date.now() - new Date(c.peer.lastSeenAt).getTime() < 15 * 60 * 1000 && (
                          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#07070D]" />
                        )}
                    </>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-bold">
                      {c.isGroup ? c.title : c.peer.fullName}
                    </span>
                    {c.isPinned && <Pin className="h-3.5 w-3.5 shrink-0 fill-violet-500 text-violet-500" />}
                    {c.isGroup && <Users className="h-3.5 w-3.5 shrink-0 text-[#9398B0]" />}
                  </div>
                  <p
                    className={`truncate text-xs ${
                      typingWho
                        ? 'font-semibold text-violet-600 dark:text-violet-400'
                        : c.unreadCount > 0
                        ? 'font-semibold text-[#0D0F1A] dark:text-white'
                        : 'text-[#7A8098]'
                    }`}
                  >
                    {previewText}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[10.5px] font-medium text-[#9398B0]">
                    {formatRelativeTime(lm?.createdAt ?? c.lastMessageAt)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {c.unreadCount > 0 ? (
                      <span className="yt-gradient-btn flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold text-white tabular-nums">
                        {c.unreadCount}
                      </span>
                    ) : isMineLast && lm ? (
                      lm.seenAt ? (
                        <CheckCheck className="h-3.5 w-3.5 text-violet-500" />
                      ) : (
                        <Check className="h-3.5 w-3.5 text-[#9398B0]" />
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => togglePin(c.id, e)}
                        title="Пин кардан"
                        className="text-[#CBD5E1] hover:text-violet-500"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Note Editor Modal */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs space-y-3 rounded-3xl bg-white p-5 shadow-2xl dark:bg-[#121320]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Ёддошти ман</h3>
              <button type="button" onClick={() => setNoteModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={noteDraft}
              maxLength={80}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Фикри худро нависед..."
              className="w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
            />
            <div className="flex gap-2">
              {myNoteObj && (
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft('');
                    requireAuthFetch('/api/messages/notes', {
                      method: 'POST',
                      body: JSON.stringify({ note: '' }),
                    }).then(() => {
                      setNoteModalOpen(false);
                      loadConversations();
                    });
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveNote}
                className="yt-gradient-btn flex-1 rounded-full py-2.5 text-xs font-bold text-white"
              >
                Нашр кардан
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New DM / New Group Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[82vh] w-full max-w-md flex-col rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl dark:bg-[#121320]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setComposeTab('dm')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    composeTab === 'dm' ? 'yt-gradient-btn text-white' : 'bg-black/5 dark:bg-white/10'
                  }`}
                >
                  Паёми нав
                </button>
                <button
                  type="button"
                  onClick={() => setComposeTab('group')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    composeTab === 'group' ? 'yt-gradient-btn text-white' : 'bg-black/5 dark:bg-white/10'
                  }`}
                >
                  Гурӯҳи нав
                </button>
              </div>
              <button type="button" onClick={() => setComposeOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {composeTab === 'group' && (
              <input
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Номи гурӯҳро нависед..."
                className="mb-3 w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
              />
            )}

            <div className="flex-1 space-y-1.5 overflow-y-auto">
              {allUsers.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#9398B0]">Корбари дигар ёфт нашуд</div>
              ) : (
                allUsers.map((u) => {
                  const selected = selectedMemberIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        if (composeTab === 'dm') {
                          startDmWith(u.id);
                        } else {
                          setSelectedMemberIds((prev) =>
                            prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                          );
                        }
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-[#F5F4FB] dark:hover:bg-white/5"
                    >
                      <Avatar src={u.avatarUrl} name={u.fullName} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{u.fullName}</div>
                        <div className="truncate text-xs text-[#9398B0]">@{u.username}</div>
                      </div>
                      {composeTab === 'group' && (
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                            selected
                              ? 'yt-gradient-btn border-transparent text-white'
                              : 'border-black/20 dark:border-white/25'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {composeTab === 'group' && (
              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={creatingGroup || !groupTitle.trim() || selectedMemberIds.length === 0}
                className="yt-gradient-btn mt-3 w-full rounded-full py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {creatingGroup ? 'Дар ҳоли сохтан...' : `Сохтани гурӯҳ (${selectedMemberIds.length})`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
