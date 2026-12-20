import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// Multi-account active session token (kept in memory + localStorage for saved YouTime password accounts)
const ACTIVE_SESSION_KEY = 'yt_active_session_token';
const SAVED_ACCOUNTS_KEY = 'yt_saved_accounts';

export interface SavedAccountEntry {
  username: string;
  fullName: string;
  avatarUrl: string;
  provider: 'firebase' | 'password';
  sessionToken?: string;
}

export function getActiveSessionToken(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setActiveSessionToken(token: string | null) {
  try {
    if (token) localStorage.setItem(ACTIVE_SESSION_KEY, token);
    else localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getSavedAccounts(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertSavedAccount(entry: SavedAccountEntry) {
  try {
    const list = getSavedAccounts().filter((a) => a.username.toLowerCase() !== entry.username.toLowerCase());
    list.unshift(entry);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // ignore
  }
}

export function removeSavedAccount(username: string) {
  try {
    const list = getSavedAccounts().filter((a) => a.username.toLowerCase() !== username.toLowerCase());
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const signInWithGoogle = async () => {
  setActiveSessionToken(null);
  return signInWithPopup(auth, googleAuthProvider);
};

export const logOut = async () => {
  const token = getActiveSessionToken();
  if (token) {
    fetch('/api/auth/logout-session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    setActiveSessionToken(null);
  }
  await signOut(auth).catch(() => {});
};

export async function signInWithEmail(email: string, password: string) {
  setActiveSessionToken(null);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  setActiveSessionToken(null);
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 60) });
  }
  return cred;
}

export async function resetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
}

export async function sendPhoneOtp(
  phoneE164: string,
  verifier: RecaptchaVerifier,
): Promise<ConfirmationResult> {
  setActiveSessionToken(null);
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Ин усули воридшавӣ ҳанӯз дар Firebase Console фаъол нашудааст. Лутфан бо Google ё бо номи аккаунт ва парол ворид шавед.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Email ё рамз нодуруст аст.';
    case 'auth/user-not-found':
      return 'Бо ин Email ягон аккаунт ёфт нашуд.';
    case 'auth/email-already-in-use':
      return 'Ин Email аллакай сабти ном шудааст. Ворид шавед.';
    case 'auth/weak-password':
      return 'Рамз бояд ҳадди ақал 6 аломат бошад.';
    case 'auth/invalid-email':
      return 'Формати Email нодуруст аст.';
    case 'auth/invalid-phone-number':
      return 'Рақами телефонро бо коди кишвар ворид кунед (масалан +992901234567).';
    case 'auth/invalid-verification-code':
      return 'Коди SMS нодуруст аст.';
    case 'auth/too-many-requests':
      return 'Кӯшишҳои зиёд. Лутфан баъд аз чанд дақиқа дубора санҷед.';
    case 'auth/popup-closed-by-user':
      return 'Равзанаи воридшавӣ пӯшида шуд.';
    case 'auth/billing-not-enabled':
      return 'Барои фиристодани SMS дар Firebase лозим аст, ки хизмати SMS фаъол бошад.';
    default:
      return err instanceof Error && err.message ? err.message : 'Воридшавӣ номуваффақ шуд.';
  }
}

export function isAnySessionActive(): boolean {
  return Boolean(getActiveSessionToken() || auth.currentUser);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const localToken = getActiveSessionToken();
  if (localToken) {
    headers.set('Authorization', `Bearer ${localToken}`);
  } else {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function requireAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const localToken = getActiveSessionToken();
  if (!localToken) {
    await auth.authStateReady();
    if (!auth.currentUser) {
      throw new Error('Барои иҷрои ин амал ба аккаунт ворид шавед.');
    }
  }
  return authFetch(input, init);
}
