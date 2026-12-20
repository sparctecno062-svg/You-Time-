import React, { useEffect, useRef, useState } from 'react';
import { Calendar, MapPin, Lock, Camera, UserPlus, Check, ArrowRight, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../types';
import { Avatar } from './Avatar';
import { authFetch, requireAuthFetch } from '../lib/firebase';
import { YouTimeLogo } from './YouTimeLogo';

interface RecUser {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  followersCount: number;
}

const MONTHS_TG = [
  'Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн',
  'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр',
];

export function OnboardingWizard({
  user,
  onCompleted,
  onNotify,
}: {
  user: UserProfile;
  onCompleted: () => void;
  onNotify: (msg: string) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [birthYear, setBirthYear] = useState(user.birthYear ? String(user.birthYear) : '');
  const [birthMonth, setBirthMonth] = useState(user.birthMonth ? String(user.birthMonth) : '');
  const [birthDay, setBirthDay] = useState(user.birthDay ? String(user.birthDay) : '');
  const [gender, setGender] = useState(user.gender || '');
  const [country, setCountry] = useState(user.country || '');

  const [username, setUsername] = useState(user.username || '');
  const [fullName, setFullName] = useState(user.fullName || '');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');

  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [recommended, setRecommended] = useState<RecUser[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<number>>(new Set());

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    authFetch('/api/users/recommended')
      .then((r) => r.json())
      .then((d) => setRecommended(Array.isArray(d.users) ? d.users : []))
      .catch(() => setRecommended([]));
  }, []);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await requireAuthFetch('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: String(reader.result) }),
        });
        const d = await res.json();
        if (res.ok && d.url) setAvatarUrl(d.url);
        else throw new Error(d.error || 'Расм бор нашуд.');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Расм бор нашуд.');
      } finally {
        setUploadingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleFollow = async (targetId: number) => {
    try {
      const res = await requireAuthFetch(`/api/users/${targetId}/follow`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setFollowedIds((prev) => {
          const next = new Set(prev);
          if (data.followState === 'following' || data.followState === 'requested') next.add(targetId);
          else next.delete(targetId);
          return next;
        });
      }
    } catch {
      onNotify('Обуна иҷро нашуд.');
    }
  };

  const handleFinish = async () => {
    setError('');
    setSaving(true);
    try {
      const res = await requireAuthFetch('/api/me/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          birthYear: Number(birthYear),
          birthMonth: Number(birthMonth),
          birthDay: Number(birthDay),
          gender,
          country: country.trim(),
          username: username.trim(),
          fullName: fullName.trim() || username.trim(),
          avatarUrl,
          password: password || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Сабт номуваффақ шуд.');
      onNotify('Хуш омадед ба YouTime! Профили шумо омода шуд.');
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Сабт номуваффақ шуд.');
    } finally {
      setSaving(false);
    }
  };

  const nextFromStep1 = () => {
    setError('');
    const y = Number(birthYear);
    const m = Number(birthMonth);
    const d = Number(birthDay);
    if (!y || y < 1920 || y > new Date().getFullYear() - 5) {
      setError('Лутфан соли дурусти таваллудро ворид кунед.');
      return;
    }
    if (!m || m < 1 || m > 12 || !d || d < 1 || d > 31) {
      setError('Лутфан моҳ ва рӯзи таваллудро интихоб кунед.');
      return;
    }
    if (!country.trim()) {
      setError('Ҷойи зистро ворид кунед (масалан Тоҷикистон).');
      return;
    }
    setStep(2);
  };

  const nextFromStep2 = () => {
    setError('');
    if (!username.trim() || username.trim().length < 3) {
      setError('Номи аккаунт бояд ҳадди ақал 3 аломат бошад.');
      return;
    }
    if (!user.hasPassword) {
      if (password.length < 8) {
        setError('Парол бояд ҳадди ақал аз 8 аломат иборат бошад.');
        return;
      }
      if (password !== passwordConfirm) {
        setError('Паролҳо бо ҳам мувофиқ нестанд.');
        return;
      }
    } else if (password && password.length < 8) {
      setError('Пароли нав бояд ҳадди ақал аз 8 аломат иборат бошад.');
      return;
    }
    setStep(3);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-[#F6F6FB] dark:bg-[#07070D] overflow-y-auto flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <YouTimeLogo size={34} />
            <div>
              <h1 className="text-base font-extrabold text-slate-950 dark:text-white">Омодасозии аккаунт</h1>
              <p className="text-[11px] text-slate-500 dark:text-[#9398B0]">Қадами {step} аз 4</p>
            </div>
          </div>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all ${
                  n <= step ? 'w-6 bg-violet-600' : 'w-2 bg-slate-200 dark:bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Calendar size={17} className="text-violet-600" />
              <span>Санаи таваллуд ва ҷойи зист</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={birthDay}
                onChange={(e) => setBirthDay(e.target.value)}
                placeholder="Рӯз"
                min={1}
                max={31}
                className="rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
              />
              <select
                value={birthMonth}
                onChange={(e) => setBirthMonth(e.target.value)}
                className="rounded-xl bg-slate-100 dark:bg-[#171929] px-2.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
              >
                <option value="">Моҳ</option>
                {MONTHS_TG.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="Сол"
                min={1920}
                max={2022}
                className="rounded-xl bg-slate-100 dark:bg-[#171929] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-[#9398B0]">Ҷинс (ихтиёрӣ)</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['male', 'Мард'],
                  ['female', 'Зан'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setGender(val)}
                    className={`py-2.5 rounded-xl border text-xs font-semibold ${
                      gender === val
                        ? 'border-violet-600 bg-violet-600/15 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#A4AAC2]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Ҷойи зист (масалан Тоҷикистон, Душанбе)"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-100 dark:bg-[#171929] text-sm text-slate-900 dark:text-white outline-none"
              />
            </div>

            <button
              type="button"
              onClick={nextFromStep1}
              className="w-full min-h-[46px] rounded-2xl yt-gradient-btn text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <span>Идома</span>
              <ArrowRight size={16} />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Lock size={17} className="text-violet-600" />
              <span>Номи аккаунт ва пароли ҳатмӣ</span>
            </div>

            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Номи пурра"
              className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
            />
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Номи аккаунт (@username)"
              className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Парол (ҳатмӣ, ҳадди ақал 8 аломат)"
              minLength={8}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
            />
            {!user.hasPassword && (
              <input
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="Такрори парол"
                minLength={8}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#171929] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
              />
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-[#9398B0]">
              <ShieldCheck size={14} className="text-emerald-500 shrink-0 mt-0.5" />
              <span>Пароли шумо ба таври шифршуда (hash) бехатар дар базаи маълумот сабт мешавад.</span>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(1)} className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-sm font-semibold">
                Қафо
              </button>
              <button
                type="button"
                onClick={nextFromStep2}
                className="flex-1 min-h-[46px] rounded-2xl yt-gradient-btn text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <span>Идома</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-center">
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Camera size={17} className="text-violet-600" />
              <span>Тасвири профил</span>
            </div>

            <div className="mx-auto w-fit p-1 rounded-full bg-slate-100 dark:bg-white/10">
              <Avatar src={avatarUrl} name={fullName || username} size={96} />
            </div>

            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileRef.current?.click()}
              className="px-5 py-2.5 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-bold"
            >
              {uploadingAvatar ? 'Боргузорӣ...' : avatarUrl ? 'Иваз кардани расм' : 'Интихоби расм'}
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setStep(2)} className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-sm font-semibold">
                Қафо
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="flex-1 min-h-[46px] rounded-2xl yt-gradient-btn text-white text-sm font-bold"
              >
                {avatarUrl ? 'Идома' : 'Гузарондан'}
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <UserPlus size={17} className="text-violet-600" />
              <span>Ба 3 каси тавсияшаванда обуна шавед</span>
            </div>

            {recommended.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-[#9398B0]">
                Ҳоло аккаунтҳои дигар барои обуна нестанд — метавонед мустақиман оғоз кунед.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {recommended.slice(0, 6).map((acc) => {
                  const isF = followedIds.has(acc.id);
                  return (
                    <div key={acc.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 dark:bg-white/[0.04] p-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={acc.avatarUrl} name={acc.fullName} size={40} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{acc.fullName}</p>
                          <p className="text-[11px] text-slate-500 truncate">@{acc.username}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFollow(acc.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                          isF ? 'bg-emerald-500/15 text-emerald-600' : 'yt-gradient-btn text-white'
                        }`}
                      >
                        {isF ? 'Обуна ✓' : 'Обуна'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(3)} className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-sm font-semibold">
                Қафо
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="flex-1 min-h-[46px] rounded-2xl yt-gradient-btn text-white text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Check size={16} />
                <span>{saving ? 'Сабт...' : followedIds.size >= 3 ? 'Оғоз кардан' : 'Гузарондан ва оғоз'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
