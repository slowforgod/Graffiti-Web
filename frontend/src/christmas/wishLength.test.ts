import { describe, expect, it } from 'vitest';
import fixture from './wish-length-cases.json';
import { checkWish, countWishLength, trimWish } from './wishLength';

const limits = { maxLength: fixture.maxLength, maxCodePoints: fixture.maxCodePoints };

describe('wishLength (W-04, shared cases with the server)', () => {
  it.each(fixture.cases)('$name', ({ input, length, reason }) => {
    expect(countWishLength(input)).toBe(length);
    expect(checkWish(input, limits).reason).toBe(reason);
  });

  it('trims Unicode White_Space only at both ends and keeps the inside as typed', () => {
    expect(trimWish('　 a  b \t')).toBe('a  b');
  });

  it('counts the 50-emoji wish with family and flag emoji as 50 and 51 as too long (AC-9)', () => {
    const fifty = '👨‍👩‍👧🇰🇷'.repeat(25);
    expect(checkWish(fifty, limits)).toEqual({ length: 50, reason: null });
    expect(checkWish(`${fifty}🎄`, limits)).toEqual({ length: 51, reason: 'TOO_LONG' });
  });
});
