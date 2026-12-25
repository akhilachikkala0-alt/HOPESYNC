import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { getAccessToken, refreshAccessTokenOnce } from './authClient.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
// Always show the Google account picker so multiple Google accounts can sign in cleanly
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

/**
 * Classifies Firebase Authentication errors from Google popup sign-in so
 * intentional cancellations never show a red error banner.
 */
export function parseGoogleAuthError(err: unknown): {
  ignored: boolean;
  message: string;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = err instanceof Error ? err.message : '';

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    rawMessage.includes('auth/popup-closed-by-user') ||
    rawMessage.includes('auth/cancelled-popup-request')
  ) {
    return { ignored: true, message: '' };
  }

  if (code === 'auth/popup-blocked' || rawMessage.includes('auth/popup-blocked')) {
    return {
      ignored: false,
      message:
        'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again, or sign in with your email and password.',
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      ignored: false,
      message:
        'An account already exists with this email using a different sign-in method. Please sign in with your email and password.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      ignored: false,
      message: 'Network error while connecting to Google. Please check your connection and try again.',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      ignored: false,
      message: 'This domain is not authorized for Google Sign-In in Firebase Authentication.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      ignored: false,
      message: 'Google Sign-In is currently disabled in Firebase Authentication settings.',
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      ignored: false,
      message: 'Too many sign-in attempts. Please wait a moment and try again.',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      ignored: false,
      message: 'This account has been disabled. Please contact support.',
    };
  }

  // Backend sync errors (non-Firebase errors) are already human-readable
  if (rawMessage && !rawMessage.startsWith('Firebase:')) {
    return { ignored: false, message: rawMessage };
  }

  return {
    ignored: false,
    message: 'Unable to complete Google sign-in right now. Please try again or use email and password.',
  };
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const buildHeaders = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return headers;
  };

  // Prefer in-memory email/password JWT when active
  const jwt = getAccessToken();
  if (jwt) {
    const res = await fetch(input, { ...init, credentials: 'include', headers: buildHeaders(jwt) });
    if (res.status !== 401) return res;
    const renewed = await refreshAccessTokenOnce();
    if (!renewed) return res;
    return fetch(input, { ...init, credentials: 'include', headers: buildHeaders(renewed) });
  }

  // Otherwise use verified Firebase Google ID token
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access your business workspace.');
  }
  const token = await user.getIdToken();
  return fetch(input, { ...init, credentials: 'include', headers: buildHeaders(token) });
}
