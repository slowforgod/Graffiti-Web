import type { Doodle } from '../canvas/doodles';
import type { Size, Viewport } from '../canvas/viewport';

// Below this zoom only the picked doodle shows its ❤️ button: the doodles are too small to tell apart.
export const LIKE_MIN_SCALE = 0.5;
// Room a ❤️ button takes on screen, to leave out those that are off it.
const BUTTON_W = 64;
const BUTTON_H = 24;
// Gap between the doodle's box and its button.
const GAP = 2;

interface Props {
  doodles: Doodle[];
  viewport: Viewport;
  screen: Size;
  liked: ReadonlySet<string>;
  // The doodle clicked with the move tool: it shows its button even with no likes (D-50).
  pickedId?: string | null;
  // Liking for someone who may like; logging in for someone signed out. Neither: the button only shows the count.
  onToggle?: (id: string) => void;
  // A visitor pressed ❤️: they become a guest first (D-68).
  onStart?: () => void;
  // While a pen stroke or another tool is in use the pointer passes through to the canvas.
  passThrough?: boolean;
}

// The likes of each doodle just under the bottom left corner of its box, at the same size at every zoom:
// the count, then ❤️ (D-49, D-50). A doodle nobody liked, or any doodle when zoomed far out, shows one
// only while it is picked (D-52).
export default function LikeLayer(props: Props) {
  const { doodles, viewport, screen, liked, pickedId = null, onToggle, onStart, passThrough } = props;
  const farOut = viewport.scale < LIKE_MIN_SCALE;
  const press = onToggle ?? (onStart ? () => onStart() : undefined);
  const buttons = doodles.flatMap((d) => {
    const likes = d.likes ?? 0;
    if (d.id !== pickedId && (likes === 0 || farOut)) {
      return [];
    }
    const left = d.bbox.x * viewport.scale + viewport.x;
    const top = (d.bbox.y + d.bbox.h) * viewport.scale + viewport.y + GAP;
    if (left > screen.width || top > screen.height || left + BUTTON_W < 0 || top + BUTTON_H < 0) {
      return [];
    }
    const mine = liked.has(d.id);
    return [
      <button
        key={d.id}
        type="button"
        className={mine ? 'like-button liked' : 'like-button'}
        style={{ left, top }}
        aria-label={mine ? '좋아요 취소' : '좋아요'}
        aria-pressed={mine}
        title={onToggle ? undefined : '로그인하면 좋아요를 누를 수 있어요'}
        disabled={!press}
        onClick={() => press?.(d.id)}
      >
        {likes > 0 && <span className="like-count">{likes}</span>}
        <span aria-hidden="true">❤️</span>
      </button>,
    ];
  });
  return <div className={passThrough ? 'like-layer pass-through' : 'like-layer'}>{buttons}</div>;
}
