// The colour `c` of a stroke or text (D-58): a palette index (D-07) or a free colour "#RRGGBB", or "#RRGGBBAA"
// when see-through. Upper-case hex and no "FF" alpha, the one spelling the server accepts.
export type DoodleColor = number | string;

const HEX = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;

export interface Hsva {
  // Hue 0..360, saturation and value 0..1, alpha 0..255.
  h: number;
  s: number;
  v: number;
  a: number;
}

export function isFreeColor(c: DoodleColor): c is string {
  return typeof c === 'string' && HEX.test(c);
}

// What the canvas paints: a palette entry, the free colour itself (canvas and CSS read #RRGGBBAA), or the
// first palette colour for anything it cannot read.
export function cssColor(c: DoodleColor, palette: string[]): string {
  if (typeof c === 'number') {
    return palette[c] ?? palette[0]!;
  }
  return isFreeColor(c) ? c : palette[0]!;
}

function hex2(n: number): string {
  return Math.round(Math.min(255, Math.max(0, n))).toString(16).toUpperCase().padStart(2, '0');
}

// The canonical spelling of an RGB colour with alpha `a` (0..255); alpha is raised to `minAlpha`.
export function toHex(r: number, g: number, b: number, a: number, minAlpha: number): string {
  const alpha = Math.round(Math.min(255, Math.max(minAlpha, a)));
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${alpha === 255 ? '' : hex2(alpha)}`;
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const d = max - Math.min(rr, gg, bb);
  let h = 0;
  if (d > 0) {
    if (max === rr) {
      h = ((gg - bb) / d + 6) % 6;
    } else if (max === gg) {
      h = (bb - rr) / d + 2;
    } else {
      h = (rr - gg) / d + 4;
    }
  }
  return [h * 60, max === 0 ? 0 : d / max, max];
}

// Reads "#RRGGBB" or "#RRGGBBAA", any case, "#" optional. Null when it is neither.
export function parseHex(text: string): { r: number; g: number; b: number; a: number } | null {
  const m = /^#?([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(text.trim());
  if (!m) {
    return null;
  }
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) : 255 };
}

export function hsvaOf(css: string): Hsva {
  const rgb = parseHex(css) ?? { r: 0, g: 0, b: 0, a: 255 };
  const [h, s, v] = rgbToHsv(rgb.r, rgb.g, rgb.b);
  return { h, s, v, a: rgb.a };
}

export function hsvaToHex({ h, s, v, a }: Hsva, minAlpha: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return toHex(r, g, b, a, minAlpha);
}
