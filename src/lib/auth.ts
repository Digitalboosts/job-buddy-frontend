// Session on top of the JobPilot backend (see src/lib/api.ts) — POST /register/ and POST /login/.

import { registerUser, loginUser, getToken, setToken, clearToken } from './api';
import { refreshSubscription } from './subscription';

const SESSION_KEY = 'jobbuddy_session';

export interface Session {
  id: number;
  name: string;
  email: string;
}

function readSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSession(): Session | null {
  return readSession();
}

export function isAuthenticated(): boolean {
  return Boolean(getToken()) && readSession() !== null;
}

export function postAuthDestination(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  // Preserve a selected pricing plan without accepting external redirects.
  return next && /^\/billing(?:\?|$)/.test(next) ? next : '/dashboard';
}

export async function login(email: string, password: string): Promise<Session> {
  const res = await loginUser({ email, password });
  setToken(res.token);
  const session: Session = { id: res.user.id, name: res.user.full_name, email: res.user.email };
  writeSession(session);
  await refreshSubscription();
  return session;
}

export async function register(
  name: string,
  email: string,
  password: string,
  confirmPassword: string
): Promise<Session> {
  const res = await registerUser({
    full_name: name,
    email,
    password,
    confirm_password: confirmPassword,
  });
  setToken(res.token);
  const session: Session = { id: res.user.id, name: res.user.full_name, email: res.user.email };
  writeSession(session);
  await refreshSubscription();
  return session;
}

export function logout() {
  clearToken();
  window.localStorage.removeItem(SESSION_KEY);
}
