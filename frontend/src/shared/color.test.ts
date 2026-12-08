import { describe, expect, it } from 'vitest';
import { cssColor, hsvaOf, hsvaToHex, isFreeColor, parseHex, toHex } from './color';

const PALETTE = ['#000000', '#FFFFFF', '#E53935'];

describe('colours (D-58)', () => {
  it('paints palette indices from the palette and free colours as they are', () => {
    expect(cssColor(2, PALETTE)).toBe('#E53935');
    expect(cssColor('#12AB9F80', PALETTE)).toBe('#12AB9F80');
    expect(cssColor(9, PALETTE)).toBe('#000000');
    expect(cssColor('red', PALETTE)).toBe('#000000');
  });

  it('accepts only the spelling the server takes', () => {
    expect(isFreeColor('#12AB9F')).toBe(true);
    expect(isFreeColor('#12AB9F80')).toBe(true);
    expect(isFreeColor('#12ab9f')).toBe(false);
    expect(isFreeColor('#12AB9')).toBe(false);
    expect(isFreeColor(3)).toBe(false);
  });

  it('writes upper-case hex, leaves out a full alpha and raises a too low one', () => {
    expect(toHex(18, 171, 159, 255, 26)).toBe('#12AB9F');
    expect(toHex(18, 171, 159, 128, 26)).toBe('#12AB9F80');
    expect(toHex(0, 0, 0, 0, 26)).toBe('#0000001A');
  });

  it('round-trips through hue, saturation and brightness', () => {
    for (const hex of ['#E53935', '#12AB9F80', '#000000', '#FFFFFF', '#7F7F7F40']) {
      expect(hsvaToHex(hsvaOf(hex), 26)).toBe(hex);
    }
  });

  it('reads hex with or without # and alpha', () => {
    expect(parseHex('12ab9f')).toEqual({ r: 18, g: 171, b: 159, a: 255 });
    expect(parseHex('#12AB9F80')).toEqual({ r: 18, g: 171, b: 159, a: 128 });
    expect(parseHex('#12AB9')).toBeNull();
  });
});
