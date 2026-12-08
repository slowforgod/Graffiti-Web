import { apiFetch } from '../api/client';
import type { Doodle } from '../canvas/doodles';

// API.md §3a (D-49).
export interface LikeResult {
  id: string;
  likes: number;
  liked: boolean;
}

export function setLike(doodleId: string, like: boolean): Promise<LikeResult> {
  return apiFetch<LikeResult>(`/api/doodles/${encodeURIComponent(doodleId)}/like`, {
    method: like ? 'PUT' : 'DELETE',
  });
}

export async function fetchMyLikes(pageId: string): Promise<string[]> {
  const body = await apiFetch<{ doodleIds: string[] }>(`/api/me/likes?pageId=${encodeURIComponent(pageId)}`);
  return body.doodleIds;
}

// The most liked doodles of the page, most liked first (API.md §3a, D-50).
export async function fetchTopLiked(pageId: string): Promise<Doodle[]> {
  const body = await apiFetch<{ doodles: Doodle[] }>(`/api/pages/${encodeURIComponent(pageId)}/doodles/top`);
  return body.doodles;
}
