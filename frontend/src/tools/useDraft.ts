import type { DoodleColor } from '../shared/color';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Point } from '../canvas/viewport';
import type { RealtimeLink } from '../realtime/link';
import type { ClientConfig } from '../shared/pageConfig';
import type { Draft, DraftStroke, DrawingDraft, TextAlign, TextDraft } from './draft';
import {
  draftBounds,
  eraseAlong,
  extendStroke,
  inCanvas,
  liveStrokes,
  moveDraft,
  newDrawing,
  startStroke,
} from './draft';
import { DraftSender } from './draftSender';
import type { Mark } from './history';
import { DrawHistory } from './history';
import { fontInfo, loadFont } from '../fonts/fonts';
import { measureText, wrapText } from './textMeasure';

export type Tool = 'move' | 'pen' | 'text' | 'eraser';

// Why the draft changed without the author asking, shown as a short message.
export type DraftNotice = 'too-big' | 'text-too-big' | 'idle' | 'disconnected' | 'edit-too-big';

type Config = Pick<
  ClientConfig,
  | 'width'
  | 'height'
  | 'maxBbox'
  | 'maxDrawingBbox'
  | 'strokeWidthMin'
  | 'strokeWidthMax'
  | 'defaultStrokeWidth'
  | 'defaultFontSize'
  | 'fontSizeMin'
  | 'fontSizeMax'
  | 'defaultFont'
  | 'textWidthPercent'
  | 'draftIdleTimeoutSec'
  | 'draftIntervalMs'
>;

interface Options {
  pageId: string;
  config: Config;
  link: RealtimeLink;
  newId?: () => string;
}

