import { apiFetch } from '../api/client';
import type { DoodleColor } from '../shared/color';
import type { Rect } from './viewport';

// API.md §2 / DB.md §3. Coordinates are world pixels, colours are palette indices or free colours (D-58). `likes` is how many people
// liked the doodle (D-49); a just-published doodle comes without it and has none.
export interface Stroke {
  c: DoodleColor;
  w: number;
  p: number[];
}

export type Doodle =
  | { id: string; kind: 'DRAWING'; bbox: Rect; likes?: number; payload: { v: number; strokes: Stroke[] } }
  | {
      id: string;
      kind: 'TEXT';
      bbox: Rect;
      likes?: number;
      payload: {
        v: number;
        text: string;
        c: DoodleColor;
        size: number;
        x: number;
        y: number;
        f?: string;
        // Line alignment in the box (D-60); absent is left.
        a?: 'center' | 'right';
      };
    };

export async function fetchChunkDoodles(pageId: string, chunks: number[]): Promise<Doodle[]> {
  const query = encodeURIComponent(chunks.join(','));
  const body = await apiFetch<{ doodles: Doodle[] }>(`/api/pages/${encodeURIComponent(pageId)}/doodles?chunks=${query}`);
  return body.doodles;
}
