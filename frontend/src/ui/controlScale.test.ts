import { describe, expect, it } from 'vitest';
import { MIN_CONTROL_SCALE, controlScale } from './controlScale';

const at = (scale: number) => ({ x: 0, y: 0, scale });

describe('controlScale', () => {
  it('is full size for a box as big as the drawing limit at 100% and never grows past it', () => {
    expect(controlScale({ x: 0, y: 0, w: 512, h: 512 }, at(1), 512)).toBe(1);
    expect(controlScale({ x: 0, y: 0, w: 512, h: 512 }, at(2), 512)).toBe(1);
  });

  it('shrinks in proportion to the longer side of the box on screen', () => {
    expect(controlScale({ x: 0, y: 0, w: 512, h: 512 }, at(0.5), 512)).toBe(0.5);
    expect(controlScale({ x: 0, y: 0, w: 384, h: 40 }, at(1), 512)).toBe(0.75);
  });

  it('stops at the smallest size so the buttons can still be tapped', () => {
    expect(controlScale({ x: 0, y: 0, w: 40, h: 20 }, at(1), 512)).toBe(MIN_CONTROL_SCALE);
  });
});
