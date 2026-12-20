import React, { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, Mail, Phone, LogIn, ArrowLeft, KeyRound } from 'lucide-react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { YouTimeLogo } from './YouTimeLogo';
import {
  createPhoneRecaptcha,
  mapFirebaseAuthError,
  resetPasswordEmail,
  sendPhoneOtp,
  setActiveSessionToken,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  upsertSavedAccount,
} from '../lib/firebase';
import { isValidPhoneE164, normalizePhoneE164 } from '../utils/features';

type AuthMode = 'google' | 'password' | 'email' | 'phone';

export function AuthGateModal({
  open,
  onClose,
  onSuccess,
  title = 'Ба YouTime ворид шавед',
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
}) {
  const [mode, setMode] = useState<AuthMode>('google');
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [localUsername, setLocalUsername] = useState('');
  const [phone, setPhone] = useState('+992 ');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!open) {
      setError('');
      setNotice('');
      setConfirmation(null);
      setOtpCode('');
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup errors
        }
        recaptchaRef.current = null;
      }
    }
  }, [open]);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Email ва рамзро ворид кунед.');
      return;
    }
    setLoading(true);
    try {
      if (isRegister) {
        await signUpWithEmail(email, password, fullName);
      } else {
        await signInWithEmail(email, password);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Аввал Email-и худро ворид кунед.');
      return;
    }
    setLoading(true);
    try {
      await resetPasswordEmail(email);
      setNotice('Пайванди барқароркунии рамз ба Email фиристода шуд.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const normalized = normalizePhoneE164(phone);
    if (!isValidPhoneE164(normalized)) {
      setError('Рақами дурусти телефонро ворид кунед (масалан +992901234567).');
      return;
    }
    setLoading(true);
    try {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
      const verifier = createPhoneRecaptcha('yt-phone-recaptcha');
      recaptchaRef.current = verifier;
      const result = await sendPhoneOtp(normalized, verifier);
      setConfirmation(result);
      setNotice(`Коди тасдиқ ба рақами ${normalized} фиристода шуд.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation || otpCode.trim().length < 4) {
      setError('Коди 6-рақамаи SMS-ро ворид кунед.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await confirmation.confirm(otpCode.trim());
      onSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F101A] border border-slate-200 dark:border-white/10 p-6 shadow-2xl animate-yt-fade max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <YouTimeLogo size={40} />
            <div>
              <h2 id="auth-modal-title" className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                {title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9398B0]">
                Ҳисоби воқеӣ бо Google, Email ё телефон
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Пӯшидан"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X size={20} />
          </button>
        </div>

        {/* Provider Tabs */}
        <div className="mt-5 grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 dark:bg-white/[0.06] p-1">
          {(
            [
              { id: 'google', label: 'Google', icon: <LogIn size={13} /> },
              { id: 'password', label: 'Парол', icon: <KeyRound size={13} /> },
              { id: 'email', label: 'Email', icon: <Mail size={13} /> },
              { id: 'phone', label: 'Тел', icon: <Phone size={13} /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setError('');
                setNotice('');
              }}
              className={`min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                mode === tab.id
                  ? 'bg-white dark:bg-[#191B2B] text-violet-700 dark:text-violet-300 shadow-sm'
                  : 'text-slate-600 dark:text-[#9398B0] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {mode === 'google' && (
          <div className="mt-5 space-y-4">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-[#C5C8DA]">
              Барои нашри видео, клипс ва Story, чат бо овоз ва GIF, пахши мустақим ва YouTime AI бо ҳисоби воқеии Google ворид шавед.
            </p>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full min-h-[48px] rounded-2xl yt-gradient-btn text-white font-semibold text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-60 shadow-lg shadow-violet-500/20"
            >
              <LogIn size={18} />
              <span>{loading ? 'Лутфан интизор шавед...' : 'Воридшавӣ бо Google'}</span>
            </button>
          </div>
        )}

        {mode === 'password' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setNotice('');
              if (!localUsername.trim() || !password) {
                setError('Номи аккаунт ва паролро ворид кунед.');
                return;
              }
              if (isRegister && password.length < 8) {
                setError('Парол бояд ҳадди ақал аз 8 аломат иборат бошад.');
                return;
              }
              setLoading(true);
              try {
                const endpoint = isRegister ? '/api/auth/register-local' : '/api/auth/login-password';
                const payload = isRegister
                  ? { username: localUsername.trim(), fullName: fullName.trim() || localUsername.trim(), password }
                  : { username: localUsername.trim(), password };
                const res = await fetch(endpoint, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Воридшавӣ номуваффақ шуд.');
                setActiveSessionToken(data.token);
                upsertSavedAccount({
                  username: data.user.username,
                  fullName: data.user.fullName,
                  avatarUrl: data.user.avatarUrl,
                  provider: 'password',
                  sessionToken: data.token,
                });
                onSuccess();
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Воридшавӣ номуваффақ шуд.');
              } finally {
                setLoading(false);
              }
            }}
            className="mt-5 space-y-3"
          >
            {isRegister && (
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ном ва насаб"
                required
                className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
              />
            )}
            <input
              type="text"
              value={localUsername}
              onChange={(e) => setLocalUsername(e.target.value)}
              placeholder="Номи аккаунт (@username)"
              autoComplete="username"
              required
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? 'Парол (ҳадди ақал 8 аломат)' : 'Парол'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              required
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-2xl yt-gradient-btn text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-violet-500/20"
            >
              <KeyRound size={17} />
              <span>{loading ? 'Лутфан интизор шавед...' : isRegister ? 'Сохтани аккаунти нав' : 'Ворид шудан'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister((v) => !v);
                setError('');
              }}
              className="text-xs text-violet-600 dark:text-violet-400 font-semibold hover:underline"
            >
              {isRegister ? 'Аккаунт доред? Ворид шавед' : 'Сохтани аккаунти нав бо парол'}
            </button>
          </form>
        )}

        {mode === 'email' && (
          <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3">
            {isRegister && (
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ном ва насаб"
                autoComplete="name"
                className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              required
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Рамз (ҳадди ақал 6 аломат)"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              required
              minLength={6}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-2xl yt-gradient-btn text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-violet-500/20"
            >
              <Mail size={17} />
              <span>
                {loading
                  ? 'Лутфан интизор шавед...'
                  : isRegister
                    ? 'Сохтани аккаунт'
                    : 'Воридшавӣ бо Email'}
              </span>
            </button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsRegister((v) => !v);
                  setError('');
                  setNotice('');
                }}
                className="text-violet-600 dark:text-violet-400 font-semibold hover:underline"
              >
                {isRegister ? 'Аккаунт доред? Ворид шавед' : 'Сабти номи нав'}
              </button>
              {!isRegister && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="text-slate-500 dark:text-[#9398B0] hover:text-violet-600"
                >
                  Рамзро фаромӯш кардам?
                </button>
              )}
            </div>
          </form>
        )}

        {mode === 'phone' && (
          <div className="mt-5">
            {!confirmation ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-[#C5C8DA]">
                  Рақами телефон бо коди кишвар
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+992 90 123 4567"
                  autoComplete="tel"
                  required
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-violet-500 tabular-nums"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-2xl yt-gradient-btn text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-violet-500/20"
                >
                  <Phone size={17} />
                  <span>{loading ? 'Фиристодани SMS...' : 'Гирифтани коди SMS'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmation(null);
                    setOtpCode('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400"
                >
                  <ArrowLeft size={14} /> Иваз кардани рақам
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Коди 6-рақама"
                  required
                  className="w-full min-h-[48px] text-center tracking-[0.4em] font-mono text-lg rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3.5 text-slate-900 dark:text-white outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-2xl yt-gradient-btn text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <KeyRound size={17} />
                  <span>{loading ? 'Тасдиқ...' : 'Тасдиқ ва воридшавӣ'}</span>
                </button>
              </form>
            )}
            <div id="yt-phone-recaptcha" />
          </div>
        )}

        <div className="mt-5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#9398B0]">
          <ShieldCheck size={14} className="text-violet-500 shrink-0" />
          <span>Ҳамаи ҳисобҳо воқеӣ ва дар PostgreSQL бехатар нигоҳ дошта мешаванд.</span>
        </div>
      </div>
    </div>
  );
}
