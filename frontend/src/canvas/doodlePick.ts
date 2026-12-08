import type { Doodle } from './doodles';
import type { Point } from './viewport';

// The doodle under `p` (world pixels) for a click with the move tool (D-50): the one drawn on top, that is the
// last in the list whose box, widened by `slack`, holds the point. Null over empty paper.
export function pickDoodle(doodles: readonly Doodle[], p: Point, slack: number): Doodle | null {
  for (let i = doodles.length - 1; i >= 0; i--) {
    const { x, y, w, h } = doodles[i]!.bbox;
    if (p.x >= x - slack && p.x <= x + w + slack && p.y >= y - slack && p.y <= y + h + slack) {
      return doodles[i]!;
    }
  }
  return null;
}
