import React, { useEffect, useState } from 'react';
import {
  Plus,
  Settings,
  Share2,
  BarChart3,
  MessageSquare,
  Shield,
  Bookmark,
  Grid,
  PlaySquare,
  UserPlus,
  Check,
  Ban,
  Flag,
  X,
  LogIn,
  Trash2,
  Camera,
  Pencil,
  Link2,
  Play,
  Radio,
  MoreVertical,
  ChevronDown,
  UserCheck,
  PlusCircle,
  Lock,
} from 'lucide-react';
import type { CollectionItem, PostItem, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { AvatarUploadModal } from '../components/AvatarUploadModal';
import { FilterOverlay } from '../components/FilterOverlay';
import { PostAnalyticsModal, PostEditModal } from '../components/PostAnalyticsModal';
import {
  authFetch,
  getSavedAccounts,
  requireAuthFetch,
  setActiveSessionToken,
  upsertSavedAccount,
  type SavedAccountEntry,
} from '../lib/firebase';
import { formatCompact } from '../utils/analytics';
import { formatTrackDuration } from '../utils/features';
import { canChangeUsername } from '../utils/studio';

interface RecommendedUser {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  followersCount: number;
}

function BlueVerified() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" className="shrink-0" aria-label="Тасдиқшуда">
      <path
        fill="#3B82F6"
        d="M12 2l2.6 2.2 3.4-.3 1.1 3.2 2.9 1.7-.9 3.3.9 3.3-2.9 1.7-1.1 3.2-3.4-.3L12 22l-2.6-2.2-3.4.3-1.1-3.2-2.9-1.7.9-3.3-.9-3.3 2.9-1.7 1.1-3.2 3.4.3L12 2z"
      />
      <path fill="#fff" d="M10.5 15.6l-3-3 1.4-1.4 1.6 1.6 4.6-4.6 1.4 1.4-6 6z" />
    </svg>
  );
}

