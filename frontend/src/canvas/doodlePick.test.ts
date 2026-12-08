import { describe, expect, it } from 'vitest';
import type { Doodle } from './doodles';
import { pickDoodle } from './doodlePick';

function drawing(id: string, x: number, y: number, w: number, h: number): Doodle {
  return { id, kind: 'DRAWING', bbox: { x, y, w, h }, payload: { v: 1, strokes: [] } };
}

describe('pickDoodle', () => {
  const doodles = [drawing('1', 100, 100, 200, 200), drawing('2', 250, 250, 100, 100)];

  it('picks the doodle on top where two overlap', () => {
    expect(pickDoodle(doodles, { x: 260, y: 260 }, 0)?.id).toBe('2');
    expect(pickDoodle(doodles, { x: 150, y: 150 }, 0)?.id).toBe('1');
  });

  it('takes a little slack around the box and nothing over empty paper', () => {
    expect(pickDoodle(doodles, { x: 96, y: 150 }, 4)?.id).toBe('1');
    expect(pickDoodle(doodles, { x: 95, y: 150 }, 4)).toBeNull();
  });
});
