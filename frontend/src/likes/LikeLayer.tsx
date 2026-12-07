import type { Doodle } from '../canvas/doodles';
import type { Size, Viewport } from '../canvas/viewport';

// Below this zoom the 👍 buttons are not shown: the doodles are too small to tell apart.
export const LIKE_MIN_SCALE = 0.5;
// Room a 👍 button takes on screen, to leave out those that are off it.
const BUTTON_W = 64;
const BUTTON_H = 24;
// Gap between the doodle's box and its button.
const GAP = 2;

interface Props {
  doodles: Doodle[];
  viewport: Viewport;
  screen: Size;
  liked: ReadonlySet<string>;
  // Absent when the viewer may not like (signed out, consent missing, banned): the counts still show.
  onToggle?: (id: string) => void;
  // While a pen stroke or another tool is in use the pointer passes through to the canvas.
  passThrough?: boolean;
}

// 👍 and its count just under the bottom left corner of each doodle on screen (D-49), at the same size at
// every zoom. Someone who may like sees it on every doodle; others only where someone liked it.
export default function LikeLayer({ doodles, viewport, screen, liked, onToggle, passThrough }: Props) {
  if (viewport.scale < LIKE_MIN_SCALE) {
    return null;
  }
  const buttons = doodles.flatMap((d) => {
    const likes = d.likes ?? 0;
    if (!onToggle && likes === 0) {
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
        disabled={!onToggle}
        onClick={() => onToggle?.(d.id)}
      >
        <span aria-hidden="true">👍</span>
        {likes > 0 && <span className="like-count">{likes}</span>}
      </button>,
    ];
  });
  return <div className={passThrough ? 'like-layer pass-through' : 'like-layer'}>{buttons}</div>;
}