export function ProfileView({
  currentUser,
  viewingUsername,
  onBackToOwn,
  onOpenCreate,
  onOpenSettings,
  onOpenAnalytics,
  onOpenAdmin,
  onOpenLive,
  onOpenMessagesWith,
  onOpenProfile,
  onProfileUpdated,
  onRequireAuth,
  onNotify,
  onSelectPost,
  onAccountSwitched,
}: {
  currentUser: UserProfile | null;
  viewingUsername: string | null;
  onBackToOwn: () => void;
  onOpenCreate: () => void;
  onOpenSettings: () => void;
  onOpenAnalytics: () => void;
  onOpenAdmin: () => void;
  onOpenLive?: () => void;
  onOpenMessagesWith: (targetUserId: number) => void;
  onOpenProfile?: (username: string) => void;
  onProfileUpdated: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
  onSelectPost: (post: PostItem) => void;
  onAccountSwitched?: () => void;
}) {
  const targetUsername = viewingUsername || currentUser?.username || null;
  const isOwn = !viewingUsername || (currentUser && viewingUsername === currentUser.username);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [recommended, setRecommended] = useState<RecommendedUser[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<number>>(new Set());
  const [followedRecIds, setFollowedRecIds] = useState<Set<number>>(new Set());
  const [newColName, setNewColName] = useState('');
  const [tab, setTab] = useState<'all' | 'clips' | 'saved'>('all');
  const [loading, setLoading] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editCountry, setEditCountry] = useState('');
  const [editBirthYear, setEditBirthYear] = useState('');
  const [saving, setSaving] = useState(false);

  // Owner post menu + analytics/edit modals
  const [actionMenuPost, setActionMenuPost] = useState<PostItem | null>(null);
  const [analyticsPost, setAnalyticsPost] = useState<PostItem | null>(null);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Set<number>>(new Set());

  // Multi-account switcher state
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherTab, setSwitcherTab] = useState<'list' | 'login' | 'register'>('list');
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>([]);
  const [switchUser, setSwitchUser] = useState('');
  const [switchPass, setSwitchPass] = useState('');
  const [switchFullName, setSwitchFullName] = useState('');
  const [switchLoading, setSwitchLoading] = useState(false);
  const [switchError, setSwitchError] = useState('');

  useEffect(() => {
    if (switcherOpen) {
      setSavedAccounts(getSavedAccounts());
      setSwitchError('');
      setSwitcherTab('list');
    }
  }, [switcherOpen]);

  const loadProfile = async () => {
    if (!targetUsername) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/users/${encodeURIComponent(targetUsername)}`);
      const data = await res.json();
      if (res.ok) {
        setProfile(data.profile);
        setPosts(data.posts ?? []);
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUsername]);

  useEffect(() => {
    if (isOwn && currentUser) {
      authFetch('/api/users/recommended')
        .then((r) => r.json())
        .then((d) => setRecommended(Array.isArray(d.users) ? d.users : []))
        .catch(() => setRecommended([]));
    }
  }, [isOwn, currentUser?.id]);

  useEffect(() => {
    if (isOwn && currentUser && tab === 'saved') {
      requireAuthFetch('/api/saved')
        .then((r) => r.json())
        .then((data) => {
          setSavedPosts(data.posts ?? []);
          setCollections(data.collections ?? []);
        })
        .catch(() => {});
    }
  }, [isOwn, currentUser, tab]);

  if (!currentUser && !viewingUsername) {
    return (
      <div className="min-h-screen pb-24 yt-lilac-bg flex flex-col items-center justify-center px-6 text-center">
        <div className="p-1 rounded-full yt-story-ring mb-4">
          <div className="p-1 rounded-full bg-white dark:bg-[#07070D]">
            <Avatar name="YouTime" size={76} />
          </div>
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Профили шахсӣ
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-[#9398B0] max-w-sm">
          Барои сохтани профил, нашри видеоҳо, дидани омори воқеӣ ва нигоҳдории мавод бо аккаунти худ ворид шавед.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-6 px-6 py-3 rounded-full yt-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-violet-500/25"
        >
          <LogIn size={18} />
          <span>Воридшавӣ</span>
        </button>
      </div>
    );
  }

  const handleFollow = async () => {
    if (!currentUser || !profile) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/users/${profile.id}/follow`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setProfile((p) =>
          p
            ? {
                ...p,
                followState: data.followState,
                followersCount:
                  data.followState === 'following'
                    ? (p.followersCount ?? 0) + 1
                    : p.followState === 'following'
                      ? Math.max(0, (p.followersCount ?? 1) - 1)
                      : p.followersCount,
              }
            : p,
        );
      }
    } catch {
      onNotify('Амали обуна иҷро нашуд.');
    }
  };

  const handleRecFollow = async (targetId: number) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch(`/api/users/${targetId}/follow`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setFollowedRecIds((prev) => {
          const next = new Set(prev);
          if (data.followState === 'following' || data.followState === 'requested') next.add(targetId);
          else next.delete(targetId);
          return next;
        });
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const handleBlock = async () => {
    if (!profile) return;
    try {
      const res = await requireAuthFetch(`/api/users/${profile.id}/block`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setProfile((p) => (p ? { ...p, isBlockedByMe: data.blocked } : p));
        onNotify(data.blocked ? 'Аккаунт маҳкам карда шуд.' : 'Аккаунт кушода шуд.');
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const handleReportUser = async () => {
    if (!profile || !currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await requireAuthFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'user', targetId: profile.id, reason: 'Fake Account' }),
      });
      onNotify('Гузориш ба панели маъмур фиристода шуд.');
    } catch {
      onNotify('Гузориш фиристода нашуд.');
    }
  };

  const openEdit = () => {
    if (!profile) return;
    setEditFullName(profile.fullName);
    setEditUsername(profile.username);
    setEditBio(profile.bio);
    setEditWebsite(profile.website);
    setEditCountry(profile.country);
    setEditBirthYear(profile.birthYear ? String(profile.birthYear) : '');
    setEditOpen(true);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await requireAuthFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName,
          username: editUsername,
          bio: editBio,
          website: editWebsite,
          country: editCountry,
          birthYear: editBirthYear ? Number(editBirthYear) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Сабт нашуд.');
      setEditOpen(false);
      onProfileUpdated();
      loadProfile();
      onNotify('Профил навсозӣ шуд.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Сабт нашуд.');
    } finally {
      setSaving(false);
    }
  };

  const createCollection = async () => {
    if (!newColName.trim()) return;
    try {
      const res = await requireAuthFetch('/api/collections', {
        method: 'POST',
        body: JSON.stringify({ name: newColName.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setCollections((prev) => [data.collection, ...prev]);
        setNewColName('');
      }
    } catch {
      onNotify('Коллексия сохта нашуд.');
    }
  };

  const deleteCollection = async (id: number) => {
    try {
      await requireAuthFetch(`/api/collections/${id}`, { method: 'DELETE' });
      setCollections((prev) => prev.filter((c) => c.id !== id));
    } catch {
      onNotify('Нест карда нашуд.');
    }
  };

  const shareProfile = async () => {
    if (!profile) return;
    const url = `${window.location.origin}/?u=${encodeURIComponent(profile.username)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Пайванди профил нусхабардорӣ шуд.');
    } catch {
      onNotify(url);
    }
  };

  const displayPosts =
    tab === 'saved' ? savedPosts : tab === 'clips' ? posts.filter((p) => p.kind === 'clip') : posts;
  const visibleRecommended = recommended.filter((r) => !dismissedIds.has(r.id));

  return (
    <div className="min-h-screen pb-24 lg:pb-10 yt-lilac-bg">
      {/* Top Bar matching Screenshot 4 */}
      <header className="sticky top-0 z-30 bg-white/75 dark:bg-[#090A12]/80 backdrop-blur-xl px-4 h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={isOwn ? shareProfile : onBackToOwn}
          aria-label={isOwn ? 'Мубодилаи профил' : 'Бозгашт'}
          className="w-10 h-10 rounded-full bg-white/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white shadow-sm"
        >
          {isOwn ? <Share2 size={18} /> : <X size={18} />}
        </button>

        {isOwn && currentUser ? (
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            className="flex items-center gap-1 min-w-0 px-2 py-1 rounded-full hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
            aria-label="Иваз кардани аккаунт"
          >
            <span className="text-[16px] font-bold text-slate-950 dark:text-white truncate">
              @{profile?.username ?? targetUsername}
            </span>
            {profile?.isVerified && <BlueVerified />}
            <ChevronDown size={16} className="text-slate-500 shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[16px] font-bold text-slate-950 dark:text-white truncate">
              @{profile?.username ?? targetUsername}
            </span>
            {profile?.isVerified && <BlueVerified />}
          </div>
        )}

        {isOwn ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Танзимот"
            className="relative w-10 h-10 rounded-full bg-white/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white shadow-sm"
          >
            <Settings size={19} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-violet-600" />
          </button>
        ) : (
          <button
            type="button"
            onClick={shareProfile}
            aria-label="Мубодилаи профил"
            className="w-10 h-10 rounded-full bg-white/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white shadow-sm"
          >
            <Share2 size={18} />
          </button>
        )}
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {loading || !profile ? (
          <div className="h-36 rounded-3xl bg-slate-200/70 dark:bg-white/5 animate-pulse" />
        ) : (
          <>
            {/* Avatar + 3 Stats matching Screenshot 4 */}
            <section className="flex items-center gap-5 sm:gap-8">
              {isOwn ? (
                <button
                  type="button"
                  onClick={() => setAvatarModalOpen(true)}
                  aria-label="Иваз кардани тасвири профил"
                  className="relative shrink-0 group"
                >
                  {profile.hasActiveStory ? (
                    <div className="p-[3.5px] rounded-full yt-story-ring">
                      <div className="p-[3px] rounded-full bg-white dark:bg-[#07070D]">
                        <Avatar src={profile.avatarUrl} name={profile.fullName} size={86} />
                      </div>
                    </div>
                  ) : (
                    <div className="p-[3px] rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#07070D]">
                      <Avatar src={profile.avatarUrl} name={profile.fullName} size={88} />
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full yt-gradient-btn text-white border-[2.5px] border-white dark:border-[#07070D] flex items-center justify-center shadow-md">
                    <Plus size={16} strokeWidth={2.5} />
                  </span>
                </button>
              ) : profile.hasActiveStory ? (
                <div className="p-[3.5px] rounded-full yt-story-ring shrink-0">
                  <div className="p-[3px] rounded-full bg-white dark:bg-[#07070D]">
                    <Avatar src={profile.avatarUrl} name={profile.fullName} size={86} />
                  </div>
                </div>
              ) : (
                <div className="p-[3px] rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#07070D] shrink-0">
                  <Avatar src={profile.avatarUrl} name={profile.fullName} size={88} />
                </div>
              )}

              <div className="flex-1 grid grid-cols-3 text-center gap-2">
                <div>
                  <p className="text-xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                    {formatCompact(profile.postsCount ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">Постҳо</p>
                </div>
                <div>
                  <p className="text-xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                    {formatCompact(profile.followersCount ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">Обуначиён</p>
                </div>
                <div>
                  <p className="text-xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                    {formatCompact(profile.followingCount ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">Обунаҳо</p>
                </div>
              </div>
            </section>

            {/* Name, Purple @username, Bio, Purple Link matching Screenshot 4 */}
            <section className="space-y-1">
              <div className="flex items-center gap-1.5">
                <h1 className="font-display text-[21px] font-extrabold text-slate-950 dark:text-white">
                  {profile.fullName}
                </h1>
                {profile.isVerified && <BlueVerified />}
              </div>
              <p className="text-sm font-semibold text-violet-600 dark:text-violet-400">
                @{profile.username}
                {profile.country ? <span className="text-slate-400 font-normal"> · {profile.country}</span> : null}
              </p>
              {profile.bio && (
                <p className="pt-1 text-sm leading-relaxed text-slate-800 dark:text-[#D5D8E8] whitespace-pre-wrap">
                  {profile.bio}
                </p>
              )}
              {profile.website && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 pt-1 text-sm font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  <Link2 size={14} />
                  <span>{profile.website.replace(/^https?:\/\//, '')}</span>
                </a>
              )}
            </section>

            {/* Action Buttons matching Screenshot 4 */}
            <section className="flex items-center gap-2">
              {isOwn ? (
                <>
                  <button
                    type="button"
                    onClick={openEdit}
                    className="flex-1 min-h-[42px] rounded-2xl bg-slate-200/80 dark:bg-white/[0.09] hover:bg-slate-300/70 text-slate-900 dark:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Pencil size={15} />
                    <span>Таҳрири профил</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarModalOpen(true)}
                    aria-label="Ивази расм"
                    title="Ивази расм"
                    className="min-h-[42px] px-3 rounded-2xl bg-slate-200/80 dark:bg-white/[0.09] text-slate-800 dark:text-white flex items-center justify-center gap-1.5 text-xs font-semibold"
                  >
                    <Camera size={16} />
                    <span className="hidden sm:inline">Ивази расм</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAnalytics}
                    aria-label="Аналитика"
                    title="Аналитика"
                    className="min-h-[42px] min-w-[42px] rounded-2xl bg-slate-200/80 dark:bg-white/[0.09] text-violet-700 dark:text-violet-300 flex items-center justify-center"
                  >
                    <BarChart3 size={18} />
                  </button>
                  {onOpenLive && (
                    <button
                      type="button"
                      onClick={onOpenLive}
                      aria-label="Прямой эфир"
                      title="Прямой эфир"
                      className="min-h-[42px] min-w-[42px] rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center"
                    >
                      <Radio size={18} />
                    </button>
                  )}
                  {currentUser?.isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      aria-label="Admin"
                      title="Admin"
                      className="min-h-[42px] min-w-[42px] rounded-2xl bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center"
                    >
                      <Shield size={18} />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={`flex-1 min-h-[42px] px-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      profile.followState === 'following' || profile.followState === 'requested'
                        ? 'bg-slate-200 dark:bg-white/10 text-slate-900 dark:text-white'
                        : 'yt-gradient-btn text-white shadow-md shadow-violet-500/20'
                    }`}
                  >
                    {profile.followState === 'following' ? <Check size={15} className="shrink-0" /> : <UserPlus size={15} className="shrink-0" />}
                    <span>
                      {profile.followState === 'following'
                        ? 'Обуна'
                        : profile.followState === 'requested'
                          ? 'Дархост'
                          : 'Пайравӣ'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => (currentUser ? onOpenMessagesWith(profile.id) : onRequireAuth())}
                    className="flex-1 min-h-[42px] rounded-2xl bg-slate-200/80 dark:bg-white/10 text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2"
                  >
                    <MessageSquare size={16} />
                    <span>Паём</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBlock}
                    aria-label="Маҳкам кардан"
                    className="min-h-[42px] min-w-[42px] rounded-2xl bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-[#A4AAC2] flex items-center justify-center hover:text-rose-500"
                  >
                    <Ban size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleReportUser}
                    aria-label="Гузориш"
                    className="min-h-[42px] min-w-[42px] rounded-2xl bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-[#A4AAC2] flex items-center justify-center hover:text-amber-500"
                  >
                    <Flag size={16} />
                  </button>
                </>
              )}
            </section>

            {/* Real "Одамони тавсияшаванда" horizontal cards matching Screenshot 4 (REAL DB accounts only) */}
            {isOwn && visibleRecommended.length > 0 && (
              <section className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-bold text-slate-950 dark:text-white">
                    Одамони тавсияшаванда
                  </h2>
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {visibleRecommended.map((acc) => {
                    const isF = followedRecIds.has(acc.id);
                    return (
                      <div
                        key={acc.id}
                        className="relative w-32 shrink-0 rounded-2xl bg-white/90 dark:bg-[#121422] border border-slate-200/70 dark:border-white/10 p-3 text-center space-y-1.5 shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => setDismissedIds((prev) => new Set(prev).add(acc.id))}
                          aria-label="Пинҳон кардан"
                          className="absolute top-1.5 right-1.5 text-slate-400 hover:text-slate-700"
                        >
                          <X size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(acc.username)}
                          className="mx-auto block"
                        >
                          <Avatar src={acc.avatarUrl} name={acc.fullName} size={50} />
                        </button>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {acc.fullName}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-[#9398B0] truncate">
                          @{acc.username}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRecFollow(acc.id)}
                          className={`w-full py-1.5 rounded-full text-[11px] font-semibold transition-all ${
                            isF
                              ? 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-white'
                              : 'yt-gradient-btn text-white'
                          }`}
                        >
                          {isF ? 'Пайравӣ ✓' : 'Пайравӣ'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3 Tabs matching Screenshot 4: Grid | Clips | Saved */}
            <div className="grid grid-cols-3 border-b border-slate-200/80 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setTab('all')}
                aria-label="Ҳама постҳо"
                className={`py-3 flex items-center justify-center border-b-2 transition-colors ${
                  tab === 'all' ? 'border-violet-600 text-violet-600 dark:text-violet-400' : 'border-transparent text-slate-400'
                }`}
              >
                <Grid size={21} />
              </button>
              <button
                type="button"
                onClick={() => setTab('clips')}
                aria-label="Клипҳо"
                className={`py-3 flex items-center justify-center border-b-2 transition-colors ${
                  tab === 'clips' ? 'border-violet-600 text-violet-600 dark:text-violet-400' : 'border-transparent text-slate-400'
                }`}
              >
                <PlaySquare size={21} />
              </button>
              <button
                type="button"
                onClick={() => (isOwn ? setTab('saved') : onNotify('Захирашудаҳо танҳо ба соҳиби профил дастрасанд.'))}
                aria-label="Захирашуда"
                className={`py-3 flex items-center justify-center border-b-2 transition-colors ${
                  tab === 'saved' ? 'border-violet-600 text-violet-600 dark:text-violet-400' : 'border-transparent text-slate-400'
                }`}
              >
                <Bookmark size={21} />
              </button>
            </div>

            {isOwn && tab === 'saved' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="Номи коллексияи нав..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={createCollection}
                    className="px-4 py-2 rounded-xl yt-gradient-btn text-white text-xs font-semibold"
                  >
                    Сохтан
                  </button>
                </div>
                {collections.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {collections.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 text-xs"
                      >
                        <span>{c.name}</span>
                        <span className="text-slate-400 tabular-nums">{c.itemsCount}</span>
                        <button type="button" onClick={() => deleteCollection(c.id)} aria-label="Нест кардани коллексия">
                          <Trash2 size={12} className="text-rose-500" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3-Column Rounded Thumbnail Grid matching Screenshot 4 */}
            {displayPosts.length === 0 ? (
              <div className="py-14 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-[#9398B0]">
                  {tab === 'saved' ? 'Ҳоло чизе захира нашудааст' : 'Ҳоло видео ё пост нест'}
                </p>
                {isOwn && tab !== 'saved' && (
                  <button
                    type="button"
                    onClick={onOpenCreate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full yt-gradient-btn text-white text-xs font-semibold"
                  >
                    <Plus size={15} /> Иловаи аввалин видео
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {displayPosts.map((p) => {
                  const canManage = isOwn && currentUser?.id === p.authorId;
                  const isVid = !/\.(png|jpe?g|webp|gif|avif|bmp)(\?.*)?$/i.test(p.mediaUrl) && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(p.mediaUrl);
                  return (
                    <div
                      key={p.id}
                      onContextMenu={(e) => {
                        if (canManage) {
                          e.preventDefault();
                          setActionMenuPost(p);
                        }
                      }}
                      className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/70 dark:border-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPost(p)}
                        className="w-full h-full text-left block"
                      >
                        <FilterOverlay filterId={p.filterName} className="w-full h-full">
                          {(p.coverUrl || p.mediaUrl) && !failedThumbIds.has(p.id) ? (
                            p.coverUrl ? (
                              <img
                                src={p.coverUrl}
                                alt={p.caption}
                                onError={() => setFailedThumbIds((prev) => new Set(prev).add(p.id))}
                                className="w-full h-full object-cover"
                              />
                            ) : isVid ? (
                              <video
                                src={p.mediaUrl}
                                muted
                                preload="metadata"
                                onError={() => setFailedThumbIds((prev) => new Set(prev).add(p.id))}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={p.mediaUrl}
                                alt={p.caption}
                                onError={() => setFailedThumbIds((prev) => new Set(prev).add(p.id))}
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-violet-900 via-[#151726] to-fuchsia-900/70 p-2 flex items-center justify-center text-center text-[11px] text-white/85">
                              {p.caption ? p.caption.slice(0, 50) : <Play size={22} className="text-white/70" />}
                            </div>
                          )}
                        </FilterOverlay>
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2 pb-1.5 pt-7 flex items-center justify-between text-[11px] font-semibold text-white tabular-nums">
                          <span className="flex items-center gap-1">
                            <Play size={10} />
                            {formatCompact(p.viewsCount)}
                          </span>
                          {p.durationSec > 0 && <span>{formatTrackDuration(p.durationSec)}</span>}
                        </div>
                      </button>

                      {p.moderationStatus === 'pending' && canManage && (
                        <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-black">
                          AI...
                        </span>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActionMenuPost(p);
                          }}
                          aria-label="Аналитика ва таҳрири видео"
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/80"
                        >
                          <MoreVertical size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={saveEdit}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Таҳрири профил</h2>
              <button type="button" onClick={() => setEditOpen(false)} aria-label="Пӯшидан">
                <X size={18} className="text-slate-500" />
              </button>
            </div>
            {profile && (
              <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04]">
                <Avatar src={profile.avatarUrl} name={profile.fullName} size={56} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-white truncate">Тасвири профил</p>
                  <button
                    type="button"
                    onClick={() => setAvatarModalOpen(true)}
                    className="mt-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
                  >
                    <Camera size={13} />
                    <span>{profile.avatarUrl ? 'Тағйири расм' : 'Гузоштани расм'}</span>
                  </button>
                </div>
              </div>
            )}
            <input value={editFullName} onChange={(e) => setEditFullName(e.target.value)} placeholder="Номи пурра" className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white" />
            <div>
              {(() => {
                const cd = canChangeUsername(profile?.usernameChangedAt);
                return (
                  <>
                    <input
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      disabled={!cd.allowed}
                      placeholder="username"
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white disabled:opacity-60"
                    />
                    {!cd.allowed && (
                      <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                        Номи аккаунтро ҳар 10 рӯз 1 бор иваз кардан мумкин ({cd.daysLeft} рӯз мондааст).
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
            <textarea value={editBio} onChange={(e) => setEditBio(e.target.value)} rows={3} placeholder="Bio" className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white" />
            <input value={editWebsite} onChange={(e) => setEditWebsite(e.target.value)} placeholder="Вебсайт (https://...)" className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-3">
              <input value={editCountry} onChange={(e) => setEditCountry(e.target.value)} placeholder="Кишвар" className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white" />
              <input value={editBirthYear} onChange={(e) => setEditBirthYear(e.target.value)} type="number" placeholder="Соли таваллуд" className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white" />
            </div>
            <button type="submit" disabled={saving} className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-white text-sm font-semibold">
              {saving ? 'Дар ҳоли сабт...' : 'Сабт кардан'}
            </button>
          </form>
        </div>
      )}

      {/* Avatar Upload & Crop Modal */}
      {avatarModalOpen && profile && isOwn && (
        <AvatarUploadModal
          currentAvatarUrl={profile.avatarUrl}
          fullName={profile.fullName}
          onClose={() => setAvatarModalOpen(false)}
          onSaved={(newAvatarUrl) => {
            setProfile((p) => (p ? { ...p, avatarUrl: newAvatarUrl } : p));
            onProfileUpdated();
            loadProfile();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Owner-only 3-item Post Action Menu (Аналитика / Таҳрир / Удалит) */}
      {actionMenuPost && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setActionMenuPost(null)}
        >
          <div
            className="w-full sm:max-w-xs rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131524] border border-slate-200 dark:border-white/10 p-3 space-y-1.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mb-2 sm:hidden" />
            <button
              type="button"
              onClick={() => {
                setAnalyticsPost(actionMenuPost);
                setActionMenuPost(null);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <BarChart3 size={18} className="text-violet-600" />
              <span>Аналитика</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPost(actionMenuPost);
                setActionMenuPost(null);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <Pencil size={18} className="text-sky-500" />
              <span>Таҳрири хештег / обложка</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const target = actionMenuPost;
                setActionMenuPost(null);
                try {
                  const res = await requireAuthFetch(`/api/posts/${target.id}`, { method: 'DELETE' });
                  if (res.ok) {
                    setPosts((prev) => prev.filter((x) => x.id !== target.id));
                    onNotify('Видео удалит шуд.');
                    onProfileUpdated();
                  }
                } catch {
                  onNotify('Удалит кардан иҷро нашуд.');
                }
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
            >
              <Trash2 size={18} />
              <span>Удалит</span>
            </button>
          </div>
        </div>
      )}

      {/* Owner Deep Post Analytics Modal */}
      {analyticsPost && (
        <PostAnalyticsModal post={analyticsPost} onClose={() => setAnalyticsPost(null)} />
      )}

      {/* Owner Post Edit Modal (hashtags / cover / hideLikes / hideShares) */}
      {editingPost && (
        <PostEditModal
          post={editingPost}
          onClose={() => setEditingPost(null)}
          onSaved={(updated) => {
            setPosts((prev) => prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
            onProfileUpdated();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Multi-Account Switcher Modal */}
      {switcherOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setSwitcherOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Илова ва ивази аккаунт</h3>
              <button type="button" onClick={() => setSwitcherOpen(false)} aria-label="Пӯшидан">
                <X size={18} className="text-slate-500" />
              </button>
            </div>

            {switchError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {switchError}
              </div>
            )}

            {switcherTab === 'list' && (
              <div className="space-y-2.5">
                {savedAccounts.map((acc) => {
                  const isActive = currentUser?.username.toLowerCase() === acc.username.toLowerCase();
                  return (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setSwitcherOpen(false);
                          return;
                        }
                        if (acc.provider === 'password' && acc.sessionToken) {
                          setActiveSessionToken(acc.sessionToken);
                          setSwitcherOpen(false);
                          onAccountSwitched?.();
                          onNotify(`Ба @${acc.username} гузаштед.`);
                        } else {
                          setSwitchUser(acc.username);
                          setSwitcherTab('login');
                        }
                      }}
                      className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={acc.avatarUrl} name={acc.fullName} size={38} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{acc.fullName}</p>
                          <p className="text-[11px] text-slate-500 truncate">@{acc.username}</p>
                        </div>
                      </div>
                      {isActive && <UserCheck size={16} className="text-violet-600 shrink-0" />}
                    </button>
                  );
                })}

                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSwitchError('');
                      setSwitcherTab('login');
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-slate-100 dark:bg-white/10 text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2"
                  >
                    <Lock size={15} />
                    <span>Ворид ба аккаунти буда</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitchError('');
                      setSwitcherTab('register');
                    }}
                    className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-sm font-semibold text-white flex items-center justify-center gap-2"
                  >
                    <PlusCircle size={15} />
                    <span>Сохтани аккаунти нав</span>
                  </button>
                </div>
              </div>
            )}

            {switcherTab === 'login' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSwitchError('');
                  setSwitchLoading(true);
                  try {
                    const res = await fetch('/api/auth/login-password', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ username: switchUser.trim(), password: switchPass }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Номи аккаунт ё парол нодуруст аст.');
                    setActiveSessionToken(data.token);
                    upsertSavedAccount({
                      username: data.user.username,
                      fullName: data.user.fullName,
                      avatarUrl: data.user.avatarUrl,
                      provider: 'password',
                      sessionToken: data.token,
                    });
                    setSwitcherOpen(false);
                    setSwitchPass('');
                    onAccountSwitched?.();
                    onNotify(`Хуш омадед, @${data.user.username}!`);
                  } catch (err) {
                    setSwitchError(err instanceof Error ? err.message : 'Воридшавӣ номуваффақ шуд.');
                  } finally {
                    setSwitchLoading(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  value={switchUser}
                  onChange={(e) => setSwitchUser(e.target.value)}
                  placeholder="Номи аккаунт (@username)"
                  required
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <input
                  type="password"
                  value={switchPass}
                  onChange={(e) => setSwitchPass(e.target.value)}
                  placeholder="Парол"
                  required
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={switchLoading}
                  className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-white text-sm font-bold disabled:opacity-60"
                >
                  {switchLoading ? 'Санҷиш...' : 'Ворид шудан'}
                </button>
                <button type="button" onClick={() => setSwitcherTab('list')} className="w-full text-xs text-slate-500 hover:underline">
                  Бозгашт
                </button>
              </form>
            )}

            {switcherTab === 'register' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSwitchError('');
                  if (switchPass.length < 8) {
                    setSwitchError('Парол бояд ҳадди ақал аз 8 аломат иборат бошад.');
                    return;
                  }
                  setSwitchLoading(true);
                  try {
                    const res = await fetch('/api/auth/register-local', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        username: switchUser.trim(),
                        fullName: switchFullName.trim() || switchUser.trim(),
                        password: switchPass,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Сохтани аккаунт номуваффақ шуд.');
                    setActiveSessionToken(data.token);
                    upsertSavedAccount({
                      username: data.user.username,
                      fullName: data.user.fullName,
                      avatarUrl: data.user.avatarUrl,
                      provider: 'password',
                      sessionToken: data.token,
                    });
                    setSwitcherOpen(false);
                    setSwitchPass('');
                    onAccountSwitched?.();
                    onNotify('Аккаунти нав сохта шуд!');
                  } catch (err) {
                    setSwitchError(err instanceof Error ? err.message : 'Сохтани аккаунт номуваффақ шуд.');
                  } finally {
                    setSwitchLoading(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  value={switchFullName}
                  onChange={(e) => setSwitchFullName(e.target.value)}
                  placeholder="Номи пурра"
                  required
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <input
                  value={switchUser}
                  onChange={(e) => setSwitchUser(e.target.value)}
                  placeholder="Номи аккаунт (username)"
                  required
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <input
                  type="password"
                  value={switchPass}
                  onChange={(e) => setSwitchPass(e.target.value)}
                  placeholder="Парол (ҳадди ақал 8 аломат)"
                  minLength={8}
                  required
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={switchLoading}
                  className="w-full min-h-[44px] rounded-2xl yt-gradient-btn text-white text-sm font-bold disabled:opacity-60"
                >
                  {switchLoading ? 'Дар ҳоли сохтан...' : 'Сохтани аккаунт'}
                </button>
                <button type="button" onClick={() => setSwitcherTab('list')} className="w-full text-xs text-slate-500 hover:underline">
                  Бозгашт
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
