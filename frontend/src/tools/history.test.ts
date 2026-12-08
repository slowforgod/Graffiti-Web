import { describe, expect, it } from 'vitest';
import type { DrawingDraft } from './draft';
import { draftBounds, eraseAt, extendStroke, liveStrokes, moveDraft, newDrawing, startStroke } from './draft';
import { DrawHistory } from './history';

const LIMITS = { width: 7680, height: 4320, maxBbox: 512 };

// Rubs at `p` like the eraser does and records it.
function rub(d: DrawingDraft, h: DrawHistory, p: { x: number; y: number }, radius: number, join: boolean) {
  const before = [...d.strokes];
  const r = eraseAt(d, p, radius);
  h.erased(
    r.erased.map((i) => before[i]!),
    r.added.map((i) => d.strokes[i]!),
    join,
  );
  return r;
}

function drawn(...xs: number[]): { d: DrawingDraft; h: DrawHistory } {
  const d = newDrawing('d');
  const h = new DrawHistory();
  for (const x of xs) {
    h.drew(d, startStroke(d, { x, y: 100 }, 0, 4, LIMITS)!);
  }
  return { d, h };
}

describe('DrawHistory (D-51)', () => {
  it('takes the last stroke back and brings it again as a new stroke', () => {
    const { d, h } = drawn(100, 200);

    expect(h.undo(d, LIMITS)).toEqual({ erased: [1], added: [] });
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([100]);
    expect(h.canRedo).toBe(true);

    expect(h.redo(d, LIMITS)).toEqual({ erased: [], added: [2] });
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([100, 200]);
    expect(h.canRedo).toBe(false);
  });

  it('undoes one eraser drag as one step', () => {
    const { d, h } = drawn(100, 200, 300);
    rub(d, h, { x: 100, y: 100 }, 2, false);
    rub(d, h, { x: 200, y: 100 }, 2, true);
    expect(liveStrokes(d)).toHaveLength(1);

    expect(h.undo(d, LIMITS)).toEqual({ erased: [], added: [3, 4] });
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([300, 100, 200]);

    expect(h.redo(d, LIMITS)).toEqual({ erased: [3, 4], added: [] });
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([300]);
  });

  it('forgets what was undone once something new is drawn', () => {
    const { d, h } = drawn(100, 200);
    h.undo(d, LIMITS);
    h.drew(d, startStroke(d, { x: 150, y: 100 }, 0, 4, LIMITS)!);
    expect(h.canRedo).toBe(false);
    expect(h.redo(d, LIMITS)).toBeNull();
  });

  it('brings back a stroke erased before the drawing was moved at its moved place', () => {
    const { d, h } = drawn(100, 200);
    rub(d, h, { x: 100, y: 100 }, 2, false);
    moveDraft(d, 50, 0, LIMITS);
    h.moved(d, 50, 0);
    const again: DrawingDraft = { id: 'e', kind: 'DRAWING', strokes: liveStrokes(d) };

    expect(h.undo(again, LIMITS)).toEqual({ erased: [], added: [1] });
    expect(liveStrokes(again).map((s) => s.p[0])).toEqual([250, 150]);
    expect(h.undo(again, LIMITS)).toEqual({ erased: [0], added: [] });
    expect(liveStrokes(again).map((s) => s.p[0])).toEqual([150]);
  });

  it('refuses to bring strokes back past the size limit and keeps the step', () => {
    const { d, h } = drawn(100);
    rub(d, h, { x: 100, y: 100 }, 2, false);
    startStroke(d, { x: 700, y: 100 }, 0, 4, LIMITS);

    expect(h.undo(d, LIMITS)).toBe('too-big');
    expect(h.canUndo).toBe(true);
    expect(draftBounds(d)!.w).toBeLessThanOrEqual(LIMITS.maxBbox);
  });

  it('undoes a cut as one step: the pieces go and the whole stroke comes back (D-56)', () => {
    const d = newDrawing('d');
    const h = new DrawHistory();
    h.drew(d, startStroke(d, { x: 0, y: 100 }, 0, 2, LIMITS)!);
    extendStroke(d, 0, { x: 100, y: 100 }, LIMITS);
    rub(d, h, { x: 30, y: 100 }, 4, false);
    rub(d, h, { x: 70, y: 100 }, 4, true);
    expect(liveStrokes(d).map((s) => s.p)).toEqual([
      [0, 100, 25, 100],
      [35, 100, 65, 100],
      [75, 100, 100, 100],
    ]);

    const back = h.undo(d, LIMITS);
    expect(back).not.toBe('too-big');
    expect(liveStrokes(d).map((s) => s.p)).toEqual([[0, 100, 100, 100]]);
    expect(h.redo(d, LIMITS)).not.toBe('too-big');
    expect(liveStrokes(d)).toHaveLength(3);
  });

  it('rolls back to a mark as if nothing happened since, keeping what could be redone (D-56)', () => {
    const { d, h } = drawn(100, 200);
    h.undo(d, LIMITS);
    const mark = h.mark();
    h.drew(d, startStroke(d, { x: 300, y: 100 }, 0, 4, LIMITS)!);
    rub(d, h, { x: 100, y: 100 }, 2, false);
    expect(h.canRedo).toBe(false);

    const change = h.rollback(d, mark);
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([100]);
    expect(change.added.map((i) => d.strokes[i]!.p[0])).toEqual([100]);
    expect(h.canRedo).toBe(true);
    expect(h.redo(d, LIMITS)).not.toBe('too-big');
    expect(liveStrokes(d).map((s) => s.p[0])).toEqual([100, 200]);
  });
});
