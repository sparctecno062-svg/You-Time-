import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  Trash2,
  Heart,
  UserPlus,
  MessageCircle,
  Trophy,
  Gift,
  ShieldAlert,
} from 'lucide-react';
import type { NotificationItem } from '../types';
import { Avatar } from '../components/Avatar';
import { formatRelativeTime } from '../utils/analytics';
import { filterNotificationsByTab, type NotificationFilterTab } from '../utils/features';

export function NotificationsDrawer({
  open,
  notifications,
  onClose,
  onMarkAllRead,
  onClearAll,
}: {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}) {
  const [tab, setTab] = useState<NotificationFilterTab>('all');

  if (!open) return null;

  const tabs: Array<{ id: NotificationFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'Ҳама', count: notifications.length },
    { id: 'likes', label: 'Лайкҳо', count: filterNotificationsByTab(notifications, 'likes').length },
    { id: 'follows', label: 'Обунаҳо', count: filterNotificationsByTab(notifications, 'follows').length },
    { id: 'comments', label: 'Шарҳҳо', count: filterNotificationsByTab(notifications, 'comments').length },
    { id: 'milestones', label: 'Табрикнома', count: filterNotificationsByTab(notifications, 'milestones').length },
  ];

  const filtered = filterNotificationsByTab(notifications, tab);

  const iconForType = (type: string) => {
    if (type === 'moderation_alert') {
      return <ShieldAlert size={13} className="text-white" />;
    }
    if (type === 'like' || type === 'comment_like' || type === 'story') {
      return <Heart size={13} className="text-white" fill="white" />;
    }
    if (type === 'follow' || type === 'follow_request') {
      return <UserPlus size={13} className="text-white" />;
    }
    if (type === 'milestone') {
      return <Trophy size={13} className="text-white" />;
    }
    if (type === 'gift') {
      return <Gift size={13} className="text-white" />;
    }
    return <MessageCircle size={13} className="text-white" />;
  };

  const badgeBgForType = (type: string) => {
    if (type === 'moderation_alert') return 'bg-red-600';
    if (type === 'like' || type === 'comment_like' || type === 'story') return 'bg-rose-500';
    if (type === 'follow' || type === 'follow_request') return 'bg-violet-600';
    if (type === 'milestone') return 'bg-amber-500';
    if (type === 'gift') return 'bg-fuchsia-500';
    return 'bg-sky-500';
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#07070D] flex flex-col">
      <header className="h-14 px-4 border-b border-slate-100 dark:border-white/[0.08] flex items-center justify-between bg-white/95 dark:bg-[#0B0C14]/95 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Бозгашт"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <ArrowLeft size={20} />
          </button>
          <Bell size={18} className="text-violet-600" />
          <h2 className="text-base font-bold text-slate-950 dark:text-white">Огоҳиномаҳо</h2>
        </div>

        <div className="flex items-center gap-1">
          {notifications.length > 0 && (
            <>
              <button
                type="button"
                onClick={onMarkAllRead}
                aria-label="Ҳама хондашуда"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:text-violet-600 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <CheckCheck size={18} />
              </button>
              <button
                type="button"
                onClick={onClearAll}
                aria-label="Тоза кардан"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <Trash2 size={17} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Separate Category Tabs */}
      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {tabs.map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            onClick={() => setTab(tItem.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all ${
              tab === tItem.id
                ? 'yt-gradient-btn text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-[#C5C8DA]'
            }`}
          >
            <span>{tItem.label}</span>
            {tItem.count > 0 && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                  tab === tItem.id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-white/70'
                }`}
              >
                {tItem.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 max-w-2xl w-full mx-auto space-y-2">
        {filtered.length === 0 ? (
          <div className="py-20 text-center text-sm text-slate-500 dark:text-[#9398B0]">
            Дар ин бахш ҳоло огоҳинома нест
          </div>
        ) : (
          filtered.map((n) => {
            const isMilestone = n.type === 'milestone';
            const isModAlert = n.type === 'moderation_alert';
            return (
              <div
                key={n.id}
                className={`flex items-start gap-3 p-3.5 rounded-2xl border text-sm transition-colors ${
                  isModAlert
                    ? 'border-red-400 dark:border-red-500/60 bg-red-50 dark:bg-red-950/40 shadow-sm'
                    : isMilestone
                    ? 'border-amber-300 dark:border-amber-500/40 bg-gradient-to-r from-amber-50 via-purple-50 to-pink-50 dark:from-amber-500/10 dark:via-violet-500/10 dark:to-pink-500/10'
                    : n.isRead
                    ? 'border-slate-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03]'
                    : 'border-violet-200 dark:border-violet-500/30 bg-violet-50/70 dark:bg-violet-500/10'
                }`}
              >
                <div className="relative shrink-0">
                  {isModAlert ? (
                    <div className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md">
                      <ShieldAlert size={20} />
                    </div>
                  ) : isMilestone ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-400 to-violet-600 text-white flex items-center justify-center shadow-sm">
                      <Trophy size={19} />
                    </div>
                  ) : (
                    <>
                      <Avatar src={n.actor?.avatarUrl} name={n.actor?.fullName ?? 'YouTime'} size={40} />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ${badgeBgForType(n.type)} border-2 border-white dark:border-[#07070D] flex items-center justify-center`}
                      >
                        {iconForType(n.type)}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  {isModAlert && (
                    <span className="inline-block mb-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      Огоҳиномаи сурхи бехатарӣ
                    </span>
                  )}
                  <p
                    className={`leading-snug text-[13.5px] ${
                      isModAlert
                        ? 'font-bold text-red-700 dark:text-red-200'
                        : isMilestone
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-800 dark:text-[#ECEEF8]'
                    }`}
                  >
                    {n.text}
                  </p>
                  <p className={`mt-1 text-[11px] ${isModAlert ? 'text-red-500/80 dark:text-red-300/70' : 'text-slate-400'}`}>
                    {formatRelativeTime(n.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
