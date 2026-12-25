import type { AppUser } from '../types/app.ts';

// Keep the short-lived JWT access token strictly in JS memory (never localStorage/sessionStorage).
let memoryAccessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function setAccessToken(token: string | null) {
  memoryAccessToken = token;
}

export async function restoreEmailSession(): Promise<{
  accessToken: string;
  user: AppUser;
} | null> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) {
      memoryAccessToken = null;
      return null;
    }
    const data = await parseJsonSafe<{
      authenticated?: boolean;
      accessToken?: string | null;
      user?: AppUser | null;
    }>(res);
    if (!data?.authenticated || !data.accessToken || !data.user) {
      memoryAccessToken = null;
      return null;
    }
    memoryAccessToken = data.accessToken;
    return { accessToken: data.accessToken, user: data.user };
  } catch {
    return null;
  }
}

export async function refreshEmailSession(): Promise<{
  accessToken: string;
  user: AppUser;
} | null> {
  try {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) {
      memoryAccessToken = null;
      return null;
    }
    const data = await parseJsonSafe<{ accessToken?: string; user?: AppUser }>(res);
    if (!data?.accessToken || !data.user) {
      memoryAccessToken = null;
      return null;
    }
    memoryAccessToken = data.accessToken;
    return { accessToken: data.accessToken, user: data.user };
  } catch {
    return null;
  }
}

export async function refreshAccessTokenOnce(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = refreshEmailSession()
      .then((res) => res?.accessToken ?? null)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function registerWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ accessToken: string; user: AppUser; message: string }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<{
    accessToken?: string;
    user?: AppUser;
    message?: string;
    error?: string;
  }>(res);
  if (!res.ok || !data?.accessToken || !data.user) {
    throw new Error(
      data?.error || 'Registration failed. Please check your details and try again.',
    );
  }
  memoryAccessToken = data.accessToken;
  return {
    accessToken: data.accessToken,
    user: data.user,
    message: data.message || 'Account created successfully.',
  };
}

export async function loginWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ accessToken: string; user: AppUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<{
    accessToken?: string;
    user?: AppUser;
    error?: string;
  }>(res);
  if (!res.ok || !data?.accessToken || !data.user) {
    throw new Error(data?.error || 'Invalid email or password.');
  }
  memoryAccessToken = data.accessToken;
  return { accessToken: data.accessToken, user: data.user };
}

export async function logoutEmailSession(): Promise<void> {
  memoryAccessToken = null;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
  } catch {
    // Ignore network errors during logout cleanup
  }
}

export async function requestPasswordReset(email: string): Promise<{
  message: string;
  devResetToken?: string;
}> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await parseJsonSafe<{
    message?: string;
    devResetToken?: string;
    error?: string;
  }>(res);
  if (!res.ok) {
    throw new Error(data?.error || 'Could not process password reset request.');
  }
  return {
    message:
      data?.message || 'If an account matches that email, reset instructions have been prepared.',
    devResetToken: data?.devResetToken,
  };
}

export async function resetPasswordWithToken(params: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<{ message: string }> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<{ message?: string; error?: string }>(res);
  if (!res.ok) {
    throw new Error(data?.error || 'Password reset failed.');
  }
  return { message: data?.message || 'Your password has been updated. You can now log in.' };
}
