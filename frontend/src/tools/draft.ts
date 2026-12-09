import type { Point, Rect } from '../canvas/viewport';
import type { DoodleColor } from '../shared/color';

// The author's own draft (D-10, D-11). It lives only in this screen: nothing is stored (INV-06).
// A drawing keeps erased strokes as null so stroke indices stay the ones already sent. The eraser cuts strokes
// into pieces that are appended as new strokes (D-56).
export interface DraftStroke {
  c: DoodleColor;
  w: number;
  p: number[];
}

export interface DrawingDraft {
  id: string;
  kind: 'DRAWING';
  strokes: (DraftStroke | null)[];
}

// How a text's lines sit in its box (D-60). Left is the default and is not sent.
export type TextAlign = 'left' | 'center' | 'right';

export interface TextDraft {
  id: string;
  kind: 'TEXT';
  a: TextAlign;
  // The x the text grows from: the box's left edge, centre or right edge, by `a` (D-60).
  ax: number;
  // What the author typed, shown in the editor; `text` is it wrapped at the box limit, as it is sent (D-59).
  raw: string;
  text: string;
  c: DoodleColor;
  size: number;
  // Font id (13).
  f: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Draft = DrawingDraft | TextDraft;

interface Limits {
  width: number;
  height: number;
  maxBbox: number;
}

// Points closer than this to the previous one are dropped (D-11).
const MIN_STEP = 1;

export function newDrawing(id: string): DrawingDraft {
  return { id, kind: 'DRAWING', strokes: [] };
}

export function inCanvas(p: Point, limits: Limits): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < limits.width && p.y < limits.height;
}

// The area a stroke covers: its points widened by half the width, as the server counts it (D-14).
export function strokeBounds(s: DraftStroke): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < s.p.length; i += 2) {
    minX = Math.min(minX, s.p[i]!);
    minY = Math.min(minY, s.p[i + 1]!);
    maxX = Math.max(maxX, s.p[i]!);
    maxY = Math.max(maxY, s.p[i + 1]!);
  }
  const half = s.w / 2;
  const x = Math.floor(minX - half);
  const y = Math.floor(minY - half);
  return { x, y, w: Math.ceil(maxX + half) - x, h: Math.ceil(maxY + half) - y };
}

export function union(a: Rect | null, b: Rect): Rect {
  if (!a) {
    return b;
  }
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function draftBounds(draft: Draft): Rect | null {
  if (draft.kind === 'TEXT') {
    return { x: draft.x, y: draft.y, w: draft.w, h: draft.h };
  }
  return draft.strokes.reduce<Rect | null>((acc, s) => (s ? union(acc, strokeBounds(s)) : acc), null);
}

function fits(rect: Rect, limits: Limits): boolean {
  return rect.w <= limits.maxBbox && rect.h <= limits.maxBbox;
}

// Starts a stroke at `p`. Returns its index, or null when the dot alone would leave the bbox limit.
export function startStroke(draft: DrawingDraft, p: Point, c: DoodleColor, w: number, limits: Limits): number | null {
  const stroke = { c, w, p: [p.x, p.y] };
  if (!inCanvas(p, limits) || !fits(union(draftBounds(draft), strokeBounds(stroke)), limits)) {
    return null;
  }
  draft.strokes.push(stroke);
  return draft.strokes.length - 1;
}

export type Extend = 'added' | 'too-close' | 'too-big' | 'outside';

// Adds `p` to the last stroke unless it is under 1px from the previous point or would make the draft
// larger than the bbox limit (D-11).
export function extendStroke(draft: DrawingDraft, index: number, p: Point, limits: Limits): Extend {
  const stroke = draft.strokes[index];
  if (!stroke) {
    return 'outside';
  }
  if (!inCanvas(p, limits)) {
    return 'outside';
  }
  const lx = stroke.p[stroke.p.length - 2]!;
  const ly = stroke.p[stroke.p.length - 1]!;
  if (Math.hypot(p.x - lx, p.y - ly) < MIN_STEP) {
    return 'too-close';
  }
  const half = stroke.w / 2;
  const dot = { x: Math.floor(p.x - half), y: Math.floor(p.y - half), w: Math.ceil(stroke.w), h: Math.ceil(stroke.w) };
  if (!fits(union(draftBounds(draft), dot), limits)) {
    return 'too-big';
  }
  stroke.p.push(p.x, p.y);
  return 'added';
}

// What one rub of the eraser did: the strokes it took off (`erased`) and the pieces of them that stay,
// appended as new strokes (`added`). Indices are where they sit in the draft.
export interface Rub {
  erased: number[];
  added: number[];
}

// Cuts out of a stroke the part whose centre line lies within `reach` of `c`. Returns the pieces left, or null
// when the stroke does not come that close. With `reach` = eraser radius + half the stroke width, the round
// ends of the pieces stop at the eraser's edge where it crosses the line.
export function cutStroke(s: DraftStroke, c: Point, reach: number): number[][] | null {
  const r2 = reach * reach;
  const inside = (x: number, y: number) => (x - c.x) ** 2 + (y - c.y) ** 2 <= r2;
  const p = s.p;
  if (p.length === 2) {
    return inside(p[0]!, p[1]!) ? [] : null;
  }
  const pieces: number[][] = [];
  let touched = inside(p[0]!, p[1]!);
  let piece: number[] = touched ? [] : [p[0]!, p[1]!];
  for (let j = 0; j + 3 < p.length; j += 2) {
    const ax = p[j]!;
    const ay = p[j + 1]!;
    const bx = p[j + 2]!;
    const by = p[j + 3]!;
    const dx = bx - ax;
    const dy = by - ay;
    const fx = ax - c.x;
    const fy = ay - c.y;
    const a = dx * dx + dy * dy;
    const b = 2 * (fx * dx + fy * dy);
    const disc = b * b - 4 * a * (fx * fx + fy * fy - r2);
    if (a === 0) {
      // A repeated point: it goes with the point before it.
      if (piece.length > 0) {
        piece.push(bx, by);
      }
      continue;
    }
    const t0 = disc <= 0 ? Infinity : (-b - Math.sqrt(disc)) / (2 * a);
    const t1 = disc <= 0 ? -Infinity : (-b + Math.sqrt(disc)) / (2 * a);
    if (t0 >= 1 || t1 <= 0) {
      // The segment stays outside the eraser (it may start on its edge).
      if (piece.length === 0) {
        piece.push(ax, ay);
      }
      piece.push(bx, by);
      continue;
    }
    touched = true;
    if (t0 > 0) {
      piece.push(ax + t0 * dx, ay + t0 * dy);
      pieces.push(piece);
    }
    piece = t1 < 1 ? [ax + t1 * dx, ay + t1 * dy, bx, by] : [];
  }
  pieces.push(piece);
  if (!touched) {
    return null;
  }
  return pieces.map(wholePixels).filter((q) => q.length >= 4);
}

// Points are whole pixels (API.md §5); a point that rounds onto the one before it is dropped.
function wholePixels(points: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = Math.round(points[i]!);
    const y = Math.round(points[i + 1]!);
    if (out.length === 0 || out[out.length - 2] !== x || out[out.length - 1] !== y) {
      out.push(x, y);
    }
  }
  return out;
}

