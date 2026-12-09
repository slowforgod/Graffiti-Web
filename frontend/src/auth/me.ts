import { apiFetch } from '../api/client';

export type Me =
  | { authenticated: false }
  | {
      authenticated: true;
      id: string;
      nickname: string;
      cursorColor: string;
      role: 'USER' | 'ADMIN';
      consentRequired: boolean;
      banned: boolean;
      cooldownEndsAt: string | null;
    };

export const LOGIN_URL = '/oauth2/authorization/google';

export function fetchMe(): Promise<Me> {
  return apiFetch<Me>('/api/me');
}

export function consent(): Promise<Me> {
  return apiFetch<Me>('/api/me/consent', { method: 'POST' });
}

export function logout(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', { method: 'POST' });
}

// Withdrawal (D-63): deletes the account and everything of it, and ends the session.
export function withdraw(): Promise<void> {
  return apiFetch<void>('/api/me', { method: 'DELETE' });
}
