// Wish API calls (docs/christmas/API.md §2, §3) through the shared client: CSRF header, error shape.
import { apiFetch } from '../api/client';
import type { TreeConfig } from './treeLayout';

export type Phase = 'BEFORE' | 'OPEN' | 'CLOSED';

export interface Season {
  phase: Phase;
  opensAt: string;
  closesAt: string;
  now: string;
  rootRedirect: boolean;
  maxLength: number;
  maxPerGuest: number;
  pollIntervalSec: number;
  tree: TreeConfig;
}

export interface Board {
  heightCm: number;
  count: number;
  wishes: { id: string; text: string }[];
}

export type WishStatus = 'ACTIVE' | 'HIDDEN';

export interface MyWish {
  id: string;
  text: string;
  status: WishStatus;
}

export interface MyWishes {
  limit: number;
  used: number;
  wishes: MyWish[];
}

export interface KeywordReport {
  asOf: string;
  total: number;
  keywords: { keyword: string; count: number }[];
}

export function fetchSeason(signal?: AbortSignal): Promise<Season> {
  return apiFetch<Season>('/api/wishes/season', { method: 'GET', signal });
}

// "no-cache" makes the browser ask again with If-None-Match every time; a 304 comes back as the cached 200 (W-09).
export function fetchBoard(): Promise<Board> {
  return apiFetch<Board>('/api/wishes', { method: 'GET', cache: 'no-cache' });
}

export function fetchMine(): Promise<MyWishes> {
  return apiFetch<MyWishes>('/api/wishes/mine', { method: 'GET' });
}

export function createWish(text: string): Promise<MyWish> {
  return apiFetch<MyWish>('/api/wishes', { method: 'POST', body: JSON.stringify({ text }) });
}

export function updateWish(id: string, text: string): Promise<MyWish> {
  return apiFetch<MyWish>(`/api/wishes/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ text }) });
}

export function deleteWish(id: string): Promise<void> {
  return apiFetch<void>(`/api/wishes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function fetchKeywords(): Promise<{ report: KeywordReport | null }> {
  return apiFetch<{ report: KeywordReport | null }>('/api/wishes/keywords', { method: 'GET' });
}
