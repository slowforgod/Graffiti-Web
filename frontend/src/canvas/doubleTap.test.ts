import { describe, expect, it } from 'vitest';
import { DoubleTap } from './doubleTap';

function tap(d: DoubleTap, t: number, x = 100, y = 100, hold = 80, id = 1): boolean {
  d.down(id, t, x, y);
  return d.up(id, t + hold);
}

describe('DoubleTap (D-56)', () => {
  it('spots two quick taps in the same place', () => {
    const d = new DoubleTap();
    expect(tap(d, 0)).toBe(false);
    expect(tap(d, 200, 110, 95)).toBe(true);
  });

  it('starts over after a double tap, so a third tap is a first tap again', () => {
    const d = new DoubleTap();
    tap(d, 0);
    tap(d, 200);
    expect(tap(d, 400)).toBe(false);
    expect(tap(d, 600)).toBe(true);
  });

  it('ignores taps too far apart in time or place', () => {
    const d = new DoubleTap();
    tap(d, 0);
    expect(tap(d, 500)).toBe(false);
    expect(tap(d, 700, 300, 100)).toBe(false);
  });

  it('does not count a long press or a drag as a tap', () => {
    const d = new DoubleTap();
    tap(d, 0);
    expect(tap(d, 150, 100, 100, 400)).toBe(false);

    tap(d, 1000);
    d.down(1, 1100, 100, 100);
    d.move(1, 130, 100);
    expect(d.up(1, 1150)).toBe(false);
  });

  it('forgets the first tap when a pinch comes between', () => {
    const d = new DoubleTap();
    tap(d, 0);
    d.reset();
    expect(tap(d, 150)).toBe(false);
  });

  it('keeps the first tap when only the press is dropped after its lift', () => {
    const d = new DoubleTap();
    tap(d, 0);
    d.abort();
    expect(tap(d, 150)).toBe(true);
  });
});
