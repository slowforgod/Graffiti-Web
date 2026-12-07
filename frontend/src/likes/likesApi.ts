import { apiFetch } from '../api/client';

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
