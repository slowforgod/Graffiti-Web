import { apiFetch } from '../../api/client';

// The wish admin API (docs/christmas/API.md §4). Admin only by path on the server (ApiGuards.admin()).

export interface AdminWish {
  id: string;
  text: string;
  status: 'ACTIVE' | 'HIDDEN';
  // The author changed it at least once (W-11).
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminWishPage {
  page: number;
  size: number;
  total: number;
  wishes: AdminWish[];
}

export interface WishAction {
  action: 'HIDE' | 'RESTORE';
  at: string;
  // The admin's email; null when that admin account is gone.
  actor: string | null;
}

export interface KeywordReport {
  asOf: string;
  total: number;
  keywords: { keyword: string; count: number }[];
}

const BASE = '/api/admin/wishes';

// The file of API.md §5.1, served as an attachment; a plain link downloads it with the session cookie.
export const EXPORT_URL = `${BASE}/export`;

// Last changed first, filtered by text when q is not empty.
export function fetchAdminWishes(q: string, page: number): Promise<AdminWishPage> {
  return apiFetch<AdminWishPage>(`${BASE}?q=${encodeURIComponent(q)}&page=${page}`);
}

export async function fetchWishActions(id: string): Promise<WishAction[]> {
  const res = await apiFetch<{ actions: WishAction[] }>(`${BASE}/${encodeURIComponent(id)}/actions`);
  return res.actions;
}

export function hideWish(id: string): Promise<unknown> {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/hide`, { method: 'POST' });
}

export function restoreWish(id: string): Promise<unknown> {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/restore`, { method: 'POST' });
}

// The chosen file goes as is (API.md §4): the server checks it, so the screen does not parse or fix it.
export async function previewKeywords(fileText: string): Promise<KeywordReport> {
  const res = await apiFetch<{ report: KeywordReport }>(`${BASE}/keywords/preview`, {
    method: 'POST',
    body: fileText,
  });
  return res.report;
}

export async function uploadKeywords(fileText: string): Promise<KeywordReport> {
  const res = await apiFetch<{ report: KeywordReport }>(`${BASE}/keywords`, { method: 'POST', body: fileText });
  return res.report;
}

const KST = 'Asia/Seoul';

// "12월 20일 기준": the Korean date of asOf (API.md §3).
export function asOfLabel(asOf: string): string {
  const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: KST, month: 'numeric', day: 'numeric' }).formatToParts(
    new Date(asOf),
  );
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${month}월 ${day}일 기준`;
}

// Korean time, whatever the admin's device is set to.
export function kstTime(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR', { timeZone: KST });
}