// Rubs out the part of every draft stroke under the eraser of `radius` at `p`, not whole strokes (D-56). A
// stroke it touches is erased and what is left of it comes back as new strokes in its colour and width.
export function eraseAt(draft: DrawingDraft, p: Point, radius: number): Rub {
  const rub: Rub = { erased: [], added: [] };
  const count = draft.strokes.length;
  for (let i = 0; i < count; i++) {
    const s = draft.strokes[i];
    const pieces = s ? cutStroke(s, p, radius + s.w / 2) : null;
    if (!s || !pieces) {
      continue;
    }
    draft.strokes[i] = null;
    rub.erased.push(i);
    for (const q of pieces) {
      rub.added.push(draft.strokes.push({ c: s.c, w: s.w, p: q }) - 1);
    }
  }
  return rub;
}

// Rubs along the eraser's path from `from` to `to`, at steps of at most half the radius so a quick drag leaves
// no gaps.
export function eraseAlong(draft: DrawingDraft, from: Point | null, to: Point, radius: number): Rub {
  const rub: Rub = { erased: [], added: [] };
  const length = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  const steps = from ? Math.max(1, Math.ceil(length / Math.max(1, radius / 2))) : 1;
  for (let k = 1; k <= steps; k++) {
    const at = from ? { x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps } : to;
    const one = eraseAt(draft, at, radius);
    for (const i of one.erased) {
      // A piece cut and rubbed away in the same drag was never more than a moment on the draft.
      const fresh = rub.added.indexOf(i);
      if (fresh >= 0) {
        rub.added.splice(fresh, 1);
      } else {
        rub.erased.push(i);
      }
    }
    rub.added.push(...one.added);
  }
  return rub;
}

// Moves the whole draft by (dx, dy), rounded to whole pixels and cut short so it stays on the canvas.
// Returns how far it moved, or null when it could not move at all.
export function moveDraft(draft: Draft, dx: number, dy: number, limits: Limits): Point | null {
  const bounds = draftBounds(draft);
  if (!bounds || !Number.isFinite(dx) || !Number.isFinite(dy)) {
    return null;
  }
  const mx = Math.round(Math.min(Math.max(dx, -bounds.x), limits.width - bounds.x - bounds.w));
  const my = Math.round(Math.min(Math.max(dy, -bounds.y), limits.height - bounds.y - bounds.h));
  if (mx === 0 && my === 0) {
    return null;
  }
  if (draft.kind === 'TEXT') {
    draft.x += mx;
    draft.ax += mx;
    draft.y += my;
    return { x: mx, y: my };
  }
  for (const s of draft.strokes) {
    for (let i = 0; s && i + 1 < s.p.length; i += 2) {
      s.p[i]! += mx;
      s.p[i + 1]! += my;
    }
  }
  return { x: mx, y: my };
}

export function liveStrokes(draft: DrawingDraft): DraftStroke[] {
  return draft.strokes.filter((s): s is DraftStroke => s !== null);
}

export function isEmpty(draft: Draft): boolean {
  return draft.kind === 'TEXT' ? textLength(draft.text) === 0 : liveStrokes(draft).length === 0;
}

// Letters in a text, without line breaks: a text with none is empty.
export function textLength(text: string): number {
  return [...text.replaceAll('\n', '')].length;
}