// The author's tools and the one draft they edit (D-07, D-10, D-11). The draft is mutated in place and
// `version` changes on every edit so the screen redraws.
export function useDraft({ pageId, config, link, newId = () => crypto.randomUUID() }: Options) {
  const [tool, setTool] = useState<Tool>('move');
  const [color, setColorState] = useState<DoodleColor>(0);
  // The pen and the eraser each keep their own width (D-56). The eraser starts at the widest.
  const [penWidth, setPenWidth] = useState(config.defaultStrokeWidth);
  const [eraserWidth, setEraserWidth] = useState(config.strokeWidthMax);
  const [fontSize, setFontSizeState] = useState(config.defaultFontSize);
  const [font, setFontState] = useState(config.defaultFont);
  const [align, setAlignState] = useState<TextAlign>('left');
  const [notice, setNotice] = useState<DraftNotice | null>(null);
  // Stable, so a notice's fade-out clock is not restarted by every redraw.
  const clearNotice = useCallback(() => setNotice(null), []);
  // Read from the link itself, so a connect before this hook listened is not missed.
  const online = useSyncExternalStore(
    useCallback(
      (changed: () => void) => {
        const stopConnect = link.onConnect(changed);
        const stopDisconnect = link.onDisconnect(changed);
        return () => {
          stopConnect();
          stopDisconnect();
        };
      },
      [link],
    ),
    () => link.connected(),
  );
  const [version, setVersion] = useState(0);
  // The state is for rendering; handlers read the ref so they see the draft of the same event.
  const [shown, setShown] = useState<Draft | null>(null);
  const draft = useRef<Draft | null>(null);
  // The id of the author's published drawing the open draft edits (D-57), or null for a new doodle.
  const [editing, setEditing] = useState<string | null>(null);
  const sender = useRef<DraftSender | null>(null);
  const stroke = useRef<number | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The draft was dragged by its move handle since the drag began.
  const moved = useRef(false);
  // Undo and redo of the drawing draft (D-51), and whether the eraser already took a stroke in this drag.
  const history = useRef(new DrawHistory());
  const erasing = useRef(false);
  // Where the eraser was last in this drag, to rub along the path between two pointer events.
  const lastRub = useRef<Point | null>(null);
  // The history and the draft as they were before each of the last two presses, for a double tap (D-56).
  const presses = useRef<{ mark: Mark; draft: Draft | null }[]>([]);
  // What the undo and redo buttons may do, read from `history` after each change.
  const [steps, setSteps] = useState({ undo: false, redo: false });
  const syncSteps = useCallback(
    () => setSteps({ undo: history.current.canUndo, redo: history.current.canRedo }),
    [],
  );

  const redraw = useCallback(() => setVersion((v) => v + 1), []);

  const drop = useCallback(
    (how: 'cancel' | 'close') => {
      if (how === 'cancel') {
        sender.current?.cancel();
      } else {
        sender.current?.close();
      }
      sender.current = null;
      draft.current = null;
      setEditing(null);
      history.current.clear();
      syncSteps();
      setShown(null);
      stroke.current = null;
      if (idle.current !== null) {
        clearTimeout(idle.current);
        idle.current = null;
      }
      redraw();
    },
    [redraw, syncSteps],
  );

  // Any edit restarts the idle clock; when it runs out the draft is cancelled (D-11).
  const touched = useCallback(() => {
    if (idle.current !== null) {
      clearTimeout(idle.current);
    }
    idle.current = setTimeout(() => {
      drop('cancel');
      setNotice('idle');
    }, config.draftIdleTimeoutSec * 1000);
    redraw();
  }, [config.draftIdleTimeoutSec, drop, redraw]);

  const begin = useCallback(
    <D extends Draft>(d: D): D => {
      draft.current = d;
      setShown(d);
      sender.current = new DraftSender({
        pageId,
        draftId: d.id,
        intervalMs: config.draftIntervalMs,
        send: (body) => link.send('/app/draft', body),
        stroke: (i) => (draft.current?.kind === 'DRAWING' ? (draft.current.strokes[i] ?? null) : null),
      });
      setNotice(null);
      return d;
    },
    [config.draftIntervalMs, link, pageId],
  );

  useEffect(() => {
    const stopDisconnect = link.onDisconnect(() => {
      // The server cancels the draft for the dropped connection; this screen forgets it too (D-11).
      if (draft.current) {
        drop('close');
        setNotice('disconnected');
      }
    });
    return stopDisconnect;
  }, [link, drop]);

  // Leaving the page (a reload after the page turned) drops the draft.
  useEffect(() => () => drop('cancel'), [drop]);

  // A drawing has its own, smaller size limit than a text box (D-48).
  const drawLimits = { width: config.width, height: config.height, maxBbox: config.maxDrawingBbox };

  // The typed text wrapped where a line would pass the box limit or the canvas edge (D-59), and its box; null
  // when it is still too big (too many lines, or one letter wider than the limit).
  // The box grows from `ax` by the alignment (D-60): rightwards, both ways, or leftwards.
  const textBox = (raw: string, size: number, f: string, a: TextAlign, ax: number, y: number) => {
    const family = fontInfo(f).family;
    const text = wrapText(raw, size, family, config.textWidthPercent, wrapWidth(config, a, ax));
    const { w, h } = measureText(text, size, family, config.textWidthPercent);
    const x = a === 'left' ? ax : a === 'center' ? Math.round(ax - w / 2) : Math.round(ax - w);
    const fits = w <= config.maxBbox && h <= config.maxBbox && x >= 0 && x + w <= config.width && y + h <= config.height;
    return fits ? { text, w, h, x } : null;
  };

  const pointerDown = (p: Point) => {
    const current = draft.current;
    presses.current = [...presses.current.slice(-1), { mark: history.current.mark(), draft: current }];
    if (tool === 'pen' && current?.kind !== 'TEXT') {
      const d = (current as DrawingDraft | null) ?? begin(newDrawing(newId()));
      const index = startStroke(d, p, color, penWidth, drawLimits);
      if (index === null) {
        setNotice('too-big');
        if (d.strokes.length === 0) {
          drop('close');
        }
        return;
      }
      stroke.current = index;
      history.current.drew(d, index);
      syncSteps();
      sender.current?.points(index);
      touched();
    } else if (tool === 'eraser' && current?.kind === 'DRAWING') {
      erase(current, p);
    } else if (tool === 'text' && !current && inCanvas(p, config)) {
      const box = textBox('', fontSize, font, align, p.x, p.y);
      if (!box) {
        setNotice('text-too-big');
        return;
      }
      const d: TextDraft = begin({
        id: newId(),
        kind: 'TEXT',
        raw: '',
        c: color,
        size: fontSize,
        f: font,
        a: align,
        ax: p.x,
        y: p.y,
        ...box,
      });
      void refit(d);
      sender.current?.text({ x: d.x, y: d.y, w: d.w, h: d.h });
      touched();
    }
  };

  const pointerMove = (p: Point) => {
    const current = draft.current;
    if (tool === 'pen' && current?.kind === 'DRAWING' && stroke.current !== null) {
      const result = extendStroke(current, stroke.current, p, drawLimits);
      if (result === 'added') {
        sender.current?.points(stroke.current);
        touched();
      } else if (result === 'too-big') {
        setNotice('too-big');
      }
    } else if (tool === 'eraser' && current?.kind === 'DRAWING') {
      erase(current, p);
    }
  };

  const pointerUp = () => {
    stroke.current = null;
    erasing.current = false;
    lastRub.current = null;
  };

  // The eraser rubs out only what it passes over, as wide as its own width (D-56). What is left of a stroke it
  // cuts goes to the viewers as new strokes.
  const erase = (d: DrawingDraft, p: Point) => {
    const before = [...d.strokes];
    const rub = eraseAlong(d, lastRub.current, p, eraserWidth / 2);
    lastRub.current = p;
    if (rub.erased.length > 0 || rub.added.length > 0) {
      history.current.erased(
        rub.erased.map((i) => before[i]!),
        rub.added.map((i) => d.strokes[i]!),
        erasing.current,
      );
      erasing.current = true;
      syncSteps();
      rub.erased.forEach((i) => sender.current?.erase(i));
      rub.added.forEach((i) => sender.current?.points(i));
      touched();
    }
  };

  const relay = (change: { erased: number[]; added: number[] }) => {
    change.erased.forEach((i) => sender.current?.erase(i));
    change.added.forEach((i) => sender.current?.points(i));
  };

  // Takes back the last stroke or eraser drag of the drawing draft, or does it again (D-51). What comes back
  // goes to the viewers as new strokes.
  const step = (how: 'undo' | 'redo') => {
    const d = draft.current;
    if (d?.kind !== 'DRAWING' || stroke.current !== null) {
      return;
    }
    const change = history.current[how](d, drawLimits);
    if (change === 'too-big') {
      setNotice('too-big');
      return;
    }
    syncSteps();
    if (change) {
      relay(change);
      touched();
    }
  };

  // Two quick taps with a finger undo one step (D-56). The taps themselves leave nothing behind: whatever the
  // two presses drew or rubbed out is put back as it was first, then the step before them is undone.
  const doubleTap = () => {
    const [first, second] = presses.current;
    const d = draft.current;
    presses.current = [];
    if (!first || !second || (tool !== 'pen' && tool !== 'eraser') || d?.kind !== 'DRAWING') {
      return;
    }
    stroke.current = null;
    if (first.draft === null) {
      // The draft began with the first tap: nothing was there to undo.
      drop('cancel');
      return;
    }
    if (first.draft !== d) {
      return;
    }
    relay(history.current.rollback(d, first.mark));
    syncSteps();
    touched();
    step('undo');
  };

  // Opens the author's published drawing `id` as a drawing draft to change and post again (D-57). The viewers get
  // its strokes as any draft. False when a draft is already open, or when the drawing is larger than a drawing may
  // be now (one posted before D-48): the server would refuse the edit.
  const beginEdit = (id: string, strokes: DraftStroke[]): boolean => {
    if (draft.current) {
      return false;
    }
    const d: DrawingDraft = { id: newId(), kind: 'DRAWING', strokes: strokes.map(({ c, w, p }) => ({ c, w, p: [...p] })) };
    const bounds = draftBounds(d);
    if (!bounds || bounds.w > config.maxDrawingBbox || bounds.h > config.maxDrawingBbox) {
      setNotice('edit-too-big');
      return false;
    }
    begin(d);
    setEditing(id);
    history.current.clear();
    presses.current = [];
    syncSteps();
    d.strokes.forEach((_, i) => sender.current?.points(i));
    setTool('pen');
    touched();
    return true;
  };

  // Drags the draft by a world delta with its move handle and returns how far it went. The viewers see the
  // new place when the drag ends.
  const moveBy = (dx: number, dy: number): Point | null => {
    const d = draft.current;
    const delta = d ? moveDraft(d, dx, dy, config) : null;
    if (delta && d?.kind === 'DRAWING') {
      history.current.moved(d, delta.x, delta.y);
    }
    if (delta) {
      moved.current = true;
      touched();
    }
    return delta;
  };

  // Sets the width of the pen, or of the eraser while it is picked, as a whole number in the allowed range.
  const setWidth = (w: number) => {
    const width = Math.min(config.strokeWidthMax, Math.max(config.strokeWidthMin, Math.round(w)));
    (tool === 'eraser' ? setEraserWidth : setPenWidth)(width);
  };

  // A text only needs its new box. A moved drawing goes out again as a new draft: the viewers drop the old
  // one and get every stroke at its new place (API.md §6 has no move message).
  const moveEnd = () => {
    const d = draft.current;
    if (!d || !moved.current) {
      return;
    }
    moved.current = false;
    if (d.kind === 'TEXT') {
      sender.current?.text({ x: d.x, y: d.y, w: d.w, h: d.h });
      return;
    }
    sender.current?.cancel();
    const again = begin<DrawingDraft>({ id: newId(), kind: 'DRAWING', strokes: liveStrokes(d) });
    again.strokes.forEach((_, i) => sender.current?.points(i));
    touched();
  };

  // Measures the text draft again once its font has the letters loaded: until then the canvas measured it in
  // the fallback font (13). A box that no longer fits is left as it was.
  const refit = async (d: TextDraft): Promise<void> => {
    if (!(await loadFont(d.f, d.text)) || draft.current !== d) {
      return;
    }
    const box = textBox(d.raw, d.size, d.f, d.a, d.ax, d.y);
    if (box && (box.text !== d.text || box.w !== d.w || box.h !== d.h || box.x !== d.x)) {
      Object.assign(d, box);
      sender.current?.text({ x: d.x, y: d.y, w: d.w, h: d.h });
      redraw();
    }
  };

  // Applies a new text (or size, colour or font) to the text draft when its wrapped box stays within the
  // limits (D-11, D-59). Any number of letters is fine.
  const editText = (next: { raw?: string; size?: number; c?: DoodleColor; f?: string; a?: TextAlign }): boolean => {
    const d = draft.current;
    if (d?.kind !== 'TEXT') {
      return false;
    }
    const raw = next.raw ?? d.raw;
    const size = next.size ?? d.size;
    const f = next.f ?? d.f;
    const a = next.a ?? d.a;
    // A new alignment keeps the box where it is: it grows from its left edge, centre or right edge from now on.
    const ax = a === d.a ? d.ax : a === 'left' ? d.x : a === 'center' ? d.x + d.w / 2 : d.x + d.w;
    const box = textBox(raw, size, f, a, ax, d.y);
    if (!box) {
      setNotice('text-too-big');
      return false;
    }
    Object.assign(d, { raw, size, f, a, ax, c: next.c ?? d.c }, box);
    sender.current?.text({ x: d.x, y: d.y, w: d.w, h: d.h });
    touched();
    void refit(d);
    return true;
  };

  const setColor = (c: DoodleColor) => {
    setColorState(c);
    editText({ c });
  };

  // Any whole size the server takes, typed in the toolbar (D-59).
  const setFontSize = (typed: number) => {
    const size = Math.round(Math.min(config.fontSizeMax, Math.max(config.fontSizeMin, typed)));
    if (draft.current?.kind !== 'TEXT' || editText({ size })) {
      setFontSizeState(size);
    }
  };

  const setAlign = (a: TextAlign) => {
    if (draft.current?.kind !== 'TEXT' || editText({ a })) {
      setAlignState(a);
    }
  };

  const setFont = (f: string) => {
    if (draft.current?.kind !== 'TEXT' || editText({ f })) {
      setFontState(f);
    }
  };

  return {
    tool,
    setTool,
    color,
    setColor,
    width: tool === 'eraser' ? eraserWidth : penWidth,
    canUndo: shown?.kind === 'DRAWING' && steps.undo,
    canRedo: shown?.kind === 'DRAWING' && steps.redo,
    undo: () => step('undo'),
    redo: () => step('redo'),
    doubleTap,
    setWidth,
    fontSize,
    setFontSize,
    font,
    setFont,
    align,
    setAlign,
    // Before posting a text: its box measured in its own font, not the fallback. Null for a drawing.
    settle: (): Promise<void> | null => (draft.current?.kind === 'TEXT' ? refit(draft.current) : null),
    notice,
    clearNotice,
    online,
    draft: shown,
    editing,
    beginEdit,
    version,
    pointerDown,
    pointerMove,
    pointerUp,
    moveBy,
    moveEnd,
    editText: (raw: string) => editText({ raw }),
    cancel: () => drop('cancel'),
  };
}

// How wide a text line may grow before it wraps (D-59): the box limit, or less where the text growing from `ax`
// by its alignment (D-60) would reach a canvas edge first.
export function wrapWidth(config: Pick<ClientConfig, 'maxBbox' | 'width'>, a: TextAlign, ax: number): number {
  const room = a === 'left' ? config.width - ax : a === 'right' ? ax : 2 * Math.min(ax, config.width - ax);
  return Math.min(config.maxBbox, room);
}
