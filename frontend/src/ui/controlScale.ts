import type { Rect, Viewport } from '../canvas/viewport';

// The smallest the buttons on a draft get, as a share of their full size, so they stay tappable.
export const MIN_CONTROL_SCALE = 0.4;

// How big the buttons on a draft's box are drawn (D-48): full size when the box's longer side is at least
// `fullSide` screen pixels (the drawing limit at 100% zoom), smaller in proportion below that, never under
// MIN_CONTROL_SCALE.
export function controlScale(box: Rect, viewport: Viewport, fullSide: number): number {
  const side = Math.max(box.w, box.h) * viewport.scale;
  return Math.min(1, Math.max(MIN_CONTROL_SCALE, side / fullSide));
}
