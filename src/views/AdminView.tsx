import React, { useEffect, useState } from 'react';
import { ArrowLeft, Shield, Ban, CheckCircle, AlertTriangle, BadgeCheck } from 'lucide-react';
import { requireAuthFetch } from '../lib/firebase';
import { formatCompact } from '../utils/analytics';

export function AdminView({
  onClose,
  onNotify,
}: {
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [overview, setOverview] = useState<{
    stats: {
      usersCount: number;
      postsCount: number;
      storiesCount: number;
      openReportsCount: number;
      storageBytes: number;
      aiConnected: boolean;
    };
    users: Array<{ id: number; username: string; fullName: string; email: string; isAdmin: boolean; isSuspended: boolean; isVerified?: boolean; createdAt: string }>;
    reports: Array<{ id: number; targetType: string; targetId: number; reason: string; status: string; createdAt: string }>;
    freeSlot?: { claimed: boolean; remaining: number; claimedByUsername: string | null; claimedAt: string | null };
    premiumRequests?: Array<{
      id: number;
      userId: number;
      username: string;
      fullName: string;
      email: string;
      plan: 'free_founder' | 'monthly' | 'yearly';
      priceUsd: number;
      status: string;
      isFreeFounder: boolean;
      contactNote: string;
      expiresAt: string | null;
      createdAt: string;
    }>;
  } | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    requireAuthFetch('/api/admin/overview')
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Дастрасӣ манъ аст.');
        setOverview(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Хатогӣ.'));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleSuspend = async (id: number, current: boolean) => {
    try {
      const res = await requireAuthFetch(`/api/admin/users/${id}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({ isSuspended: !current }),
      });
      if (res.ok) {
        onNotify(!current ? 'Аккаунт муваққатан маҳкам шуд.' : 'Аккаунт барқарор шуд.');
        load();
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const updateReport = async (id: number, status: 'reviewed' | 'dismissed' | 'actioned') => {
    try {
      const res = await requireAuthFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        onNotify('Ҳолати гузориш навсозӣ шуд.');
        load();
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  const approvePremium = async (userId: number, plan: 'monthly' | 'yearly') => {
    try {
      const res = await requireAuthFetch(`/api/admin/premium/${userId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      if (res.ok) {
        onNotify('Тарифи Premium тасдиқ ва галочка фаъол шуд.');
        load();
      }
    } catch {
      onNotify('Тасдиқ номуваффақ шуд.');
    }
  };

  const revokePremium = async (userId: number) => {
    try {
      const res = await requireAuthFetch(`/api/admin/premium/${userId}/revoke`, { method: 'POST' });
      if (res.ok) {
        onNotify('Галочкаи Premium бекор карда шуд.');
        load();
      }
    } catch {
      onNotify('Амал иҷро нашуд.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F6F6FB] dark:bg-[#07070D] overflow-y-auto">
      <header className="sticky top-0 z-20 yt-glass border-b border-slate-200 dark:border-white/[0.08] px-4 h-14 flex items-center gap-3">
        <button type="button" onClick={onClose} aria-label="Бозгашт" className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/5">
          <ArrowLeft size={19} />
        </button>
        <Shield size={19} className="text-sky-500" />
        <h1 className="text-sm font-semibold text-slate-900 dark:text-white">Панели Admin — YouTime</h1>
      </header>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
        {error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-500">
            {error}
          </div>
        ) : !overview ? (
          <div className="h-32 rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                ['Аккаунтҳо', formatCompact(overview.stats.usersCount)],
                ['Видео / Постҳо', formatCompact(overview.stats.postsCount)],
                ['Stories', formatCompact(overview.stats.storiesCount)],
                ['Гузоришҳои кушода', formatCompact(overview.stats.openReportsCount)],
                ['Storage', `${(overview.stats.storageBytes / (1024 * 1024)).toFixed(2)} МБ`],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded-2xl bg-white dark:bg-[#0E0F18] border border-slate-200 dark:border-white/[0.08] p-4">
                  <p className="text-xs text-slate-500 dark:text-[#9398B0]">{lbl}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{val}</p>
                </div>
              ))}
            </div>

            <section className="rounded-2xl bg-white dark:bg-[#0E0F18] border border-slate-200 dark:border-white/[0.08] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Идоракунии аккаунтҳо</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 dark:text-[#9398B0] border-b border-slate-200 dark:border-white/10">
                    <tr>
                      <th className="py-2 pr-3">Username</th>
                      <th className="py-2 pr-3">Ном</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Ҳолат</th>
                      <th className="py-2">Амал</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {overview.users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-3 font-medium">@{u.username}</td>
                        <td className="py-2.5 pr-3">{u.fullName}</td>
                        <td className="py-2.5 pr-3 text-slate-500">{u.email}</td>
                        <td className="py-2.5 pr-3">
                          {u.isSuspended ? 'Маҳкам' : u.isAdmin ? 'Админ' : 'Фаъол'}
                        </td>
                        <td className="py-2.5">
                          {!u.isAdmin && (
                            <button
                              type="button"
                              onClick={() => toggleSuspend(u.id, u.isSuspended)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                            >
                              {u.isSuspended ? <CheckCircle size={13} /> : <Ban size={13} />}
                              <span>{u.isSuspended ? 'Барқарор' : 'Маҳкам'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#0E0F18] border border-slate-200 dark:border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Гузоришҳо (Reports)</h2>
              </div>
              {overview.reports.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Гузориши нав нест</p>
              ) : (
                <div className="space-y-2">
                  {overview.reports.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs">
                      <div>
                        <span className="font-semibold">{r.reason}</span>
                        <span className="mx-2 text-slate-400">·</span>
                        <span>{r.targetType} #{r.targetId}</span>
                        <span className="mx-2 text-slate-400">·</span>
                        <span className="text-violet-500">{r.status}</span>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => updateReport(r.id, 'reviewed')} className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
                          Баррасӣ
                        </button>
                        <button type="button" onClick={() => updateReport(r.id, 'dismissed')} className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10">
                          Рад
                        </button>
                        <button type="button" onClick={() => updateReport(r.id, 'actioned')} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500">
                          Чора дида шуд
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Premium / Verified Checkmark Requests */}
            <section className="rounded-2xl bg-white dark:bg-[#0E0F18] border border-slate-200 dark:border-white/[0.08] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BadgeCheck size={17} className="text-sky-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Тарифи Premium / Галочка
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#9398B0]">
                  {overview.freeSlot?.claimed
                    ? `Галочкаи ройгон гирифта шуд: @${overview.freeSlot.claimedByUsername}`
                    : 'Галочкаи ройгон: 1 / 1 дастрас'}
                </span>
              </div>
              {!overview.premiumRequests || overview.premiumRequests.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Дархости Premium нест</p>
              ) : (
                <div className="space-y-2">
                  {overview.premiumRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          @{req.username} • {req.plan === 'free_founder' ? 'Ройгон ($0)' : req.plan === 'yearly' ? 'Солона ($45)' : 'Моҳона ($5)'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Ҳолат: {req.status === 'active' ? 'Фаъол' : req.status === 'pending_payment' ? 'Интизори пардохт' : req.status}
                          {req.contactNote ? ` • Алоқа: ${req.contactNote}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {req.status !== 'active' && req.plan !== 'free_founder' && (
                          <button
                            type="button"
                            onClick={() => approvePremium(req.userId, req.plan === 'yearly' ? 'yearly' : 'monthly')}
                            className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-600 dark:text-emerald-300"
                          >
                            Тасдиқ
                          </button>
                        )}
                        {req.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => revokePremium(req.userId)}
                            className="rounded-lg bg-rose-500/15 px-2.5 py-1 font-semibold text-rose-500"
                          >
                            Бекор
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
