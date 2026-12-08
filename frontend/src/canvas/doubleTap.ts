// A finger tap lasts at most this long and moves at most this far on the screen (D-56).
export const TAP_MAX_MS = 250;
export const TAP_SLOP_PX = 10;
// The second tap starts this soon after the first ends, this close to it on the screen.
export const DOUBLE_TAP_GAP_MS = 300;
export const DOUBLE_TAP_REACH_PX = 40;

interface Press {
  id: number;
  t: number;
  x: number;
  y: number;
  still: boolean;
}

// Spots two quick finger taps in a row (D-56). Times are event time stamps, places are screen pixels.
export class DoubleTap {
  private press: Press | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;

  down(id: number, t: number, x: number, y: number): void {
    this.press = { id, t, x, y, still: true };
  }

  move(id: number, x: number, y: number): void {
    const p = this.press;
    if (p && p.id === id && Math.hypot(x - p.x, y - p.y) > TAP_SLOP_PX) {
      p.still = false;
    }
  }

  // True when this lift ends the second of two quick taps.
  up(id: number, t: number): boolean {
    const p = this.press;
    if (!p || p.id !== id) {
      return false;
    }
    this.press = null;
    if (!p.still || t - p.t > TAP_MAX_MS) {
      this.lastTap = null;
      return false;
    }
    const last = this.lastTap;
    if (last && p.t - last.t <= DOUBLE_TAP_GAP_MS && Math.hypot(p.x - last.x, p.y - last.y) <= DOUBLE_TAP_REACH_PX) {
      this.lastTap = null;
      return true;
    }
    this.lastTap = { t, x: p.x, y: p.y };
    return false;
  }

  // The press in progress is not a tap (it was cancelled, or became a pinch).
  abort(): void {
    this.press = null;
  }

  // Nothing before this counts towards a double tap.
  reset(): void {
    this.press = null;
    this.lastTap = null;
  }
}
