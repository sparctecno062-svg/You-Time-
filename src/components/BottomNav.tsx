import React, { useId } from 'react';
import {
  Home,
  Search,
  User,
  MessageSquare,
  BarChart3,
  Shield,
  Settings,
  PlusSquare,
  Radio,
  Sparkles,
  PlaySquare,
  Download,
} from 'lucide-react';
import type { AppTab } from '../types';
import { YouTimeLogo } from './YouTimeLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Avatar } from './Avatar';
import { t, type AppLang } from '../utils/i18n';

interface NavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  lang: AppLang;
  isAdmin?: boolean;
  userAvatarUrl?: string;
  userName?: string;
  onOpenCreate: () => void;
  onOpenMessages: () => void;
  onOpenAnalytics: () => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  onOpenLive?: () => void;
  unreadMessages?: number;
}

function FourPointSparkle({ active }: { active: boolean }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `ytAiGrad-${uid}`;
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill={active ? `url(#${gradId})` : 'none'}
      stroke={active ? 'none' : 'currentColor'}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path d="M12 2.5C12.8 8.2 15.8 11.2 21.5 12C15.8 12.8 12.8 15.8 12 21.5C11.2 15.8 8.2 12.8 2.5 12C8.2 11.2 11.2 8.2 12 2.5Z" />
    </svg>
  );
}

function ClipsNavIcon({ active }: { active: boolean }) {
  if (!active) {
    return <PlaySquare size={24} strokeWidth={1.8} />;
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="currentColor" />
      <path d="M9.8 8.2L16.2 12L9.8 15.8V8.2Z" className="fill-white dark:fill-[#0B0C14]" />
    </svg>
  );
}

export function BottomNav({
  activeTab,
  onSelectTab,
  lang,
  userAvatarUrl,
  userName,
}: Pick<NavProps, 'activeTab' | 'onSelectTab' | 'lang' | 'userAvatarUrl' | 'userName'>) {
  return (
    <nav
      aria-label="Менюи асосӣ"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B0C14]/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-white/10"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5 items-center h-[60px] max-w-xl mx-auto px-2">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label={t(lang, 'home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`flex items-center justify-center min-h-[44px] transition-colors ${
            activeTab === 'home'
              ? 'text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-[#9398B0]'
          }`}
        >
          <Home size={24} strokeWidth={activeTab === 'home' ? 2.5 : 1.8} fill={activeTab === 'home' ? 'currentColor' : 'none'} />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('clips')}
          aria-label={t(lang, 'clips')}
          aria-current={activeTab === 'clips' ? 'page' : undefined}
          className={`flex items-center justify-center min-h-[44px] transition-colors ${
            activeTab === 'clips'
              ? 'text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-[#9398B0]'
          }`}
        >
          <ClipsNavIcon active={activeTab === 'clips'} />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ai')}
          aria-label="YouTime AI"
          aria-current={activeTab === 'ai' ? 'page' : undefined}
          className={`flex items-center justify-center min-h-[44px] transition-transform active:scale-95 ${
            activeTab === 'ai'
              ? 'text-violet-600 dark:text-violet-400 scale-110'
              : 'text-slate-700 dark:text-[#C5C8DA]'
          }`}
        >
          <FourPointSparkle active={activeTab === 'ai'} />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('search')}
          aria-label={t(lang, 'search')}
          aria-current={activeTab === 'search' ? 'page' : undefined}
          className={`flex items-center justify-center min-h-[44px] transition-colors ${
            activeTab === 'search'
              ? 'text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-[#9398B0]'
          }`}
        >
          <Search size={24} strokeWidth={activeTab === 'search' ? 2.6 : 1.8} />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          aria-label={t(lang, 'profile')}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className="flex items-center justify-center min-h-[44px]"
        >
          {userAvatarUrl || userName ? (
            <span
              className={`rounded-full p-[2px] transition-all ${
                activeTab === 'profile'
                  ? 'bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-amber-400'
                  : 'ring-1 ring-slate-300 dark:ring-white/25'
              }`}
            >
              <Avatar src={userAvatarUrl} name={userName || 'YouTime'} size={26} />
            </span>
          ) : (
            <User
              size={24}
              strokeWidth={activeTab === 'profile' ? 2.5 : 1.8}
              className={activeTab === 'profile' ? 'text-slate-950 dark:text-white' : 'text-slate-600 dark:text-[#9398B0]'}
            />
          )}
        </button>
      </div>
    </nav>
  );
}

export function DesktopSidebar({
  activeTab,
  onSelectTab,
  lang,
  isAdmin,
  userAvatarUrl,
  userName,
  onOpenCreate,
  onOpenMessages,
  onOpenAnalytics,
  onOpenSettings,
  onOpenAdmin,
  onOpenLive,
  unreadMessages = 0,
}: NavProps) {
  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t(lang, 'home'), icon: <Home size={20} /> },
    { id: 'clips', label: t(lang, 'clips'), icon: <PlaySquare size={20} /> },
    { id: 'ai', label: `YouTime ${t(lang, 'ai')}`, icon: <Sparkles size={20} /> },
    { id: 'search', label: t(lang, 'search'), icon: <Search size={20} /> },
    {
      id: 'profile',
      label: t(lang, 'profile'),
      icon: userAvatarUrl || userName ? <Avatar src={userAvatarUrl} name={userName || 'YT'} size={22} /> : <User size={20} />,
    },
  ];

  const pwa = usePWAInstall();

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#090A12] px-4 py-6 justify-between">
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 px-2 text-left"
        >
          <YouTimeLogo size={34} />
          <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            You<span className="text-violet-600">Time</span>
          </span>
        </button>

        <nav aria-label="Менюи компютер" className="space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-violet-600/12 to-fuchsia-500/10 text-violet-700 dark:text-white ring-1 ring-violet-500/20'
                    : 'text-slate-600 dark:text-[#9AA0B8] hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] space-y-1.5">
          <button
            type="button"
            onClick={onOpenCreate}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold yt-gradient-btn text-white shadow-md shadow-violet-500/20 transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <PlusSquare size={19} />
            <span>{t(lang, 'addVideo')}</span>
          </button>

          {onOpenLive && (
            <button
              type="button"
              onClick={onOpenLive}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 whitespace-nowrap"
            >
              <Radio size={19} />
              <span>Прямой эфир</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMessages}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-600 dark:text-[#9AA0B8] hover:bg-slate-100 dark:hover:bg-white/[0.05] whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <MessageSquare size={19} />
              <span>{t(lang, 'messages')}</span>
            </span>
            {unreadMessages > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                {unreadMessages}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAnalytics}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-600 dark:text-[#9AA0B8] hover:bg-slate-100 dark:hover:bg-white/[0.05] whitespace-nowrap"
          >
            <BarChart3 size={19} />
            <span>{t(lang, 'analytics')}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 whitespace-nowrap"
            >
              <Shield size={19} />
              <span>{t(lang, 'admin')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1">
        {!pwa.isInstalled && pwa.isInstallable && (
          <button
            type="button"
            onClick={() => void pwa.install()}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-violet-600 dark:text-violet-300 bg-violet-500/10 hover:bg-violet-500/15 whitespace-nowrap"
          >
            <Download size={18} />
            <span>Насби барнома</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-600 dark:text-[#9AA0B8] hover:bg-slate-100 dark:hover:bg-white/[0.05] whitespace-nowrap"
        >
          <Settings size={19} />
          <span>{t(lang, 'settings')}</span>
        </button>
      </div>
    </aside>
  );
}
