import { describe, expect, it } from 'vitest';
import type { DrawingDraft } from './draft';
import { draftBounds, eraseAt, liveStrokes, moveDraft, newDrawing, startStroke } from './draft';
import { DrawHistory } from './history';

const LIMITS = { width: 7680, height: 4320, maxBbox: 512 };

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
    h.erased([d.strokes[0]!], eraseAt(d, { x: 100, y: 100 }, 2), false);
    h.erased([d.strokes[1]!], eraseAt(d, { x: 200, y: 100 }, 2), true);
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
    h.erased([d.strokes[0]!], eraseAt(d, { x: 100, y: 100 }, 2), false);
    moveDraft(d, 50, 0, LIMITS);
    h.moved(d, 50, 0);
    const again: DrawingDraft = { id: 'e', kind: 'DRAWING', strokes: liveStrokes(d) };
    h.reindex(again);

    expect(h.undo(again, LIMITS)).toEqual({ erased: [], added: [1] });
    expect(liveStrokes(again).map((s) => s.p[0])).toEqual([250, 150]);
    expect(h.undo(again, LIMITS)).toEqual({ erased: [0], added: [] });
    expect(liveStrokes(again).map((s) => s.p[0])).toEqual([150]);
  });

  it('refuses to bring strokes back past the size limit and keeps the step', () => {
    const { d, h } = drawn(100);
    h.erased([d.strokes[0]!], eraseAt(d, { x: 100, y: 100 }, 2), false);
    startStroke(d, { x: 700, y: 100 }, 0, 4, LIMITS);

    expect(h.undo(d, LIMITS)).toBe('too-big');
    expect(h.canUndo).toBe(true);
    expect(draftBounds(d)!.w).toBeLessThanOrEqual(LIMITS.maxBbox);
  });
});
