// Size of a text doodle as Konva draws it (DoodleShape: line height 1). The server accepts at most
// `size × textWidthPercent% × longest line` wide (rounded up) and `size × 1.4 × lines` high (D-31, 13), so the
// measure never goes over.
export type MeasureLine = (line: string, size: number, family: string) => number | null;

let context: CanvasRenderingContext2D | null | undefined;

// Width from a 2D canvas, or null where there is none (tests, very old browsers).
export const canvasMeasure: MeasureLine = (line, size, family) => {
  if (context === undefined) {
    context = document.createElement('canvas').getContext('2d');
  }
  if (!context) {
    return null;
  }
  context.font = `${size}px ${family}`;
  return context.measureText(line).width;
};

// Width of one line as measureText counts it: the canvas width, but never over the D-31 cap.
function lineWidth(line: string, size: number, family: string, widthPercent: number, measure: MeasureLine): number {
  const cap = Math.ceil((size * [...line].length * widthPercent) / 100);
  const measured = measure(line, size, family);
  return Math.min(cap, Math.ceil(measured ?? cap));
}

// The author's text with a line break wherever a line would grow wider than `maxWidth` (D-59). Breaks go
// between any two letters, as the editor's textarea wraps (`word-break: break-all`). A space that does not fit
// at the end of a line is dropped instead of starting the next one, as a textarea lets it hang out of sight, and
// spaces left at a line's end are cut, so a centred or right-aligned line (D-60) sits as the textarea shows it.
// A single letter wider than `maxWidth` stays on its own line; the box check then refuses it.
export function wrapText(
  text: string,
  size: number,
  family: string,
  widthPercent: number,
  maxWidth: number,
  measure: MeasureLine = canvasMeasure,
): string {
  const out: string[] = [];
  for (const hard of text.split('\n')) {
    let line = '';
    let broke = false;
    for (const ch of hard) {
      if (broke && /\s/.test(ch)) {
        continue;
      }
      broke = false;
      if (line !== '' && lineWidth(line + ch, size, family, widthPercent, measure) > maxWidth) {
        out.push(line.trimEnd());
        if (/\s/.test(ch)) {
          line = '';
          broke = true;
          continue;
        }
        line = ch;
      } else {
        line += ch;
      }
    }
    // Spaces that overflowed right before the author's own line break open no empty line, as in a textarea.
    if (!broke) {
      out.push(line.trimEnd());
    }
  }
  return out.join('\n');
}

export function measureText(
  text: string,
  size: number,
  family: string,
  widthPercent: number,
  measure: MeasureLine = canvasMeasure,
): { w: number; h: number } {
  const lines = text.split('\n');
  let w = 1;
  for (const line of lines) {
    w = Math.max(w, lineWidth(line, size, family, widthPercent, measure));
  }
  return { w, h: size * lines.length };
}
