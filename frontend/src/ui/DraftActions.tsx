import type { Rect, Size, Viewport } from '../canvas/viewport';

interface Props {
  // The box the buttons sit above: the dashed size square for a drawing, the text box for a text.
  bounds: Rect;
  viewport: Viewport;
  screen: Size;
  // How big the buttons are drawn, from 1 (full size) down (ui/controlScale.ts).
  scale?: number;
  // Absent while posting is not possible; `publishNote` then says why, if there is a reason to show.
  onPublish?: () => void;
  publishNote?: string;
  // While a post is on its way neither button does anything.
  busy?: boolean;
  // While a stroke is being drawn the pointer passes through, so a stroke under the buttons goes on.
  passThrough?: boolean;
  onCancel: () => void;
}

// Full size of each square button, the gap between and around them, and the mark inside.
const SIZE = 32;
const GAP = 4;
const MARK = 20;
// Below the header and the page status, when the box's top is off screen.
const TOP_MIN = 48;

// ✓ (post) and ✗ (cancel) just above the top right corner of the box (D-10), outside it so they never cover
// the drawing. On a narrow box they start at its left edge so they keep clear of the move handle. They shrink
// with the box on screen (D-48).
export default function DraftActions(props: Props) {
  const { bounds, viewport, screen, scale = 1, onPublish, publishNote, busy, onCancel, passThrough } = props;
  const size = SIZE * scale;
  const gap = GAP * scale;
  const width = size * 2 + gap;
  const right = (bounds.x + bounds.w) * viewport.scale + viewport.x;
  const leftEdge = bounds.x * viewport.scale + viewport.x;
  const top = bounds.y * viewport.scale + viewport.y - size - gap;
  const left = Math.min(Math.max(0, leftEdge, right - width), screen.width - width);
  const button = { width: size, height: size, fontSize: MARK * scale };
  return (
    <div
      className={passThrough ? 'draft-actions pass-through' : 'draft-actions'}
      style={{ left, top: Math.min(Math.max(TOP_MIN, top), screen.height - size), gap }}
    >
      <button
        type="button"
        className="draft-action publish"
        aria-label="게시"
        title={publishNote ?? '게시'}
        style={button}
        disabled={!onPublish || busy}
        onClick={onPublish}
      >
        ✓
      </button>
      <button
        type="button"
        className="draft-action cancel"
        aria-label="취소"
        title="취소"
        style={button}
        disabled={busy}
        onClick={onCancel}
      >
        ✗
      </button>
      {publishNote && <span className="draft-note">{publishNote}</span>}
    </div>
  );
}
