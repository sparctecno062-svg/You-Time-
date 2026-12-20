import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  User,
  Shield,
  ShieldCheck,
  Smartphone,
  EyeOff,
  Camera,
  MessageCircle,
  MessageSquare,
  AtSign,
  Ban,
  Bell,
  Heart,
  Send,
  Globe,
  Sun,
  PlaySquare,
  Database,
  Download,
  Sparkles,
  Languages,
  History,
  Trash2,
  HelpCircle,
  AlertTriangle,
  Info,
  FileText,
  LogOut,
  X,
  Lock,
  Fingerprint,
  CheckCircle2,
  Crown,
  BadgeCheck,
  Loader2,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { authFetch, requireAuthFetch, logOut } from '../lib/firebase';
import type { AppLang } from '../utils/i18n';
import { canChangeUsername } from '../utils/studio';
import { Avatar } from '../components/Avatar';
import { YouTimeLogo } from '../components/YouTimeLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';

type SubModal =
  | null
  | 'security'
  | 'account_info'
  | 'devices'
  | 'blocked'
  | 'help'
  | 'report'
  | 'about'
  | 'privacy_policy'
  | 'terms'
  | 'premium'
  | 'install_guide';

interface PremiumStatusResponse {
  freeSlot: {
    total: number;
    remaining: number;
    claimed: boolean;
    claimedByUserId: number | null;
    claimedByUsername: string | null;
    claimedAt: string | null;
  };
  plans: {
    free_founder: { priceUsd: number; remainingSlots: number };
    monthly: { priceUsd: number; durationDays: number };
    yearly: { priceUsd: number; durationDays: number; savingsUsd: number };
  };
  mySubscription: {
    id: number;
    plan: 'free_founder' | 'monthly' | 'yearly';
    priceUsd: number;
    currency: string;
    status: 'active' | 'pending_payment' | 'cancelled' | 'expired';
    isFreeFounder: boolean;
    contactNote: string;
    startedAt: string | null;
    expiresAt: string | null;
  } | null;
  myIsVerified: boolean;
  onlinePaymentConfigured: boolean;
}

