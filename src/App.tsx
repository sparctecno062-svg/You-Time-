import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { WifiOff, Trophy, X } from 'lucide-react';
import type {
  AppTab,
  ChatMessageItem,
  NotificationItem,
  PostItem,
  StoryGroup,
  UserProfile,
} from './types';
import {
  auth,
  authFetch,
  getActiveSessionToken,
  isAnySessionActive,
  requireAuthFetch,
  upsertSavedAccount,
} from './lib/firebase';
import type { AppLang } from './utils/i18n';
import { SplashScreen } from './components/YouTimeLogo';
import { BottomNav, DesktopSidebar } from './components/BottomNav';
import { AuthGateModal } from './components/AuthGateModal';
import { CommentsDrawer } from './components/CommentsDrawer';
import { StoryViewer } from './components/StoryViewer';
import { CameraModal } from './components/CameraModal';
import { ShareSheet } from './components/ShareSheet';
import { OnboardingWizard } from './components/OnboardingWizard';
import type { StudioPublishPayload } from './components/VideoStudioModal';
import { HomeView } from './views/HomeView';
import { ClipsView } from './views/ClipsView';
import { AiView } from './views/AiView';
import { SearchView } from './views/SearchView';
import { ProfileView } from './views/ProfileView';
import { MessagesView } from './views/MessagesView';
import { AnalyticsView } from './views/AnalyticsView';
import { SettingsView } from './views/SettingsView';
import { AdminView } from './views/AdminView';
import { NotificationsDrawer } from './views/NotificationsDrawer';
import { LiveStreamView } from './views/LiveStreamView';

