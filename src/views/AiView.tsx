import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Square,
  Plus,
  History,
  Settings2,
  Pin,
  Archive,
  Trash2,
  Download,
  Loader2,
  X,
  Search,
  Edit3,
  AlertCircle,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RotateCw,
  Mic,
  MicOff,
  MoreHorizontal,
  Lightbulb,
  FileText,
  Film,
  BarChart3,
  CheckCheck,
} from 'lucide-react';
import type { AiConversationItem, AiMessageItem, AiSettingsData, UserProfile } from '../types';
import { YouTimeLogo } from '../components/YouTimeLogo';
import { requireAuthFetch, auth } from '../lib/firebase';

function formatClock(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function AiView({
  user,
  onRequireAuth,
  onNotify,
}: {
  user: UserProfile | null;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [models, setModels] = useState<Array<{ id: string; name: string; description: string }>>([]);
  const [selectedModel, setSelectedModel] = useState('gemini-helium');

  const [conversations, setConversations] = useState<AiConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingConvId, setEditingConvId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [feedback, setFeedback] = useState<Record<number, 'up' | 'down'>>({});
  const [settings, setSettings] = useState<AiSettingsData>({
    model: 'gemini-helium',
    language: 'tg',
    style: 'balanced',
    systemInstructions: '',
    thinkingLevel: 'low',
    memoryEnabled: true,
  });

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((data) => {
        setConnected(Boolean(data.connected));
        setStatusMessage(data.message ?? '');
        setModels(data.models ?? []);
      })
      .catch(() => {
        setConnected(false);
        setStatusMessage('Модели AI пайваст нест');
      });
  }, []);

  const loadConversations = async () => {
    if (!user) return;
    try {
      const res = await requireAuthFetch(
        `/api/ai/conversations?archived=${showArchived}&q=${encodeURIComponent(searchQuery)}`,
      );
      const data = await res.json();
      setConversations(data.conversations ?? []);
    } catch {
      setConversations([]);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadConversations();
    requireAuthFetch('/api/ai/settings')
      .then((r) => r.json())
      .then((data) => {
        if (data.settings) {
          setSettings(data.settings);
          setSelectedModel(data.settings.model);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, showArchived, searchQuery]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamText, streaming]);

  const openConversation = async (id: number) => {
    setActiveConvId(id);
    setDrawerOpen(false);
    try {
      const res = await requireAuthFetch(`/api/ai/conversations/${id}/messages`);
      const data = await res.json();
      setMessages(data.messages ?? []);
      if (data.conversation?.model) setSelectedModel(data.conversation.model);
    } catch {
      onNotify('Таърихи чат бор карда нашуд.');
    }
  };

  const createNewChat = async (): Promise<number | null> => {
    if (!user) {
      onRequireAuth();
      return null;
    }
    try {
      const res = await requireAuthFetch('/api/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({ title: 'Сӯҳбати нав', model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setConversations((prev) => [data.conversation, ...prev]);
      setActiveConvId(data.conversation.id);
      setMessages([]);
      setDrawerOpen(false);
      return data.conversation.id;
    } catch {
      onNotify('Чати нав сохта нашуд.');
      return null;
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    if (streamText.trim()) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          conversationId: activeConvId ?? 0,
          role: 'model',
          content: streamText,
          model: selectedModel,
          createdAt: new Date().toISOString(),
        },
      ]);
      setStreamText('');
    }
  };

  const sendPrompt = async (promptText: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const prompt = promptText.trim();
    if (!prompt || streaming) return;
    if (connected === false) {
      onNotify('Модели AI пайваст нест');
      return;
    }

    let convId = activeConvId;
    if (!convId) {
      convId = await createNewChat();
      if (!convId) return;
    }

    const userMsg: AiMessageItem = {
      id: Date.now(),
      conversationId: convId,
      role: 'user',
      content: prompt,
      model: selectedModel,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setStreamText('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await auth.authStateReady();
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/ai/conversations/${convId}/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prompt, model: selectedModel }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Пайвастшавӣ бо AI муваққатан дастнорас аст.');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Ҷараёни посух дастрас нест.');

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let currentEvent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            const raw = line.slice(6);
            try {
              const payload = JSON.parse(raw);
              if (currentEvent === 'delta' && payload.text) {
                accumulated += payload.text;
                setStreamText(accumulated);
              } else if (currentEvent === 'done' && payload.message) {
                setMessages((prev) => [...prev, payload.message]);
                setStreamText('');
                loadConversations();
              } else if (currentEvent === 'error') {
                onNotify(payload.error || 'Хатогии AI.');
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        onNotify(err instanceof Error ? err.message : 'Пайвастшавӣ бо AI муваққатан дастнорас аст.');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void } }).webkitSpeechRecognition;

    if (!SpeechRec) {
      onNotify('Ин браузер вуруди овозиро дастгирӣ намекунад.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = settings.language === 'en' ? 'en-US' : 'ru-RU';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Нусхабардорӣ шуд.');
    } catch {
      onNotify('Нусхабардорӣ нашуд.');
    }
  };

  const regenerateFrom = (msgIdx: number) => {
    const prevUser = [...messages.slice(0, msgIdx)].reverse().find((m) => m.role === 'user');
    if (prevUser) sendPrompt(prevUser.content);
  };

  const patchConv = async (id: number, patch: Partial<AiConversationItem>) => {
    try {
      const res = await requireAuthFetch(`/api/ai/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.ok) loadConversations();
    } catch {
      onNotify('Навсозӣ иҷро нашуд.');
    }
  };

  const deleteConv = async (id: number) => {
    try {
      await requireAuthFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
      loadConversations();
    } catch {
      onNotify('Нест карда нашуд.');
    }
  };

  const exportHistory = () => {
    const blob = new Blob([JSON.stringify({ conversationId: activeConvId, messages }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtime-ai-chat-${activeConvId ?? 'history'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveAiSettings = async () => {
    try {
      const res = await requireAuthFetch('/api/ai/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, model: selectedModel }),
      });
      if (res.ok) {
        onNotify('Танзимоти AI сабт шуд.');
        setSettingsOpen(false);
      }
    } catch {
      onNotify('Сабт нашуд.');
    }
  };

  const clearAllChats = async () => {
    try {
      await requireAuthFetch('/api/ai/conversations', { method: 'DELETE' });
      setConversations([]);
      setActiveConvId(null);
      setMessages([]);
      onNotify('Тамоми таърихи чат пок шуд.');
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const quickChips = [
    { label: 'Идея барои видео', prompt: 'Ба ман 3 ғояи ҷолиб барои видео пешниҳод кун', icon: <Lightbulb size={15} className="text-violet-600" /> },
    { label: 'Матн барои тавсиф', prompt: 'Як тавсифи зебо ва ҳаштегҳо барои клипси нав навис', icon: <FileText size={15} className="text-violet-600" /> },
    { label: 'Ғоя барои Clips', prompt: 'Барои Clip-и 30-сониягӣ сенарияи ҷолиб навис', icon: <Film size={15} className="text-violet-600" /> },
    { label: 'Аналитикаи ман', prompt: 'Аналитикаи воқеии аккаунти маро таҳлил кун ва бигӯ чӣ гуна просмотр зиёд кунам?', icon: <BarChart3 size={15} className="text-violet-600" /> },
  ];

  const historyPanel = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B0C14] border-r border-slate-200/80 dark:border-white/[0.08]">
      <div className="p-3 border-b border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 dark:text-[#C5C8DA]">Таърихи чатҳо</span>
          <button
            type="button"
            onClick={createNewChat}
            className="px-2.5 py-1.5 rounded-full yt-gradient-btn text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus size={14} />
            <span>Чати нав</span>
          </button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ҷустуҷӯи чат..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] text-xs text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <div className="flex gap-1 text-xs">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`flex-1 py-1 rounded-lg ${!showArchived ? 'bg-violet-100 dark:bg-white/10 text-violet-700 dark:text-white font-semibold' : 'text-slate-500'}`}
          >
            Фаъол
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`flex-1 py-1 rounded-lg ${showArchived ? 'bg-violet-100 dark:bg-white/10 text-violet-700 dark:text-white font-semibold' : 'text-slate-500'}`}
          >
            Архив
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <p className="p-4 text-center text-xs text-slate-500 dark:text-[#8E94AC]">Ҳоло сӯҳбат нест</p>
        ) : (
          conversations.map((c) => (
            <div
              key={c.id}
              className={`group rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                activeConvId === c.id
                  ? 'bg-violet-600/12 text-violet-700 dark:text-white'
                  : 'hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-700 dark:text-[#C5C8DA]'
              }`}
            >
              {editingConvId === c.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = editingTitle.trim();
                    if (trimmed) patchConv(c.id, { title: trimmed });
                    setEditingConvId(null);
                  }}
                  className="flex-1 flex items-center gap-1 min-w-0"
                >
                  <input
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditingConvId(null);
                    }}
                    autoFocus
                    aria-label="Номи нави чат"
                    className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#171929] border border-violet-500/40 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button type="submit" className="px-1.5 py-1 rounded-md bg-violet-600 text-white text-[10px] font-medium shrink-0">
                    OK
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className="flex-1 text-left min-w-0 flex items-center gap-1.5"
                >
                  {c.isPinned && <Pin size={12} className="text-violet-500 shrink-0" />}
                  <span className="text-xs truncate">{c.title}</span>
                </button>
              )}
              <div className="flex items-center gap-0.5 opacity-80">
                <button type="button" aria-label="Пин кардан" onClick={() => patchConv(c.id, { isPinned: !c.isPinned })} className="p-1 hover:text-violet-500">
                  <Pin size={12} />
                </button>
                <button
                  type="button"
                  aria-label="Номгузорӣ"
                  onClick={() => {
                    setEditingConvId(c.id);
                    setEditingTitle(c.title);
                  }}
                  className="p-1 hover:text-sky-500"
                >
                  <Edit3 size={12} />
                </button>
                <button type="button" aria-label="Архив" onClick={() => patchConv(c.id, { isArchived: !c.isArchived })} className="p-1 hover:text-amber-500">
                  <Archive size={12} />
                </button>
                <button type="button" aria-label="Нест кардани чат" onClick={() => deleteConv(c.id)} className="p-1 hover:text-rose-500">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100vh-60px)] lg:h-screen flex overflow-hidden yt-lilac-bg">
      {/* Desktop Chat History */}
      {user && <div className="hidden md:block w-64 shrink-0 h-full">{historyPanel}</div>}

      {/* Mobile History Drawer */}
      {drawerOpen && user && (
        <div className="fixed inset-0 z-50 md:hidden flex bg-black/50 backdrop-blur-sm">
          <div className="w-72 h-full">{historyPanel}</div>
          <button type="button" aria-label="Пӯшидан" className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Chat Pane matching Screenshot 2 */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Header */}
        <header className="h-14 shrink-0 px-4 flex items-center justify-between gap-2 bg-white/80 dark:bg-[#0A0B14]/80 backdrop-blur-xl border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            <YouTimeLogo size={30} />
            <span className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
              YouTime
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white text-[11px] font-bold">
              AI
            </span>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={createNewChat}
              aria-label="Сӯҳбати нав"
              className="w-9 h-9 rounded-full bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white hover:bg-violet-50"
            >
              <Sparkles size={17} />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Менюи AI"
              className="w-9 h-9 rounded-full bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white hover:bg-violet-50"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-11 w-48 z-30 rounded-2xl bg-white dark:bg-[#151726] border border-slate-200 dark:border-white/10 shadow-xl py-1 text-xs">
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setDrawerOpen(true);
                    }}
                    className="md:hidden w-full flex items-center gap-2 px-3.5 py-2.5 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    <History size={14} /> Таърихи чатҳо
                  </button>
                )}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      exportHistory();
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    <Download size={14} /> Содироти сӯҳбат
                  </button>
                )}
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    <Settings2 size={14} /> Танзимоти AI
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          <div className="max-w-2xl mx-auto space-y-4">
            {/* Hero Brand matching Screenshot 2 */}
            <div className="pt-2 pb-3 text-center space-y-2.5">
              <div className="mx-auto w-14 h-14 rounded-full yt-gradient-btn text-white flex items-center justify-center shadow-lg shadow-violet-500/30">
                <Sparkles size={26} />
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                YouTime <span className="text-violet-600">AI</span>
              </h1>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-100/90 dark:bg-white/[0.08] text-xs font-medium text-slate-600 dark:text-[#C5C8DA]">
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                <span>
                  {connected === null
                    ? 'Санҷиш...'
                    : connected
                      ? 'AI ёрдамчӣ • Ҳоло онлайн'
                      : statusMessage || 'Модели AI пайваст нест'}
                </span>
              </div>
            </div>

            {connected === false && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-sm text-amber-800 dark:text-amber-300">
                <AlertCircle size={18} className="shrink-0" />
                <span>Модели AI пайваст нест</span>
              </div>
            )}

            {/* Welcome AI bubble matching Screenshot 2 */}
            {messages.length === 0 && !streaming && (
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full yt-gradient-btn text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Sparkles size={16} />
                </div>
                <div className="max-w-[82%] rounded-2xl rounded-tl-md bg-white dark:bg-[#0F101A] border border-slate-100 dark:border-white/[0.08] px-4 py-3 shadow-sm">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Салом! Ман YouTime AI ҳастам.
                  </p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600 dark:text-[#C5C8DA]">
                    Ман метавонам аналитикаи воқеии аккаунти шуморо таҳлил кунам, барои видео ва Clips ғоя пешниҳод кунам ва роҳҳои зиёд кардани тамошоро бигӯям.
                  </p>
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'model' && (
                  <div className="w-9 h-9 rounded-full yt-gradient-btn text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Sparkles size={16} />
                  </div>
                )}

                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                    m.role === 'user'
                      ? 'rounded-tr-md yt-gradient-btn text-white'
                      : 'rounded-tl-md bg-white dark:bg-[#0F101A] border border-slate-100 dark:border-white/[0.08] text-slate-800 dark:text-[#ECEEF8]'
                  }`}
                >
                  <div>{m.content}</div>
                  <div
                    className={`mt-2 flex items-center justify-between gap-3 text-[11px] ${
                      m.role === 'user' ? 'text-white/80 justify-end' : 'text-slate-400'
                    }`}
                  >
                    {m.role === 'model' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyMessage(m.content)}
                          aria-label="Нусха"
                          className="hover:text-violet-600"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeedback((f) => ({ ...f, [m.id]: 'up' }))}
                          aria-label="Хуб"
                          className={feedback[m.id] === 'up' ? 'text-violet-600' : 'hover:text-violet-600'}
                        >
                          <ThumbsUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeedback((f) => ({ ...f, [m.id]: 'down' }))}
                          aria-label="Номувофиқ"
                          className={feedback[m.id] === 'down' ? 'text-rose-500' : 'hover:text-rose-500'}
                        >
                          <ThumbsDown size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => regenerateFrom(idx)}
                          aria-label="Бори дигар"
                          className="hover:text-violet-600"
                        >
                          <RotateCw size={13} />
                        </button>
                      </div>
                    )}
                    <span className="flex items-center gap-1 tabular-nums">
                      {formatClock(m.createdAt)}
                      {m.role === 'user' && <CheckCheck size={13} />}
                    </span>
                  </div>
                </div>
              </div>
            ))}

            {streaming && (
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full yt-gradient-btn text-white flex items-center justify-center shrink-0">
                  <Sparkles size={16} />
                </div>
                <div className="max-w-[82%] rounded-2xl rounded-tl-md px-4 py-3 bg-white dark:bg-[#0F101A] border border-violet-200 dark:border-violet-500/30 text-[13.5px] text-slate-800 dark:text-[#ECEEF8] shadow-sm space-y-2">
                  {streamText && <p className="whitespace-pre-wrap break-words leading-relaxed">{streamText}</p>}
                  <div className="flex items-center gap-2 text-xs text-violet-600 dark:text-violet-300">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500 yt-dot-1" />
                      <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500 yt-dot-2" />
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-600 yt-dot-3" />
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Quick Suggestion Chips matching Screenshot 2 */}
        <div className="shrink-0 max-w-2xl w-full mx-auto px-4 pb-2 space-y-2">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#9398B0]">
            Пешниҳодҳои зуд
          </p>
          <div className="flex flex-wrap gap-2">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => sendPrompt(chip.prompt)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white dark:bg-[#131524] border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-[#E2E4F0] shadow-sm hover:border-violet-400 transition-colors"
              >
                {chip.icon}
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Input Bar matching Screenshot 2 */}
        <form onSubmit={handleSubmit} className="shrink-0 max-w-2xl w-full mx-auto px-4 pb-3 pt-1">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-full bg-white dark:bg-[#131524] border border-slate-200 dark:border-white/10 px-2.5 py-1.5 shadow-sm">
              <button
                type="button"
                onClick={createNewChat}
                aria-label="Чати нав"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              >
                <Plus size={18} />
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={user ? 'Паём нависед...' : 'Барои сӯҳбат ворид шавед...'}
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label="Вуруди овозӣ"
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  listening ? 'bg-rose-500 text-white' : 'text-slate-600 dark:text-[#C5C8DA] hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {listening ? <MicOff size={17} /> : <Mic size={18} />}
              </button>
            </div>

            {streaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                aria-label="Қатъ кардан"
                className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-md"
              >
                <Square size={16} className="fill-white" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Фиристодан"
                className="w-11 h-11 rounded-full yt-gradient-btn text-white flex items-center justify-center shrink-0 shadow-lg shadow-violet-500/30 disabled:opacity-45"
              >
                <Send size={18} />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* AI Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Танзимоти YouTime AI</h3>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Пӯшидан">
                <X size={19} className="text-slate-500" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#9398B0] mb-1">Модел</label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2 text-slate-900 dark:text-white"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-[#9398B0] mb-1">Забон</label>
                  <select
                    value={settings.language}
                    onChange={(e) => setSettings((s) => ({ ...s, language: e.target.value as AiSettingsData['language'] }))}
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="tg">Тоҷикӣ</option>
                    <option value="ru">Русӣ</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-[#9398B0] mb-1">Услуби ҷавоб</label>
                  <select
                    value={settings.style}
                    onChange={(e) => setSettings((s) => ({ ...s, style: e.target.value as AiSettingsData['style'] }))}
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="concise">Кӯтоҳ</option>
                    <option value="balanced">Мутавозин</option>
                    <option value="creative">Эҷодӣ</option>
                    <option value="technical">Техникӣ</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#9398B0] mb-1">Дастури шахсӣ</label>
                <textarea
                  value={settings.systemInstructions}
                  onChange={(e) => setSettings((s) => ({ ...s, systemInstructions: e.target.value }))}
                  rows={2}
                  placeholder="Масалан: Ҷавобҳоро бо мисолҳо шарҳ деҳ..."
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-center justify-between text-xs text-slate-700 dark:text-[#D1D4E5]">
                <span>Хотираи сӯҳбат (Memory)</span>
                <input
                  type="checkbox"
                  checked={settings.memoryEnabled}
                  onChange={(e) => setSettings((s) => ({ ...s, memoryEnabled: e.target.checked }))}
                  className="accent-violet-600"
                />
              </label>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/10">
              <button type="button" onClick={clearAllChats} className="text-xs text-rose-500 hover:underline">
                Пок кардани ҳамаи чатҳо
              </button>
              <button
                type="button"
                onClick={saveAiSettings}
                className="px-4 py-2 rounded-full yt-gradient-btn text-white text-xs font-semibold"
              >
                Сабт кардан
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
