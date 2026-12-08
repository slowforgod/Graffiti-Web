import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TEST_CONFIG } from '../canvas/testConfig';
import { FakeLink } from '../realtime/fakeLink';
import { useDraft } from './useDraft';

describe('useDraft', () => {
  it('opens the tools when the link connected before it started listening', () => {
    const link = new FakeLink();
    // Disconnected on the first render, connected by the time the effect runs: the connect event was missed.
    vi.spyOn(link, 'connected').mockReturnValueOnce(false).mockReturnValue(true);

    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));

    expect(result.current.online).toBe(true);
  });

  it('writes a text in the picked font and changes the open text when another is picked (13)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    expect(result.current.font).toBe('pretendard');

    act(() => result.current.setFont('gowun-dodum'));
    act(() => result.current.setTool('text'));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    expect(result.current.draft).toMatchObject({ kind: 'TEXT', f: 'gowun-dodum' });

    act(() => {
      result.current.editText('안녕');
      result.current.setFont('jalnan');
    });
    expect(result.current.draft).toMatchObject({ kind: 'TEXT', text: '안녕', f: 'jalnan' });
    expect(result.current.font).toBe('jalnan');
  });

  it('keeps a drawing within the drawing limit but lets a text box grow past it (D-48)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));

    act(() => result.current.setTool('pen'));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    // 98 .. 610 is 512 wide with the 4px pen; one more pixel is too big.
    act(() => result.current.pointerMove({ x: 608, y: 100 }));
    expect(result.current.notice).toBeNull();
    act(() => result.current.pointerMove({ x: 609, y: 100 }));
    expect(result.current.notice).toBe('too-big');
    act(() => result.current.cancel());

    act(() => result.current.setTool('text'));
    act(() => result.current.setFontSize(96));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    // 5 letters at 96px are 600 wide (125%): over the drawing limit, under the text one.
    act(() => {
      result.current.editText('가나다라마');
    });
    expect(result.current.draft).toMatchObject({ kind: 'TEXT', text: '가나다라마' });
  });

  it('keeps a whole width in range for the pen (D-07)', () => {
    const link = new FakeLink();
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    expect(result.current.width).toBe(TEST_CONFIG.defaultStrokeWidth);

    act(() => result.current.setTool('pen'));
    act(() => result.current.setWidth(6.6));
    expect(result.current.width).toBe(7);
    act(() => result.current.setWidth(40));
    expect(result.current.width).toBe(TEST_CONFIG.strokeWidthMax);
    act(() => result.current.setWidth(0));
    expect(result.current.width).toBe(TEST_CONFIG.strokeWidthMin);
  });

  it('draws with the picked pen width and erases as far as half the widest pen (D-51)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('pen'));
    act(() => result.current.setWidth(4));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    act(() => result.current.pointerUp());
    const drawing = result.current.draft;
    expect(drawing?.kind === 'DRAWING' && drawing.strokes[0]?.w).toBe(4);

    act(() => result.current.setTool('eraser'));
    // 8px of eraser reach (16 / 2) plus 2px of stroke: 11px away is out of reach, 10px is in.
    act(() => result.current.pointerDown({ x: 111, y: 100 }));
    expect(drawing?.kind === 'DRAWING' && drawing.strokes[0]).not.toBeNull();
    act(() => result.current.pointerMove({ x: 110, y: 100 }));
    expect(drawing?.kind === 'DRAWING' && drawing.strokes[0]).toBeNull();
  });

  it('undoes and redoes strokes and eraser drags and relays them (D-51)', () => {
    vi.useFakeTimers();
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const sent = vi.spyOn(link, 'send');
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('pen'));
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    act(() => result.current.pointerUp());
    act(() => result.current.pointerDown({ x: 200, y: 100 }));
    act(() => result.current.pointerUp());
    expect(result.current.canUndo).toBe(true);

    act(() => result.current.undo());
    const d = result.current.draft;
    expect(d?.kind === 'DRAWING' && d.strokes[1]).toBeNull();
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.redo());
    expect(d?.kind === 'DRAWING' && d.strokes[2]?.p.slice(0, 2)).toEqual([200, 100]);

    act(() => result.current.setTool('eraser'));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    act(() => result.current.pointerMove({ x: 200, y: 100 }));
    act(() => result.current.pointerUp());
    expect(d?.kind === 'DRAWING' && d.strokes.every((s) => s === null)).toBe(true);
    // The whole eraser drag comes back at once.
    act(() => result.current.undo());
    expect(d?.kind === 'DRAWING' && d.strokes.filter((s) => s !== null)).toHaveLength(2);
    act(() => vi.advanceTimersByTime(5_000));
    const ops = sent.mock.calls.map((c) => (c[1] as { op: string }).op);
    vi.useRealTimers();
    // Messages queued within one send interval are merged: a stroke erased before it went out is never sent.
    // What comes back from the eraser drag goes out as new strokes.
    expect(ops).toContain('erase');
    const restored = sent.mock.calls
      .map((c) => c[1] as { op: string; strokeIndex?: number })
      .filter((m) => m.op === 'points')
      .map((m) => m.strokeIndex);
    expect(restored).toEqual(expect.arrayContaining([3, 4]));
  });

  it('opens a published drawing as a draft to change, and forgets which one when it goes (D-57)', () => {
    vi.useFakeTimers();
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    const strokes = [
      { c: 1, w: 4, p: [10, 10, 20, 20] },
      { c: 2, w: 8, p: [30, 30] },
    ];

    let opened = false;
    act(() => {
      opened = result.current.beginEdit('42', strokes);
    });

    expect(opened).toBe(true);
    expect(result.current.editing).toBe('42');
    expect(result.current.tool).toBe('pen');
    expect(result.current.draft).toMatchObject({ kind: 'DRAWING', strokes });
    // The draft holds copies: changing it leaves the published drawing as it was.
    expect((result.current.draft as { strokes: unknown[] }).strokes[0]).not.toBe(strokes[0]);
    // The viewers get every stroke, as for any draft.
    act(() => vi.advanceTimersByTime(TEST_CONFIG.draftIntervalMs * 2));
    expect(link.sent.filter((m) => m.destination === '/app/draft').length).toBeGreaterThan(0);
    // Only one draft at a time.
    act(() => {
      opened = result.current.beginEdit('43', strokes);
    });
    expect(opened).toBe(false);
    expect(result.current.editing).toBe('42');

    act(() => result.current.cancel());
    expect(result.current.editing).toBeNull();
    expect(result.current.draft).toBeNull();
    vi.useRealTimers();
  });

  it('will not open a drawing larger than a drawing may be now (D-48, D-57)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));

    let opened = true;
    act(() => {
      opened = result.current.beginEdit('7', [{ c: 0, w: 4, p: [0, 10, 800, 10] }]);
    });

    expect(opened).toBe(false);
    expect(result.current.draft).toBeNull();
    expect(result.current.editing).toBeNull();
    expect(result.current.notice).toBe('edit-too-big');
  });
});