export default function App() {
  const skipSplash =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [showSplash, setShowSplash] = useState(!skipSplash);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [viewingUsername, setViewingUsername] = useState<string | null>(null);
  const [searchInitQuery, setSearchInitQuery] = useState('');

  // Appearance preferences (persisted in localStorage for instant boot & guests)
  const [theme, setTheme] = useState<'dark' | 'light' | 'system'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('yt_theme') : null;
    return saved === 'dark' || saved === 'system' || saved === 'light' ? saved : 'light';
  });
  const [lang, setLang] = useState<AppLang>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('yt_lang') : null;
    return saved === 'ru' || saved === 'en' ? saved : 'tg';
  });
  const [neonEffects, setNeonEffects] = useState(true);
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');

  // Feed & Social Data
  const [feedMode, setFeedMode] = useState<'discover' | 'following'>('discover');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [clips, setClips] = useState<PostItem[]>([]);
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Overlays & Modals
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<'clip' | 'video' | 'image' | 'story'>('clip');
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [sharePost, setSharePost] = useState<PostItem | null>(null);
  const [initialClipId, setInitialClipId] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ active: boolean; percent: number; label: string } | null>(null);
  const [viewingStory, setViewingStory] = useState<StoryGroup | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [liveChatMessage, setLiveChatMessage] = useState<ChatMessageItem | null>(null);
  const [liveTyping, setLiveTyping] = useState<{ conversationId: number; userId: number; fullName: string; isTyping: boolean } | null>(null);
  const [liveReaction, setLiveReaction] = useState<{ conversationId: number; messageId: number; reactions: Record<string, number[]> } | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState<{ text: string; milestone: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Online/offline listeners
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Apply theme, neon, animations, font size to <html>
  useEffect(() => {
    const html = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
    html.classList.toggle('dark', isDark);
    html.classList.toggle('no-neon', !neonEffects);
    html.classList.toggle('no-anim', !animationsEnabled);
    html.classList.remove('font-sm', 'font-md', 'font-lg');
    html.classList.add(`font-${fontSize}`);
    html.lang = lang;
    try {
      window.localStorage.setItem('yt_theme', theme);
      window.localStorage.setItem('yt_lang', lang);
    } catch {
      // ignore storage quota errors
    }
  }, [theme, neonEffects, animationsEnabled, fontSize, lang]);

  // URL ?u=username deep link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const u = params.get('u');
    if (u) {
      setViewingUsername(u);
      setActiveTab('profile');
    }
  }, []);

  const loadMe = useCallback(async () => {
    const localToken = getActiveSessionToken();
    if (!localToken && !auth.currentUser) {
      setUser(null);
      return;
    }
    try {
      const res = await requireAuthFetch('/api/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        upsertSavedAccount({
          username: data.user.username,
          fullName: data.user.fullName,
          avatarUrl: data.user.avatarUrl,
          provider: localToken ? 'password' : 'firebase',
          sessionToken: localToken || undefined,
        });
        const savedLocal = typeof window !== 'undefined' ? window.localStorage.getItem('yt_theme') : null;
        if (savedLocal === 'light' || savedLocal === 'dark' || savedLocal === 'system') {
          setTheme(savedLocal);
        } else if (data.user.theme === 'light' || data.user.theme === 'dark' || data.user.theme === 'system') {
          setTheme(data.user.theme);
        }
        setLang(data.user.language || 'tg');
        setNeonEffects(data.user.neonEffects !== false);
        setAnimationsEnabled(data.user.animationsEnabled !== false);
        setFontSize(data.user.fontSize || 'md');
      } else if (localToken && res.status === 401) {
        setUser(null);
      }
    } catch {
      // keep existing state
    }
  }, []);

  const loadFeedAndStories = useCallback(async () => {
    setFeedLoading(true);
    try {
      const [feedRes, clipRes, stRes] = await Promise.all([
        authFetch(`/api/feed?mode=${feedMode}`),
        authFetch('/api/feed?kind=clip'),
        authFetch('/api/stories'),
      ]);
      const [feedData, clipData, stData] = await Promise.all([
        feedRes.json(),
        clipRes.json(),
        stRes.json(),
      ]);
      setPosts(feedData.posts ?? []);
      setClips(clipData.posts ?? []);
      setStories(stData.groups ?? []);
    } catch {
      notify('Пайвастшавӣ бо сервер имконпазир нест.');
    } finally {
      setFeedLoading(false);
    }
  }, [feedMode, notify]);

  const loadNotifications = useCallback(async () => {
    if (!isAnySessionActive()) {
      setNotifications([]);
      setUnreadMessages(0);
      return;
    }
    try {
      const [res, countRes] = await Promise.all([
        requireAuthFetch('/api/notifications'),
        requireAuthFetch('/api/unread-counts'),
      ]);
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      if (countRes.ok) {
        const counts = await countRes.json();
        setUnreadMessages((counts.messages ?? 0) + (counts.messageRequests ?? 0));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (getActiveSessionToken()) {
      loadMe().then(() => {
        loadNotifications();
        loadFeedAndStories();
      });
    }
    let initialAuth = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (getActiveSessionToken()) return;
      if (fbUser) {
        await loadMe();
        await loadNotifications();
        loadFeedAndStories();
      } else {
        setUser(null);
        setNotifications([]);
        if (!initialAuth) loadFeedAndStories();
      }
      initialAuth = false;
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadFeedAndStories();
  }, [feedMode, loadFeedAndStories]);

  // Real-time SSE events for authenticated user
  useEffect(() => {
    if (!user) return;
    let active = true;
    const ctrl = new AbortController();

    (async () => {
      try {
        const localToken = getActiveSessionToken();
        let token = localToken;
        if (!token) {
          await auth.authStateReady();
          token = (await auth.currentUser?.getIdToken()) || null;
        }
        if (!token || !active) return;
        const res = await fetch('/api/events', {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        const reader = res.body?.getReader();
        if (!reader) return;
        const dec = new TextDecoder();
        let buf = '';
        let evt = '';
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('event: ')) evt = line.slice(7).trim();
            else if (line.startsWith('data: ')) {
              try {
                const payload = JSON.parse(line.slice(6));
                if (evt === 'notification') {
                  loadNotifications();
                  if (payload?.type === 'milestone' && payload?.text) {
                    setMilestoneModal({ text: String(payload.text), milestone: Number(payload.milestone) || 100 });
                  } else if (payload?.type === 'moderation_alert' && payload?.text) {
                    notify(String(payload.text));
                  }
                } else if (evt === 'chat_message') {
                  setLiveChatMessage(payload);
                  loadNotifications();
                } else if (evt === 'chat_typing') {
                  setLiveTyping(payload);
                } else if (evt === 'chat_reaction') {
                  setLiveReaction(payload);
                } else if (evt === 'messages_seen') {
                  loadNotifications();
                }
              } catch {
                // ignore
              }
            }
          }
        }
      } catch {
        // connection closed
      }
    })();

    return () => {
      active = false;
      ctrl.abort();
    };
  }, [user, loadNotifications]);

  const requireLogin = () => setAuthModalOpen(true);

  const openCreate = (mode: 'clip' | 'video' | 'image' | 'story' = 'clip') => {
    if (!user) {
      requireLogin();
      return;
    }
    setCameraMode(mode);
    setCameraOpen(true);
  };

  const openProfile = (username: string) => {
    setViewingUsername(username);
    setActiveTab('profile');
  };

  const patchPostInLists = (postId: number, fn: (p: PostItem) => PostItem) => {
    setPosts((prev) => prev.map((p) => (p.id === postId ? fn(p) : p)));
    setClips((prev) => prev.map((p) => (p.id === postId ? fn(p) : p)));
  };

  const handleLike = async (post: PostItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}/like`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        patchPostInLists(post.id, (p) => ({
          ...p,
          likedByMe: data.liked,
          likesCount: data.likesCount,
        }));
      }
    } catch {
      notify('Амали лайк иҷро нашуд.');
    }
  };

  const handleRepost = async (post: PostItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}/repost`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        patchPostInLists(post.id, (p) => ({
          ...p,
          repostedByMe: data.reposted,
          repostsCount: data.repostsCount,
        }));
      }
    } catch {
      notify('Repost иҷро нашуд.');
    }
  };

  const handleSave = async (post: PostItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}/save`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        patchPostInLists(post.id, (p) => ({
          ...p,
          savedByMe: data.saved,
          savesCount: data.savesCount ?? p.savesCount,
        }));
        notify(data.saved ? 'Ба захирашудаҳо илова шуд.' : 'Аз захирашудаҳо гирифта шуд.');
      }
    } catch {
      notify('Нигоҳдорӣ иҷро нашуд.');
    }
  };

  const handleShare = (post: PostItem) => {
    setSharePost(post);
  };

  const handleStartUpload = async (payload: StudioPublishPayload) => {
    // Immediately go back to Home and show horizontal progress bar from left to right!
    setActiveTab('home');
    setUploadProgress({ active: true, percent: 8, label: 'Оғози боркунӣ...' });
    try {
      const uploadFile = async (dataUrl: string): Promise<string> => {
        const r = await requireAuthFetch('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ dataUrl }),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Боргузории файл номуваффақ шуд.');
        return String(d.url || '');
      };

      let mediaUrl = '';
      if (payload.previewDataUrl) {
        setUploadProgress({ active: true, percent: 25, label: 'Боркунии видео...' });
        mediaUrl = await uploadFile(payload.previewDataUrl);
      }

      let coverUrl = '';
      let voiceUrl = '';
      const moderationFrames: string[] = [];

      const secondaryTasks: Array<Promise<void>> = [];
      if (payload.coverDataUrl) {
        secondaryTasks.push(
          uploadFile(payload.coverDataUrl).then((url) => {
            coverUrl = url;
          }),
        );
      }
      if (payload.voiceDataUrl) {
        secondaryTasks.push(
          uploadFile(payload.voiceDataUrl).then((url) => {
            voiceUrl = url;
          }),
        );
      }
      if (payload.moderationFrameDataUrls && payload.moderationFrameDataUrls.length > 0) {
        for (const frameData of payload.moderationFrameDataUrls.slice(0, 4)) {
          if (frameData && frameData.startsWith('data:image/')) {
            secondaryTasks.push(
              uploadFile(frameData)
                .then((url) => {
                  if (url) moderationFrames.push(url);
                })
                .catch(() => {
                  // continue with remaining frames
                }),
            );
          }
        }
      }

      if (secondaryTasks.length > 0) {
        setUploadProgress({ active: true, percent: 58, label: 'Боркунии обложка ва кадрҳо...' });
        await Promise.all(secondaryTasks);
      }

      setUploadProgress({ active: true, percent: 85, label: 'Нашр ва фиристодан ба санҷиши AI...' });

      if (payload.mode === 'story') {
        const res = await requireAuthFetch('/api/stories', {
          method: 'POST',
          body: JSON.stringify({
            mediaUrl,
            mediaType: payload.previewType,
            caption: payload.caption,
            filterName: payload.filterName,
            location: payload.location,
            audioTitle: payload.audioTitle,
            moderationFrames,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Story нашр нашуд.');
      } else {
        const res = await requireAuthFetch('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            kind: payload.mode,
            caption: payload.caption,
            mediaUrl,
            coverUrl,
            filterName: payload.filterName,
            effectName: payload.effectName,
            speedRate: payload.speedRate,
            trimStartSec: payload.trimStartSec,
            trimEndSec: payload.trimEndSec,
            durationSec: payload.durationSec,
            origVolume: payload.origVolume,
            musicVolume: payload.musicVolume,
            voiceVolume: payload.voiceVolume,
            voiceUrl,
            textOverlays: payload.textOverlays,
            stickers: payload.stickers,
            audioTitle: payload.audioTitle,
            audioUrl: payload.audioUrl,
            audioCoverUrl: payload.audioCoverUrl,
            location: payload.location,
            quality: payload.quality,
            audience: payload.audience,
            commentsEnabled: payload.commentsEnabled,
            hideLikes: payload.hideLikes,
            hideShares: payload.hideShares,
            isTrialReel: payload.isTrialReel,
            saveToDevice: payload.saveToDevice,
            moderationFrames,
            shareToStory: payload.shareToStory,
            hashtagsText: payload.hashtagsText,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Нашр номуваффақ шуд.');
      }

      setUploadProgress({ active: true, percent: 100, label: 'Бор шуд! AI дар ҳоли санҷиш...' });
      loadFeedAndStories();
      loadMe();
      setTimeout(() => setUploadProgress(null), 1600);
      notify(payload.mode === 'story' ? 'Story нашр шуд!' : 'Видео бор шуд! Санҷиши AI оғоз ёфт.');
    } catch (err) {
      setUploadProgress(null);
      notify(err instanceof Error ? err.message : 'Боркунӣ номуваффақ шуд.');
    }
  };

  const handleDeletePost = async (post: PostItem) => {
    try {
      const res = await requireAuthFetch(`/api/posts/${post.id}`, { method: 'DELETE' });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== post.id));
        setClips((prev) => prev.filter((p) => p.id !== post.id));
        notify('Пост нест карда шуд.');
      }
    } catch {
      notify('Пост нест карда нашуд.');
    }
  };

  const handleReportPost = async (post: PostItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'post', targetId: post.id, reason: 'Inappropriate Content' }),
      });
      if (res.ok) notify('Гузориш фиристода шуд.');
    } catch {
      notify('Гузориш фиристода нашуд.');
    }
  };

  const handleNotInterested = async (post: PostItem) => {
    if (!user) {
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      return;
    }
    try {
      await requireAuthFetch(`/api/posts/${post.id}/not-interested`, { method: 'POST' });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setClips((prev) => prev.filter((p) => p.id !== post.id));
      notify('Ин мавод пинҳон карда шуд.');
    } catch {
      notify('Амал иҷро нашуд.');
    }
  };

  const handleFollowAuthor = async (authorId: number) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/users/${authorId}/follow`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        const following = data.followState === 'following';
        setClips((prev) => prev.map((c) => (c.authorId === authorId ? { ...c, followingAuthor: following } : c)));
        setPosts((prev) => prev.map((p) => (p.authorId === authorId ? { ...p, followingAuthor: following } : p)));
      }
    } catch {
      notify('Обуна иҷро нашуд.');
    }
  };

  const openMessagesWith = async (targetUserId: number) => {
    if (!user) {
      requireLogin();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActiveConvId(data.conversation.id);
      setMessagesOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Чат кушода нашуд.');
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen flex bg-[#F6F6FB] text-[#0D0F1A] dark:bg-[#07070D] dark:text-[#F4F5FA]">
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}

      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'profile') setViewingUsername(null);
        }}
        lang={lang}
        isAdmin={user?.isAdmin}
        userAvatarUrl={user?.avatarUrl}
        userName={user?.fullName}
        unreadMessages={unreadMessages}
        onOpenCreate={() => openCreate('clip')}
        onOpenLive={() => setLiveOpen(true)}
        onOpenMessages={() => (user ? setMessagesOpen(true) : requireLogin())}
        onOpenAnalytics={() => (user ? setAnalyticsOpen(true) : requireLogin())}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
      />

      <main className="flex-1 min-w-0">
        {uploadProgress && (
          <div className="sticky top-0 z-[55] bg-white/95 dark:bg-[#0D0E18]/95 border-b border-violet-200 dark:border-violet-500/30 px-4 py-2 backdrop-blur-md">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-white mb-1">
              <span>{uploadProgress.label}</span>
              <span className="tabular-nums text-violet-600 dark:text-violet-400">{uploadProgress.percent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full yt-gradient-btn transition-all duration-500 ease-out"
                style={{ width: `${uploadProgress.percent}%` }}
              />
            </div>
          </div>
        )}
        {!online && (
          <div className="sticky top-0 z-50 bg-amber-500 text-black text-xs font-medium py-2 px-4 flex items-center justify-center gap-2">
            <WifiOff size={15} />
            <span>Интернет қатъ аст. Пайвастшавиро санҷед.</span>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            user={user}
            lang={lang}
            posts={posts}
            stories={stories}
            loading={feedLoading}
            feedMode={feedMode}
            unreadNotifications={unreadNotifs}
            unreadMessages={unreadMessages}
            onChangeFeedMode={setFeedMode}
            onOpenNotifications={() => {
              if (!user) return requireLogin();
              setNotifOpen(true);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenMessages={() => (user ? setMessagesOpen(true) : requireLogin())}
            onOpenLive={() => setLiveOpen(true)}
            onOpenCreate={openCreate}
            onOpenStory={setViewingStory}
            onOpenProfile={openProfile}
            onOpenComments={setCommentsPost}
            onLike={handleLike}
            onRepost={handleRepost}
            onSave={handleSave}
            onShare={handleShare}
            onFollowAuthor={handleFollowAuthor}
            onDelete={handleDeletePost}
            onReport={handleReportPost}
            onNotInterested={handleNotInterested}
            onSearchTag={(tag) => {
              setSearchInitQuery(tag);
              setActiveTab('search');
            }}
            onRequireAuth={requireLogin}
            onRefresh={loadFeedAndStories}
          />
        )}

        {activeTab === 'clips' && (
          <ClipsView
            clips={clips}
            user={user}
            initialClipId={initialClipId}
            onOpenCreate={() => openCreate('clip')}
            onOpenSearch={() => setActiveTab('search')}
            onOpenProfile={openProfile}
            onOpenComments={setCommentsPost}
            onLike={handleLike}
            onRepost={handleRepost}
            onSave={handleSave}
            onShare={handleShare}
            onFollowAuthor={handleFollowAuthor}
            onRequireAuth={requireLogin}
          />
        )}

        {activeTab === 'ai' && (
          <AiView user={user} onRequireAuth={requireLogin} onNotify={notify} />
        )}

        {activeTab === 'search' && (
          <SearchView
            initialQuery={searchInitQuery}
            unreadNotifications={unreadNotifs}
            onOpenNotifications={() => {
              if (!user) return requireLogin();
              setNotifOpen(true);
            }}
            onOpenProfile={openProfile}
            onSelectPost={(p) => {
              setClips((prev) => [p, ...prev.filter((x) => x.id !== p.id)]);
              setInitialClipId(p.id);
              setActiveTab('clips');
            }}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={user}
            viewingUsername={viewingUsername}
            onBackToOwn={() => setViewingUsername(null)}
            onOpenCreate={() => openCreate('clip')}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenAnalytics={() => setAnalyticsOpen(true)}
            onOpenAdmin={() => setAdminOpen(true)}
            onOpenLive={() => setLiveOpen(true)}
            onOpenMessagesWith={openMessagesWith}
            onOpenProfile={openProfile}
            onProfileUpdated={() => {
              loadMe();
              loadFeedAndStories();
            }}
            onAccountSwitched={async () => {
              setViewingUsername(null);
              await loadMe();
              await loadNotifications();
              loadFeedAndStories();
            }}
            onRequireAuth={requireLogin}
            onNotify={notify}
            onSelectPost={(p) => {
              setClips((prev) => [p, ...prev.filter((x) => x.id !== p.id)]);
              setInitialClipId(p.id);
              setActiveTab('clips');
            }}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'profile') setViewingUsername(null);
        }}
        lang={lang}
        userAvatarUrl={user?.avatarUrl}
        userName={user?.fullName}
      />

      {/* Modals & Drawers */}
      <AuthGateModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          loadMe();
          loadFeedAndStories();
          loadNotifications();
          notify('Хуш омадед ба YouTime!');
        }}
      />

      <CameraModal
        open={cameraOpen}
        defaultMode={cameraMode}
        onClose={() => setCameraOpen(false)}
        onPublished={loadFeedAndStories}
        onStartUpload={handleStartUpload}
        onNotify={notify}
      />

      <ShareSheet
        post={sharePost}
        currentUserId={user?.id}
        onClose={() => setSharePost(null)}
        onRequireAuth={requireLogin}
        onShared={(postId, sharesCount) => {
          patchPostInLists(postId, (p) => ({ ...p, sharesCount }));
        }}
        onNotify={notify}
      />

      {user && user.onboardingCompleted === false && (
        <OnboardingWizard
          user={user}
          onCompleted={() => {
            loadMe();
            loadFeedAndStories();
          }}
          onNotify={notify}
        />
      )}

      <CommentsDrawer
        post={commentsPost}
        currentUserId={user?.id}
        onClose={() => setCommentsPost(null)}
        onRequireAuth={requireLogin}
        onCommentCountChange={(postId, delta) => {
          patchPostInLists(postId, (p) => ({
            ...p,
            commentsCount: Math.max(0, p.commentsCount + delta),
          }));
        }}
        onNotify={notify}
      />

      <StoryViewer
        group={viewingStory}
        currentUserId={user?.id}
        onClose={() => setViewingStory(null)}
        onDeleted={loadFeedAndStories}
        onRequireAuth={requireLogin}
        onNotify={notify}
      />

      <NotificationsDrawer
        open={notifOpen}
        notifications={notifications}
        onClose={() => setNotifOpen(false)}
        onMarkAllRead={async () => {
          await requireAuthFetch('/api/notifications/read-all', { method: 'POST' });
          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        }}
        onClearAll={async () => {
          await requireAuthFetch('/api/notifications', { method: 'DELETE' });
          setNotifications([]);
        }}
      />

      {messagesOpen && user && (
        <MessagesView
          user={user}
          initialConvId={activeConvId}
          liveMessage={liveChatMessage}
          liveTyping={liveTyping}
          liveReaction={liveReaction}
          onUnreadChange={setUnreadMessages}
          onClose={() => {
            setMessagesOpen(false);
            loadNotifications();
          }}
          onNotify={notify}
        />
      )}

      {analyticsOpen && user && <AnalyticsView onClose={() => setAnalyticsOpen(false)} />}

      {settingsOpen && (
        <SettingsView
          user={user}
          theme={theme}
          lang={lang}
          neonEffects={neonEffects}
          animationsEnabled={animationsEnabled}
          fontSize={fontSize}
          onChangeTheme={setTheme}
          onChangeLang={setLang}
          onChangeNeon={setNeonEffects}
          onChangeAnimations={setAnimationsEnabled}
          onChangeFontSize={setFontSize}
          onUserUpdated={loadMe}
          onClose={() => setSettingsOpen(false)}
          onNotify={notify}
          onRequireAuth={requireLogin}
        />
      )}

      {adminOpen && user?.isAdmin && (
        <AdminView onClose={() => setAdminOpen(false)} onNotify={notify} />
      )}

      {liveOpen && (
        <LiveStreamView
          user={user}
          onClose={() => setLiveOpen(false)}
          onRequireAuth={requireLogin}
          onNotify={notify}
        />
      )}

      {milestoneModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#111320] border border-amber-300/60 p-6 text-center space-y-3 shadow-2xl animate-yt-fade">
            <button
              type="button"
              onClick={() => setMilestoneModal(null)}
              aria-label="Пӯшидан"
              className="absolute top-3 right-3 text-slate-400"
            >
              <X size={18} />
            </button>
            <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 via-fuchsia-500 to-violet-600 text-white flex items-center justify-center shadow-lg">
              <Trophy size={32} />
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-950 dark:text-white">
              Табрикнома!
            </h3>
            <p className="text-sm text-slate-600 dark:text-[#C5C8DA] leading-relaxed">
              {milestoneModal.text}
            </p>
            <button
              type="button"
              onClick={() => setMilestoneModal(null)}
              className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-white text-sm font-bold"
            >
              Олиҷаноб!
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-[#1A1D2F] text-white border border-white/10 shadow-xl text-xs font-medium whitespace-nowrap animate-yt-fade"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
