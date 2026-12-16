// How a wish is counted and checked in the browser (W-04). The server does the same with BreakIterator and is the
// authority; both read wish-length-cases.json in their tests so they agree.

export type WishTextReason = 'BLANK' | 'TOO_LONG' | 'CONTROL_CHAR' | 'TOO_MANY_CODE_POINTS';

export interface WishLimits {
  maxLength: number;
  maxCodePoints: number;
}

const OUTER_WHITE_SPACE = /^\p{White_Space}+|\p{White_Space}+$/gu;
const CONTROL = /\p{Cc}/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Removes Unicode White_Space at both ends; the inside stays as typed.
export function trimWish(text: string): string {
  return text.replace(OUTER_WHITE_SPACE, '');
}

// User-perceived characters (extended grapheme clusters) after trimming.
export function countWishLength(text: string): number {
  let count = 0;
  for (const segment of segmenter.segment(trimWish(text))) {
    void segment;
    count += 1;
  }
  return count;
}

export function checkWish(text: string, limits: WishLimits): { length: number; reason: WishTextReason | null } {
  const trimmed = trimWish(text);
  const length = countWishLength(trimmed);
  if (length === 0) {
    return { length, reason: 'BLANK' };
  }
  if (CONTROL.test(trimmed)) {
    return { length, reason: 'CONTROL_CHAR' };
  }
  if ([...trimmed].length > limits.maxCodePoints) {
    return { length, reason: 'TOO_MANY_CODE_POINTS' };
  }
  if (length > limits.maxLength) {
    return { length, reason: 'TOO_LONG' };
  }
  return { length, reason: null };
}
