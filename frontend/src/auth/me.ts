import { apiFetch } from '../api/client';

export type Me =
  // turnstileSiteKey: the Cloudflare Turnstile widget a new guest passes (D-68); null when the server checks none.
  | { authenticated: false; turnstileSiteKey?: string | null }
  | {
      authenticated: true;
      id: string;
      nickname: string;
      cursorColor: string;
      role: 'USER' | 'ADMIN';
      consentRequired: boolean;
      banned: boolean;
      cooldownEndsAt: string | null;
      // A guest has no Google account; its records live in this browser's session (D-68).
      guest?: boolean;
    };

// Google login is for admins only (D-68); it is offered on the admin screen.
export const LOGIN_URL = '/oauth2/authorization/google';

export function fetchMe(): Promise<Me> {
  return apiFetch<Me>('/api/me');
}

// Becomes a guest (D-68): the server checks the Turnstile token and starts a session for a new guest.
export function becomeGuest(turnstileToken: string | null): Promise<Me> {
  return apiFetch<Me>('/api/guest', { method: 'POST', body: JSON.stringify({ turnstileToken }) });
}

export function consent(): Promise<Me> {
  return apiFetch<Me>('/api/me/consent', { method: 'POST' });
}

export function logout(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', { method: 'POST' });
}

// Withdrawal (D-63), for a guest "이 기기 기록 모두 지우기" (D-68): deletes the account and everything of it,
// and ends the session.
export function withdraw(): Promise<void> {
  return apiFetch<void>('/api/me', { method: 'DELETE' });
}
