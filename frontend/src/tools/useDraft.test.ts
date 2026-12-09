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

  it('keeps a drawing and a text box within 512, wrapping the text instead of refusing it (D-48, D-59)', () => {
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
    // Without a canvas a letter is 96 x 125% = 120 wide: four fit in 512, the fifth starts a new line.
    act(() => {
      result.current.editText('가나다라마');
    });
    expect(result.current.draft).toMatchObject({ kind: 'TEXT', raw: '가나다라마', text: '가나다라\n마', w: 480, h: 192 });
    expect(result.current.notice).toBeNull();
  });

  it('takes any number of letters while the wrapped box fits, and refuses the line that would not (D-59)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('text'));
    act(() => result.current.setFontSize(64));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    // 64 x 125% = 80 a letter: 6 a line, 8 lines of 64 are 512 high.
    const full = '가'.repeat(48);
    let ok = false;
    act(() => {
      ok = result.current.editText(full);
    });
    expect(ok).toBe(true);
    expect(result.current.draft).toMatchObject({ raw: full, h: 512 });
    expect((result.current.draft as { text: string }).text.split('\n')).toHaveLength(8);
    act(() => {
      ok = result.current.editText(full + '가');
    });
    expect(ok).toBe(false);
    expect(result.current.notice).toBe('text-too-big');
    expect(result.current.draft).toMatchObject({ raw: full });
  });

  it('wraps at the canvas edge when it is nearer than 512 (D-59)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('text'));
    act(() => result.current.setFontSize(10));
    act(() => result.current.pointerDown({ x: TEST_CONFIG.width - 30, y: 100 }));
    // 12.5 a letter rounds up per line: 2 letters are 25 wide, 3 would be 38 past the edge.
    act(() => {
      result.current.editText('abcd');
    });
    expect(result.current.draft).toMatchObject({ text: 'ab\ncd', w: 25 });
  });

  it('grows a centred text both ways from where it was clicked and a right-aligned one leftwards (D-60)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('text'));
    act(() => result.current.setFontSize(10));
    act(() => result.current.setAlign('center'));
    act(() => result.current.pointerDown({ x: 1000, y: 100 }));
    // Without a canvas a letter is 12.5 wide: 4 letters are 50, centred on 1000.
    act(() => {
      result.current.editText('abcd');
    });
    expect(result.current.draft).toMatchObject({ a: 'center', ax: 1000, x: 975, w: 50 });
    act(() => {
      result.current.editText('abcdefgh');
    });
    expect(result.current.draft).toMatchObject({ x: 950, w: 100 });

    // Right keeps the box where it is and grows leftwards from its right edge.
    act(() => result.current.setAlign('right'));
    expect(result.current.draft).toMatchObject({ a: 'right', ax: 1050, x: 950 });
    act(() => {
      result.current.editText('abcdefghijkl');
    });
    expect(result.current.draft).toMatchObject({ x: 900, w: 150 });
    expect(result.current.align).toBe('right');
  });

  it('wraps a centred text at the nearer canvas edge on either side (D-60)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('text'));
    act(() => result.current.setFontSize(10));
    act(() => result.current.setAlign('center'));
    act(() => result.current.pointerDown({ x: 20, y: 100 }));
    // 20 from the left edge leaves 40 across: 3 letters (38) fit, the fourth wraps.
    act(() => {
      result.current.editText('abcd');
    });
    expect(result.current.draft).toMatchObject({ text: 'abc\nd', x: 1, w: 38 });
  });

  it('keeps a typed text size whole and in range (D-59)', () => {
    const link = new FakeLink();
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setFontSize(37.4));
    expect(result.current.fontSize).toBe(37);
    act(() => result.current.setFontSize(9999));
    expect(result.current.fontSize).toBe(TEST_CONFIG.fontSizeMax);
    act(() => result.current.setFontSize(1));
    expect(result.current.fontSize).toBe(TEST_CONFIG.fontSizeMin);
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

  it('draws with the picked pen width and erases with its own width, as far as half of it (D-56)', () => {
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
    // The eraser starts at the widest: 8px of reach (16 / 2) plus 2px of stroke.
    expect(result.current.width).toBe(TEST_CONFIG.strokeWidthMax);
    act(() => result.current.setWidth(6));
    expect(result.current.width).toBe(6);
    // 3px of reach plus 2px of stroke: 6px away is out of reach, 5px is in.
    act(() => result.current.pointerDown({ x: 106, y: 100 }));
    act(() => result.current.pointerUp());
    expect(drawing?.kind === 'DRAWING' && drawing.strokes[0]).not.toBeNull();
    act(() => result.current.pointerDown({ x: 105, y: 100 }));
    act(() => result.current.pointerUp());
    expect(drawing?.kind === 'DRAWING' && drawing.strokes[0]).toBeNull();
    // The pen kept its own width.
    act(() => result.current.setTool('pen'));
    expect(result.current.width).toBe(4);
  });

  it('relays a cut stroke as an erase and its pieces as new strokes (D-56)', () => {
    vi.useFakeTimers();
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const sent = vi.spyOn(link, 'send');
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('pen'));
    act(() => result.current.setWidth(2));
    act(() => result.current.pointerDown({ x: 100, y: 100 }));
    act(() => result.current.pointerMove({ x: 200, y: 100 }));
    act(() => result.current.pointerUp());
    act(() => vi.advanceTimersByTime(1_000));
    act(() => result.current.setTool('eraser'));
    act(() => result.current.setWidth(8));
    act(() => result.current.pointerDown({ x: 150, y: 100 }));
    act(() => result.current.pointerUp());
    act(() => vi.advanceTimersByTime(5_000));
    vi.useRealTimers();

    const msgs = sent.mock.calls.map((c) => c[1] as { op: string; strokeIndex: number; points?: number[] });
    expect(msgs.filter((m) => m.op === 'erase').map((m) => m.strokeIndex)).toEqual([0]);
    expect(msgs.filter((m) => m.op === 'points' && m.strokeIndex > 0).map((m) => [m.strokeIndex, m.points])).toEqual([
      [1, [100, 100, 145, 100]],
      [2, [155, 100, 200, 100]],
    ]);
  });

  it.each(['pen', 'eraser'] as const)(
    'undoes the step before a double tap with the %s and leaves no mark of the taps (D-56)',
    (tool) => {
      const link = new FakeLink();
      vi.spyOn(link, 'connected').mockReturnValue(true);
      const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
      act(() => result.current.setTool('pen'));
      act(() => result.current.setWidth(2));
      act(() => result.current.pointerDown({ x: 100, y: 100 }));
      act(() => result.current.pointerMove({ x: 200, y: 100 }));
      act(() => result.current.pointerUp());
      act(() => result.current.pointerDown({ x: 100, y: 200 }));
      act(() => result.current.pointerUp());
      const d = result.current.draft;
      const live = () => (d?.kind === 'DRAWING' ? d.strokes.filter((s) => s !== null).map((s) => s.p) : []);

      act(() => result.current.setTool(tool));
      // Two taps on the line: the pen leaves dots, the eraser cuts it, until the double tap is seen.
      for (let i = 0; i < 2; i++) {
        act(() => result.current.pointerDown({ x: 150, y: 100 }));
        act(() => result.current.pointerUp());
      }
      act(() => result.current.doubleTap());

      expect(live()).toEqual([[100, 100, 200, 100]]);
      expect(result.current.canRedo).toBe(true);
      act(() => result.current.redo());
      expect(live()).toEqual([
        [100, 100, 200, 100],
        [100, 200],
      ]);
    },
  );

  it('drops a draft that a double tap started, as if never drawn (D-56)', () => {
    const link = new FakeLink();
    vi.spyOn(link, 'connected').mockReturnValue(true);
    const { result } = renderHook(() => useDraft({ pageId: '3', config: TEST_CONFIG, link }));
    act(() => result.current.setTool('pen'));
    for (let i = 0; i < 2; i++) {
      act(() => result.current.pointerDown({ x: 150, y: 100 }));
      act(() => result.current.pointerUp());
    }
    act(() => result.current.doubleTap());
    expect(result.current.draft).toBeNull();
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