export function SettingsView({
  user,
  theme,
  lang,
  neonEffects,
  animationsEnabled,
  fontSize,
  onChangeTheme,
  onChangeLang,
  onChangeNeon,
  onChangeAnimations,
  onChangeFontSize,
  onUserUpdated,
  onClose,
  onNotify,
  onRequireAuth,
}: {
  user: UserProfile | null;
  theme: 'dark' | 'light' | 'system';
  lang: AppLang;
  neonEffects: boolean;
  animationsEnabled: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  onChangeTheme: (t: 'dark' | 'light' | 'system') => void;
  onChangeLang: (l: AppLang) => void;
  onChangeNeon: (v: boolean) => void;
  onChangeAnimations: (v: boolean) => void;
  onChangeFontSize: (s: 'sm' | 'md' | 'lg') => void;
  onUserUpdated: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}) {
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<SubModal>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pwa = usePWAInstall();

  // Blocked users list
  const [blockedList, setBlockedList] = useState<Array<{ id: number; username: string; fullName: string; avatarUrl: string }>>([]);

  // Security & password form
  const [secCurrentPass, setSecCurrentPass] = useState('');
  const [secNewPass, setSecNewPass] = useState('');
  const [secStatus, setSecStatus] = useState('');
  const [secVerified, setSecVerified] = useState(false);
  const [secLoading, setSecLoading] = useState(false);

  // Bug report form
  const [reportText, setReportText] = useState('');

  // Account info quick edit
  const [editFullName, setEditFullName] = useState(user?.fullName ?? '');
  const [editBio, setEditBio] = useState(user?.bio ?? '');

  useEffect(() => {
    setEditFullName(user?.fullName ?? '');
    setEditBio(user?.bio ?? '');
  }, [user?.fullName, user?.bio]);

  // Premium / Verified checkmark live state
  const [premiumStatus, setPremiumStatus] = useState<PremiumStatusResponse | null>(null);
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [premiumBusy, setPremiumBusy] = useState(false);
  const [premiumContactNote, setPremiumContactNote] = useState('');

  const loadPremiumStatus = async () => {
    setPremiumLoading(true);
    try {
      const r = await authFetch('/api/premium/status');
      const d = await r.json();
      if (r.ok) {
        setPremiumStatus(d as PremiumStatusResponse);
      }
    } catch {
      // keep previous state
    } finally {
      setPremiumLoading(false);
    }
  };

  useEffect(() => {
    void loadPremiumStatus();
  }, [user?.id, user?.isVerified]);

  const handleClaimFreeVerified = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setPremiumBusy(true);
    try {
      const r = await requireAuthFetch('/api/premium/claim-free', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) {
        onNotify(d.error || 'Галочкаи ройгон аллакай гирифта шудааст.');
        await loadPremiumStatus();
        return;
      }
      onNotify('Табрик! Шумо галочкаи ягонаи ройгони YouTime-ро гирифтед! ✓');
      await loadPremiumStatus();
      onUserUpdated();
    } catch {
      onNotify('Хатогии шабака ҳангоми гирифтани галочка.');
    } finally {
      setPremiumBusy(false);
    }
  };

  const handleRequestPaidPlan = async (plan: 'monthly' | 'yearly') => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setPremiumBusy(true);
    try {
      const r = await requireAuthFetch('/api/premium/request-plan', {
        method: 'POST',
        body: JSON.stringify({ plan, contactNote: premiumContactNote.trim() }),
      });
      const d = await r.json();
      if (!r.ok) {
        onNotify(d.error || 'Дархост сабт нашуд.');
        return;
      }
      onNotify(d.message || 'Дархости Premium сабт шуд.');
      setPremiumContactNote('');
      await loadPremiumStatus();
    } catch {
      onNotify('Хатогии шабака.');
    } finally {
      setPremiumBusy(false);
    }
  };

  const patchServer = async (patch: Record<string, unknown>) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await requireAuthFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        onUserUpdated();
      } else {
        const d = await res.json().catch(() => ({}));
        onNotify(d.error || 'Танзимот сабт нашуд.');
      }
    } catch {
      onNotify('Танзимот сабт нашуд.');
    }
  };

  const loadBlocked = async () => {
    if (!user) return onRequireAuth();
    setModal('blocked');
    try {
      const r = await requireAuthFetch('/api/me/blocked');
      const d = await r.json();
      if (r.ok) setBlockedList(d.users ?? []);
    } catch {
      setBlockedList([]);
    }
  };

  const handleUnblock = async (targetId: number) => {
    try {
      const r = await requireAuthFetch(`/api/users/${targetId}/block`, { method: 'POST' });
      if (r.ok) {
        setBlockedList((prev) => prev.filter((u) => u.id !== targetId));
        onNotify('Аз блок бароварда шуд.');
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const handleDeviceLockCheck = async () => {
    setSecStatus('');
    try {
      if (window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) {
        setSecStatus('Дастгоҳи шумо қулфи биометриро дастгирӣ мекунад. Барои тасдиқи шахсият пароли ҳозираатонро ворид кунед.');
      } else {
        setSecStatus('Барои бехатарӣ пароли ҳозираатонро ворид ва тасдиқ кунед.');
      }
    } catch {
      setSecStatus('Барои тасдиқи амният пароли ҳозираро ворид кунед.');
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecLoading(true);
    setSecStatus('');
    try {
      const res = await requireAuthFetch('/api/me/password/verify', {
        method: 'POST',
        body: JSON.stringify({ password: secCurrentPass }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Парол нодуруст аст.');
      setSecVerified(true);
      setSecStatus('Парол тасдиқ шуд! Барои амният парол танҳо ҳамчун hash нигоҳ дошта мешавад.');
    } catch (err) {
      setSecVerified(false);
      setSecStatus(err instanceof Error ? err.message : 'Парол нодуруст аст.');
    } finally {
      setSecLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (secNewPass.length < 8) {
      setSecStatus('Пароли нав бояд ҳадди ақал аз 8 аломат иборат бошад.');
      return;
    }
    setSecLoading(true);
    setSecStatus('');
    try {
      const res = await requireAuthFetch('/api/me/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: secCurrentPass, newPassword: secNewPass }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ивази парол иҷро нашуд.');
      setSecCurrentPass('');
      setSecNewPass('');
      setSecVerified(false);
      setSecStatus('Пароли нав бо муваффақият сабт шуд.');
      onUserUpdated();
      onNotify('Парол навсозӣ шуд!');
    } catch (err) {
      setSecStatus(err instanceof Error ? err.message : 'Ивази парол иҷро нашуд.');
    } finally {
      setSecLoading(false);
    }
  };

  const handleExportData = () => {
    const payload = { exportedAt: new Date().toISOString(), user };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtime-data-${user?.username ?? 'guest'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Нусхаи маълумот боргирӣ шуд.');
  };

  const handleClearAiHistory = async () => {
    if (!user) return onRequireAuth();
    try {
      const res = await requireAuthFetch('/api/ai/conversations', { method: 'DELETE' });
      onNotify(res.ok ? 'Таърихи YouTime AI тоза карда шуд.' : 'Таърихи AI ҳоло тоза аст.');
    } catch {
      onNotify('Таърихи AI тоза карда нашуд.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      const res = await requireAuthFetch('/api/me', { method: 'DELETE' });
      if (res.ok) {
        await logOut();
        onNotify('Аккаунт нест карда шуд.');
        onClose();
        window.location.reload();
      }
    } catch {
      onNotify('Аккаунт нест карда нашуд.');
    }
  };

  const handleLogout = async () => {
    await logOut();
    onClose();
    onNotify('Шумо аз аккаунт баромадед.');
    window.location.reload();
  };

  const q = search.trim().toLowerCase();
  const match = (label: string) => !q || label.toLowerCase().includes(q);
  const langLabel = lang === 'tg' ? 'Тоҷикӣ' : lang === 'ru' ? 'Русский' : 'English';
  const themeLabel = theme === 'light' ? 'Сафед' : theme === 'dark' ? 'Торик' : 'Системавӣ';
  const aiLangLabel = (user?.aiLanguage ?? lang) === 'tg' ? 'Тоҷикӣ' : (user?.aiLanguage ?? lang) === 'ru' ? 'Русский' : 'English';
  const cooldown = canChangeUsername(user?.usernameChangedAt);

  const cyclePrivacy = (val: string) => (val === 'everyone' ? 'followers' : val === 'followers' ? 'nobody' : 'everyone');
  const privacyLabel = (val?: string) => (val === 'followers' ? 'Обуначиён' : val === 'nobody' ? 'Ҳеҷ кас' : 'Ҳама');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F4F3FA] text-[#0D0F1A] dark:bg-[#07070D] dark:text-[#F4F5FA]">
      {/* Header (PDF #35) */}
      <header className="shrink-0 px-4 pb-2 pt-3">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Бозгашт"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm dark:bg-white/10"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-lg font-extrabold">Танзимот</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-12">
        <div className="mx-auto max-w-xl space-y-5">
          {/* Search Bar */}
          <div className="flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 shadow-sm dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
            <Search className="h-4 w-4 text-[#9398B0]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ҷустуҷӯи танзимот"
              className="w-full bg-transparent text-sm outline-none placeholder-[#9398B0]"
            />
          </div>

          {/* Profile Summary Card (PDF #35) */}
          {user && !q && (
            <div className="flex items-center gap-3 rounded-3xl bg-gradient-to-r from-violet-50 via-white to-fuchsia-50 p-3.5 shadow-sm ring-1 ring-violet-100 dark:from-[#161529] dark:via-[#12131F] dark:to-[#1F1528] dark:ring-white/10">
              <div className="yt-story-ring shrink-0 rounded-full p-[2px]">
                <Avatar src={user.avatarUrl} name={user.fullName} size={50} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-extrabold">{user.fullName}</span>
                  {user.isVerified && <CheckCircle2 className="h-4 w-4 shrink-0 fill-sky-500 text-white" />}
                </div>
                <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">@{user.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setModal('account_info')}
                className="shrink-0 rounded-full bg-violet-100 px-4 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-200 dark:bg-violet-500/20 dark:text-violet-300"
              >
                Таҳрир
              </button>
            </div>
          )}

          {/* Premium & Verified Checkmark Banner Card */}
          {!q && (
            <button
              type="button"
              onClick={() => {
                setModal('premium');
                void loadPremiumStatus();
              }}
              className="group flex w-full items-center gap-3.5 rounded-3xl bg-gradient-to-r from-[#1A1438] via-[#2A1859] to-[#4A1C6B] p-4 text-left text-white shadow-lg shadow-violet-900/20 ring-1 ring-white/15 transition hover:brightness-110"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-[#1A1438] shadow-md">
                <Crown className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[15px] font-extrabold">YouTime Premium</span>
                  <BadgeCheck className="h-4 w-4 shrink-0 text-sky-400" />
                </div>
                <p className="mt-0.5 truncate text-[11.5px] text-white/80">
                  {user?.isVerified
                    ? 'Шумо галочкаи тасдиқи расмӣ доред ✓'
                    : premiumStatus?.freeSlot.remaining === 1
                      ? '1 галочкаи ройгон дастрас аст! Баъдан 5$/моҳ'
                      : 'Галочкаи тасдиқ: 5$/моҳ ё 45$/сол'}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                  user?.isVerified
                    ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40'
                    : premiumStatus?.freeSlot.remaining === 1
                      ? 'bg-amber-300 text-[#1A1438]'
                      : 'bg-white/15 text-white'
                }`}
              >
                {user?.isVerified
                  ? 'Фаъол'
                  : premiumStatus?.freeSlot.remaining === 1
                    ? '0$ • 1/1'
                    : '5$/моҳ'}
              </span>
            </button>
          )}

          {/* Section: Аккаунт */}
          {(match('Тарифи Premium') || match('Галочка') || match('Маълумоти шахсӣ') || match('Амният ва парол') || match('Тасдиқи ду омилӣ') || match('Дастгоҳҳои воридшуда')) && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-extrabold text-[#1E2233] dark:text-white">Аккаунт</h2>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {(match('Тарифи Premium') || match('Галочка')) && (
                  <NavRow
                    icon={BadgeCheck}
                    bg="bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300"
                    label="Тарифи Premium (Галочка)"
                    sub={
                      user?.isVerified
                        ? 'Галочкаи шумо фаъол аст ✓'
                        : premiumStatus?.freeSlot.remaining === 1
                          ? '1 галочкаи ройгон дастрас • Баъдан 5$/моҳ'
                          : '5$/моҳ • 45$/сол (ҷои ройгон гирифта шуд)'
                    }
                    value={user?.isVerified ? 'Фаъол' : premiumStatus?.freeSlot.remaining === 1 ? 'Ройгон (1)' : '5$'}
                    onClick={() => {
                      setModal('premium');
                      void loadPremiumStatus();
                    }}
                  />
                )}
                {match('Маълумоти шахсӣ') && (
                  <NavRow
                    icon={User}
                    bg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300"
                    label="Маълумоти шахсӣ"
                    sub={cooldown.allowed ? 'Тағйири номи корбар дастрас аст' : `Ивази @username: пас аз ${cooldown.daysLeft} рӯз`}
                    onClick={() => (user ? setModal('account_info') : onRequireAuth())}
                  />
                )}
                {match('Амният ва парол') && (
                  <NavRow
                    icon={Shield}
                    bg="bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300"
                    label="Амният ва парол"
                    onClick={() => (user ? setModal('security') : onRequireAuth())}
                  />
                )}
                {match('Тасдиқи ду омилӣ') && (
                  <ToggleRow
                    icon={ShieldCheck}
                    bg="bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300"
                    label="Тасдиқи ду омилӣ"
                    checked={Boolean(user?.twoFactorEnabled)}
                    onChange={(v) => patchServer({ twoFactorEnabled: v })}
                  />
                )}
                {match('Дастгоҳҳои воридшуда') && (
                  <NavRow
                    icon={Smartphone}
                    bg="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300"
                    label="Дастгоҳҳои воридшуда"
                    onClick={() => setModal('devices')}
                  />
                )}
              </div>
            </section>
          )}

          {/* Section: Махфият */}
          {(match('Аккаунти пӯшида') || match('Story ва Live') || match('Паёмҳо') || match('Шарҳҳо') || match('Қайдҳо ва зикрҳо') || match('Блокшудагон')) && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-extrabold text-[#1E2233] dark:text-white">Махфият</h2>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {match('Аккаунти пӯшида') && (
                  <ToggleRow
                    icon={EyeOff}
                    bg="bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300"
                    label="Аккаунти пӯшида"
                    sub="Танҳо пайравон шуморо мебинанд"
                    checked={Boolean(user?.isPrivate)}
                    onChange={(v) => patchServer({ isPrivate: v })}
                  />
                )}
                {match('Story ва Live') && (
                  <NavRow
                    icon={Camera}
                    bg="bg-pink-100 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300"
                    label="Story ва Live"
                    value={privacyLabel(user?.storyPrivacy)}
                    onClick={() => patchServer({ storyPrivacy: cyclePrivacy(user?.storyPrivacy ?? 'everyone') })}
                  />
                )}
                {match('Паёмҳо') && (
                  <NavRow
                    icon={MessageCircle}
                    bg="bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300"
                    label="Паёмҳо"
                    value={privacyLabel(user?.messagePermission)}
                    onClick={() => patchServer({ messagePermission: cyclePrivacy(user?.messagePermission ?? 'everyone') })}
                  />
                )}
                {match('Шарҳҳо') && (
                  <NavRow
                    icon={MessageSquare}
                    bg="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300"
                    label="Шарҳҳо"
                    value={privacyLabel(user?.commentPermission)}
                    onClick={() => patchServer({ commentPermission: cyclePrivacy(user?.commentPermission ?? 'everyone') })}
                  />
                )}
                {match('Қайдҳо ва зикрҳо') && (
                  <NavRow
                    icon={AtSign}
                    bg="bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
                    label="Қайдҳо ва зикрҳо"
                    value={privacyLabel(user?.allowMentions)}
                    onClick={() => patchServer({ allowMentions: cyclePrivacy(user?.allowMentions ?? 'everyone') })}
                  />
                )}
                {match('Блокшудагон') && (
                  <NavRow
                    icon={Ban}
                    bg="bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                    label="Блокшудагон"
                    onClick={loadBlocked}
                  />
                )}
              </div>
            </section>
          )}

          {/* Section: Огоҳиномаҳо */}
          {(match('Огоҳиномаҳои push') || match('Лайк ва шарҳ') || match('Паёмҳои нав')) && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-extrabold text-[#1E2233] dark:text-white">Огоҳиномаҳо</h2>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {match('Огоҳиномаҳои push') && (
                  <ToggleRow
                    icon={Bell}
                    bg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300"
                    label="Огоҳиномаҳои push"
                    checked={user?.pushNotifications !== false}
                    onChange={(v) => patchServer({ pushNotifications: v })}
                  />
                )}
                {match('Лайк ва шарҳ') && (
                  <ToggleRow
                    icon={Heart}
                    bg="bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                    label="Лайк ва шарҳ"
                    checked={user?.notifyLikes !== false}
                    onChange={(v) => patchServer({ notifyLikes: v, notifyComments: v })}
                  />
                )}
                {match('Паёмҳои нав') && (
                  <ToggleRow
                    icon={Send}
                    bg="bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300"
                    label="Паёмҳои нав"
                    checked={user?.notifyMessages !== false}
                    onChange={(v) => patchServer({ notifyMessages: v })}
                  />
                )}
              </div>
            </section>
          )}

          {/* Section: Барнома (PDF #36) */}
          {(match('Забон') || match('Мавзӯъ') || match('Сифати видео') || match('Захираи маълумот') || match('Боргириҳо') || match('Насби барнома')) && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-extrabold text-[#1E2233] dark:text-white">Барнома</h2>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {match('Забон') && (
                  <NavRow
                    icon={Globe}
                    bg="bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300"
                    label="Забон"
                    value={langLabel}
                    onClick={() => {
                      const next: AppLang = lang === 'tg' ? 'ru' : lang === 'ru' ? 'en' : 'tg';
                      onChangeLang(next);
                      patchServer({ language: next });
                    }}
                  />
                )}
                {match('Мавзӯъ') && (
                  <NavRow
                    icon={Sun}
                    bg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300"
                    label="Мавзӯъ"
                    value={themeLabel}
                    onClick={() => {
                      const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
                      onChangeTheme(next);
                      patchServer({ theme: next });
                    }}
                  />
                )}
                {match('Сифати видео') && (
                  <NavRow
                    icon={PlaySquare}
                    bg="bg-pink-100 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300"
                    label="Сифати видео"
                    value={user?.videoQuality === '1080p' ? '1080p HD' : user?.videoQuality === '720p' ? '720p' : 'Автоматӣ'}
                    onClick={() => {
                      const next = user?.videoQuality === 'auto' ? '1080p' : user?.videoQuality === '1080p' ? '720p' : 'auto';
                      patchServer({ videoQuality: next });
                    }}
                  />
                )}
                {match('Захираи маълумот') && (
                  <NavRow
                    icon={Database}
                    bg="bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300"
                    label="Захираи маълумот"
                    onClick={() => {
                      const next = !neonEffects;
                      onChangeNeon(next);
                      onChangeAnimations(next);
                      onChangeFontSize(fontSize === 'md' ? 'md' : 'md');
                      onNotify(next ? 'Эффектҳои визуалӣ фаъол шуд.' : 'Реҷаи сарфакорӣ фаъол шуд.');
                    }}
                  />
                )}
                {match('Боргириҳо') && (
                  <NavRow
                    icon={Download}
                    bg="bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300"
                    label="Боргириҳо"
                    value="JSON"
                    onClick={handleExportData}
                  />
                )}
                {match('Насби барнома') && (
                  <NavRow
                    icon={Smartphone}
                    bg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300"
                    label="Насби барнома"
                    sub={pwa.isInstalled ? 'Дар дастгоҳ насб шудааст' : 'Ҳамчун барнома дар экран'}
                    value={pwa.isInstalled ? 'Насбшуда' : 'PWA'}
                    onClick={async () => {
                      if (pwa.isInstalled) {
                        onNotify('YouTime аллакай дар дастгоҳи шумо насб шудааст.');
                        return;
                      }
                      if (pwa.isInstallable) {
                        const accepted = await pwa.install();
                        if (accepted) {
                          onNotify('YouTime бо муваффақият насб шуд!');
                        }
                        return;
                      }
                      setModal('install_guide');
                    }}
                  />
                )}
              </div>
            </section>
          )}

          {/* Section: YouTime AI (PDF #36) */}
          {(match('AI фаъол') || match('Забони AI') || match('Таърихи AI') || match('Тоза кардани таърих')) && (
            <section>
              <div className="mb-2 flex items-center gap-2 px-1">
                <h2 className="text-[13px] font-extrabold text-[#1E2233] dark:text-white">YouTime AI</h2>
                <span className="yt-gradient-btn rounded-full px-2 py-0.5 text-[10px] font-bold text-white">
                  ✦ AI
                </span>
              </div>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {match('AI фаъол') && (
                  <ToggleRow
                    icon={Sparkles}
                    bg="bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300"
                    label="AI фаъол"
                    checked={user?.aiEnabled !== false}
                    onChange={(v) => patchServer({ aiEnabled: v })}
                  />
                )}
                {match('Забони AI') && (
                  <NavRow
                    icon={Languages}
                    bg="bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300"
                    label="Забони AI"
                    value={aiLangLabel}
                    onClick={() => {
                      const curr = user?.aiLanguage ?? lang;
                      const next = curr === 'tg' ? 'ru' : curr === 'ru' ? 'en' : 'tg';
                      patchServer({ aiLanguage: next });
                    }}
                  />
                )}
                {match('Таърихи AI') && (
                  <NavRow
                    icon={History}
                    bg="bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300"
                    label="Таърихи AI"
                    onClick={() => onNotify('Таърихи чатҳоро дар бахши YouTime AI дидан мумкин аст.')}
                  />
                )}
                {match('Тоза кардани таърих') && (
                  <NavRow
                    icon={Trash2}
                    bg="bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                    label="Тоза кардани таърих"
                    onClick={handleClearAiHistory}
                  />
                )}
              </div>
            </section>
          )}

          {/* Section: Кӯмак (PDF #36) */}
          {(match('Маркази кӯмак') || match('Мушкилотро хабар деҳ') || match('Дар бораи YouTime') || match('Сиёсати махфият') || match('Шартҳои истифода')) && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-extrabold text-[#1E2233] dark:text-white">Кӯмак</h2>
              <div className="divide-y divide-black/5 overflow-hidden rounded-3xl bg-white shadow-sm dark:divide-white/10 dark:bg-[#12131F] dark:ring-1 dark:ring-white/10">
                {match('Маркази кӯмак') && (
                  <NavRow icon={HelpCircle} bg="bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300" label="Маркази кӯмак" onClick={() => setModal('help')} />
                )}
                {match('Мушкилотро хабар деҳ') && (
                  <NavRow icon={AlertTriangle} bg="bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300" label="Мушкилотро хабар деҳ" onClick={() => setModal('report')} />
                )}
                {match('Дар бораи YouTime') && (
                  <NavRow icon={Info} bg="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300" label="Дар бораи YouTime" onClick={() => setModal('about')} />
                )}
                {match('Сиёсати махфият') && (
                  <NavRow icon={ShieldCheck} bg="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300" label="Сиёсати махфият" onClick={() => setModal('privacy_policy')} />
                )}
                {match('Шартҳои истифода') && (
                  <NavRow icon={FileText} bg="bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300" label="Шартҳои истифода" onClick={() => setModal('terms')} />
                )}
              </div>
            </section>
          )}

          {/* Logout button + Version (PDF #36) */}
          {user && (
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white py-3.5 text-sm font-bold text-rose-600 shadow-sm hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#12131F] dark:text-rose-400"
              >
                <LogOut className="h-4.5 w-4.5" />
                <span>Баромадан аз аккаунт</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete((v) => !v)}
                className="w-full text-center text-xs font-semibold text-rose-500/80 hover:underline"
              >
                {confirmDelete ? 'Бекор кардани несткунӣ' : 'Нест кардани аккаунт'}
              </button>
              {confirmDelete && (
                <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3 text-center text-xs dark:border-rose-500/40 dark:bg-rose-950/30">
                  <p className="mb-2 font-semibold text-rose-700 dark:text-rose-200">
                    Ҳамаи видеоҳо ва маълумоти шумо ба таври доимӣ нест мешаванд.
                  </p>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="rounded-full bg-rose-600 px-4 py-1.5 font-bold text-white"
                  >
                    Тасдиқ: Нест кардан
                  </button>
                </div>
              )}
            </div>
          )}

          <p className="pt-2 text-center text-xs font-semibold text-[#7A8098]">
            <span className="font-extrabold text-[#0D0F1A] dark:text-white">You</span>
            <span className="font-extrabold text-violet-600 dark:text-violet-400">Time</span> версия 1.0
          </p>
        </div>
      </div>

      {/* Sub-Modals */}
      {modal && (
        <div
          onClick={() => setModal(null)}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#121320]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {modal === 'security' && 'Амният ва парол'}
                {modal === 'account_info' && 'Маълумоти шахсӣ'}
                {modal === 'devices' && 'Дастгоҳҳои воридшуда'}
                {modal === 'blocked' && 'Блокшудагон'}
                {modal === 'help' && 'Маркази кӯмак'}
                {modal === 'report' && 'Мушкилотро хабар деҳ'}
                {modal === 'about' && 'Дар бораи YouTime'}
                {modal === 'privacy_policy' && 'Сиёсати махфият'}
                {modal === 'terms' && 'Шартҳои истифода'}
                {modal === 'premium' && 'YouTime Premium'}
                {modal === 'install_guide' && 'Насби барнома'}
              </h3>
              <button type="button" onClick={() => setModal(null)} className="rounded-full bg-black/5 p-1.5 dark:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === 'premium' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-violet-50 to-sky-50 p-3.5 ring-1 ring-violet-100 dark:from-[#1B1836] dark:to-[#102235] dark:ring-white/10">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500 text-white shadow-sm">
                      <BadgeCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold">Галочкаи тасдиқи YouTime</p>
                      <p className="text-[11px] text-[#5A6075] dark:text-[#A9B1C8]">
                        Дар профил, видеоҳо, шарҳҳо ва ҷустуҷӯ намоён мешавад
                      </p>
                    </div>
                  </div>
                </div>

                {premiumLoading && !premiumStatus ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#7A8098]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Боргузорӣ...</span>
                  </div>
                ) : (
                  <>
                    {/* Current Status Banner */}
                    {user?.isVerified && (
                      <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          {premiumStatus?.mySubscription?.isFreeFounder
                            ? 'Шумо галочкаи ягонаи ройгони аввалинро гирифтаед!'
                            : 'Галочкаи Premium-и шумо фаъол аст!'}
                        </span>
                      </div>
                    )}

                    {!user?.isVerified && premiumStatus?.mySubscription?.status === 'pending_payment' && (
                      <div className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30">
                        <p className="font-bold">
                          Дархост барои тарифи{' '}
                          {premiumStatus.mySubscription.plan === 'yearly' ? '45$/сол' : '5$/моҳ'} сабт шудааст.
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-85">
                          Пас аз тасдиқи пардохт галочка ба таври худкор фаъол мешавад.
                        </p>
                      </div>
                    )}

                    {/* Plan 1: Single Platform-Wide FREE Slot */}
                    <div
                      className={`rounded-2xl p-4 ring-1 ${
                        premiumStatus?.freeSlot.remaining === 1
                          ? 'bg-gradient-to-br from-amber-50 via-white to-violet-50 ring-amber-300 dark:from-[#262010] dark:via-[#161529] dark:to-[#1C1630] dark:ring-amber-400/50'
                          : 'bg-[#F6F6FB] opacity-85 ring-black/5 dark:bg-white/[0.04] dark:ring-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Crown className="h-4 w-4 text-amber-500" />
                            <h4 className="text-sm font-extrabold">Аввалин галочкаи ройгон</h4>
                          </div>
                          <p className="mt-1 text-[11px] text-[#5A6075] dark:text-[#A9B1C8]">
                            Танҳо барои <b>1 аккаунт</b> дар тамоми шабакаи YouTime. Касе аввал гирад — тамом!
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-display text-xl font-extrabold">$0</div>
                          <div className="text-[10px] font-bold text-amber-600 dark:text-amber-300">
                            {premiumStatus?.freeSlot.remaining ?? 0} / 1 дастрас
                          </div>
                        </div>
                      </div>

                      {premiumStatus?.freeSlot.remaining === 1 ? (
                        <button
                          type="button"
                          disabled={premiumBusy || Boolean(user?.isVerified)}
                          onClick={handleClaimFreeVerified}
                          className="yt-gradient-btn mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-white shadow-md disabled:opacity-50"
                        >
                          {premiumBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <BadgeCheck className="h-4 w-4" />
                          )}
                          <span>{user ? 'Гирифтани галочкаи ройгон' : 'Ворид шуда, ройгон гиред'}</span>
                        </button>
                      ) : (
                        <div className="mt-3 rounded-xl bg-black/5 px-3 py-2 text-center text-[11px] font-bold text-[#6B7280] dark:bg-white/10 dark:text-[#A9B1C8]">
                          Гирифта шуд
                          {premiumStatus?.freeSlot.claimedByUsername
                            ? ` аз ҷониби @${premiumStatus.freeSlot.claimedByUsername}`
                            : ''}
                          {' '}— дигар аккаунтҳо бо пул мегиранд
                        </div>
                      )}
                    </div>

                    {/* Paid Plans Contact Note (shown when online Stripe checkout is not yet configured) */}
                    {!user?.isVerified && !premiumStatus?.onlinePaymentConfigured && (
                      <div>
                        <label className="text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                          Алоқа барои пардохт (Telegram ё телефон — ихтиёрӣ)
                        </label>
                        <input
                          value={premiumContactNote}
                          onChange={(e) => setPremiumContactNote(e.target.value)}
                          placeholder="Масалан: @username ё +992..."
                          maxLength={160}
                          className="mt-1 w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2 text-xs outline-none dark:bg-white/10"
                        />
                      </div>
                    )}

                    {/* Plan 2 & 3: Monthly $5 & Yearly $45 */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex flex-col justify-between rounded-2xl bg-white p-4 ring-1 ring-black/10 dark:bg-white/[0.04] dark:ring-white/10">
                        <div>
                          <p className="text-xs font-bold text-[#5A6075] dark:text-[#9CA3AF]">Моҳона</p>
                          <div className="mt-1 flex items-baseline gap-1">
                            <span className="font-display text-2xl font-extrabold">$5</span>
                            <span className="text-[11px] text-[#7A8098]">/ моҳ</span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#7A8098]">Галочка барои 30 рӯз</p>
                        </div>
                        <button
                          type="button"
                          disabled={premiumBusy || Boolean(user?.isVerified)}
                          onClick={() => handleRequestPaidPlan('monthly')}
                          className="mt-3 w-full rounded-xl bg-violet-100 py-2 text-xs font-bold text-violet-700 hover:bg-violet-200 disabled:opacity-50 dark:bg-violet-500/20 dark:text-violet-200"
                        >
                          {user?.isVerified ? 'Фаъол' : 'Интихоби 5$/моҳ'}
                        </button>
                      </div>

                      <div className="relative flex flex-col justify-between rounded-2xl bg-gradient-to-br from-violet-600/10 to-fuchsia-500/10 p-4 ring-2 ring-violet-500/70 dark:from-violet-600/20 dark:to-fuchsia-600/15">
                        <span className="absolute -top-2.5 right-3 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                          -25% сарфа
                        </span>
                        <div>
                          <p className="text-xs font-bold text-violet-700 dark:text-violet-300">Солона</p>
                          <div className="mt-1 flex items-baseline gap-1">
                            <span className="font-display text-2xl font-extrabold">$45</span>
                            <span className="text-[11px] text-[#7A8098]">/ сол</span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#7A8098]">365 рӯз • 15$ арзонтар</p>
                        </div>
                        <button
                          type="button"
                          disabled={premiumBusy || Boolean(user?.isVerified)}
                          onClick={() => handleRequestPaidPlan('yearly')}
                          className="yt-gradient-btn mt-3 w-full rounded-xl py-2 text-xs font-extrabold text-white shadow disabled:opacity-50"
                        >
                          {user?.isVerified ? 'Фаъол' : 'Интихоби 45$/сол'}
                        </button>
                      </div>
                    </div>

                    {!premiumStatus?.onlinePaymentConfigured && (
                      <p className="rounded-xl bg-black/[0.03] px-3 py-2 text-[10.5px] leading-relaxed text-[#6B7280] dark:bg-white/[0.05] dark:text-[#9CA3AF]">
                        Пардохти автоматии корт (Stripe) ҳоло пайваст нашудааст. Пас аз интихоби тарифи 5$/моҳ ё 45$/сол дархости шумо ба маъмури YouTime фиристода мешавад ва баъди тасдиқи пардохт галочка фаъол мегардад.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {modal === 'account_info' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-[#6B7280]">Ном ва насаб</label>
                  <input
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#6B7280]">Дар бораи ман (Bio)</label>
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    rows={3}
                    className="mt-1 w-full resize-none rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
                  />
                </div>
                <p className="text-[11px] text-[#7A8098]">
                  Номи корбар: <b>@{user?.username}</b> (
                  {cooldown.allowed ? 'иваз кардан дастрас' : `пас аз ${cooldown.daysLeft} рӯз иваз мешавад`})
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await patchServer({ fullName: editFullName.trim(), bio: editBio.trim() });
                    onNotify('Маълумоти профил навсозӣ шуд!');
                    setModal(null);
                  }}
                  className="yt-gradient-btn w-full rounded-full py-2.5 text-sm font-bold text-white"
                >
                  Захира кардан
                </button>
              </div>
            )}

            {modal === 'security' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleDeviceLockCheck}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-violet-300 bg-violet-50 py-2.5 text-xs font-bold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"
                >
                  <Fingerprint className="h-4 w-4" /> Санҷиши қулфи дастгоҳ
                </button>
                <form onSubmit={handleVerifyPassword} className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold">
                    <Lock className="h-3.5 w-3.5 text-violet-500" /> Пароли ҳозира
                  </label>
                  <input
                    type="password"
                    value={secCurrentPass}
                    onChange={(e) => setSecCurrentPass(e.target.value)}
                    placeholder="Пароли ҳозира..."
                    className="w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
                  />
                  <button
                    type="submit"
                    disabled={secLoading || !secCurrentPass}
                    className="w-full rounded-full bg-slate-900 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-white/15"
                  >
                    Тасдиқи парол
                  </button>
                </form>
                <form onSubmit={handleChangePassword} className="space-y-2 border-t border-black/5 pt-3 dark:border-white/10">
                  <label className="text-xs font-bold">Пароли нав (ҳадди ақал 8 аломат)</label>
                  <input
                    type="password"
                    value={secNewPass}
                    onChange={(e) => setSecNewPass(e.target.value)}
                    placeholder="Пароли нав..."
                    className="w-full rounded-2xl bg-[#F3F2FA] px-3.5 py-2.5 text-sm outline-none dark:bg-white/10"
                  />
                  <button
                    type="submit"
                    disabled={secLoading || secNewPass.length < 8}
                    className="yt-gradient-btn w-full rounded-full py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Иваз кардани парол
                  </button>
                </form>
                {secStatus && (
                  <p className={`rounded-xl p-2.5 text-xs font-medium ${secVerified ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'}`}>
                    {secStatus}
                  </p>
                )}
              </div>
            )}

            {modal === 'devices' && (
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-3 rounded-2xl bg-[#F3F2FA] p-3.5 dark:bg-white/5">
                  <Smartphone className="h-5 w-5 text-emerald-500" />
                  <div>
                    <div className="font-bold">Ин дастгоҳ (Фаъол)</div>
                    <div className="text-xs text-[#7A8098]">Сессияи ҳозира — YouTime Web</div>
                  </div>
                </div>
              </div>
            )}

            {modal === 'blocked' && (
              <div className="space-y-2">
                {blockedList.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#9398B0]">Ягон корбар блок карда нашудааст.</p>
                ) : (
                  blockedList.map((u) => (
                    <div key={u.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F3F2FA] p-2.5 dark:bg-white/5">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={u.avatarUrl} name={u.fullName} size={36} />
                        <div>
                          <div className="text-xs font-bold">{u.fullName}</div>
                          <div className="text-[11px] text-[#9398B0]">@{u.username}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnblock(u.id)}
                        className="rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-600 shadow-sm dark:bg-white/10"
                      >
                        Озод
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {modal === 'help' && (
              <p className="text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA]">
                Дар YouTime ҳамаи видеоҳо, Story, шарҳҳо ва расми профил тавассути филтри автоматии AI барои бехатарӣ санҷида мешаванд. Паёмҳои хусусии чат ва гурӯҳҳо пурра махфӣ буда, аз филтри AI берун мемонанд.
              </p>
            )}

            {modal === 'report' && (
              <div className="space-y-3">
                <textarea
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  rows={4}
                  placeholder="Мушкилиро муфассал тавсиф кунед..."
                  className="w-full resize-none rounded-2xl bg-[#F3F2FA] p-3 text-sm outline-none dark:bg-white/10"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!reportText.trim()) return;
                    setReportText('');
                    setModal(null);
                    onNotify('Гузориши шумо фиристода шуд. Ташаккур!');
                  }}
                  className="yt-gradient-btn w-full rounded-full py-2.5 text-sm font-bold text-white"
                >
                  Фиристодан
                </button>
              </div>
            )}

            {modal === 'about' && (
              <p className="text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA]">
                <b>YouTime v1.0</b> — платформаи муосири видеоии тоҷикӣ бо Clips, Stories, Студияи таҳрир, YouTime AI, Live, паёмрасони тезкор ва аналитикаи воқеӣ.
              </p>
            )}

            {modal === 'privacy_policy' && (
              <p className="text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA]">
                Маълумоти корбарон дар базаи бехатари Cloud SQL нигоҳ дошта мешавад. Паролҳо танҳо бо усули шифршудаи scrypt сабт мешаванд. Шумо метавонед дар ҳар вақт нусхаи маълумоти худро боргирӣ ё аккаунтро нест кунед.
              </p>
            )}

            {modal === 'terms' && (
              <p className="text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA]">
                Дар YouTime нашри мӯҳтавои зӯроварӣ, терроризм, экстремизм ва мӯҳтавои фаҳшу шаҳвонӣ (18+) қатъиян манъ аст. Ҳама гуна вайронкунӣ ба таври худкор аз ҷониби система нест карда мешавад.
              </p>
            )}

            {modal === 'install_guide' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl bg-[#F3F2FA] p-3 dark:bg-white/[0.06]">
                  <YouTimeLogo size={52} />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold">YouTime</div>
                    <div className="text-[11px] text-[#7A8098]">Барномаи расмӣ (PWA) · ройгон</div>
                  </div>
                </div>
                {pwa.isIOS ? (
                  <ol className="space-y-2 text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA] list-decimal list-inside">
                    <li>Дар Safari тугмаи <b>Share (Мубодила)</b>-ро пахш кунед.</li>
                    <li>Ба поён фаромада <b>Add to Home Screen</b>-ро интихоб намоед.</li>
                    <li>Тугмаи <b>Add</b>-ро пахш кунед — нишонаи YouTime дар экран пайдо мешавад.</li>
                  </ol>
                ) : (
                  <ol className="space-y-2 text-xs leading-relaxed text-[#5A6075] dark:text-[#C5C8DA] list-decimal list-inside">
                    <li>Дар Chrome менюи <b>⋮</b>-ро кушоед.</li>
                    <li><b>Насби барнома (Install app)</b> ё <b>Ба экран илова кун</b>-ро пахш кунед.</li>
                    <li>Бо пахши <b>Насб</b> YouTime ҳамчун барномаи алоҳида боз мешавад.</li>
                  </ol>
                )}
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="yt-gradient-btn w-full rounded-full py-2.5 text-sm font-bold text-white"
                >
                  Фаҳмо
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NavRow({
  icon: Icon,
  bg,
  label,
  sub,
  value,
  onClick,
}: {
  icon: React.FC<{ className?: string }>;
  bg: string;
  label: string;
  sub?: string;
  value?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
        <Icon className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold">{label}</div>
        {sub && <div className="truncate text-[10.5px] text-[#7A8098]">{sub}</div>}
      </div>
      {value && <span className="shrink-0 text-xs font-medium text-[#7A8098]">{value}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-[#B4B9C9]" />
    </button>
  );
}

function ToggleRow({
  icon: Icon,
  bg,
  label,
  sub,
  checked,
  onChange,
}: {
  icon: React.FC<{ className?: string }>;
  bg: string;
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
        <Icon className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold">{label}</div>
        {sub && <div className="truncate text-[10.5px] text-[#7A8098]">{sub}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'yt-gradient-btn' : 'bg-black/15 dark:bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}
