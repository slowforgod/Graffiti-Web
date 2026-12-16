// Pure geometry of the wish tree (W-08): its height, where each card hangs, the ruler and how the art is stacked.
// The tree numbers come from the server (GET /api/wishes/season); only drawing sizes live here.

export interface TreeConfig {
  baseHeightCm: number;
  stepCm: number;
  cardsPerStep: number;
}

export interface CardSlot {
  id: string;
  // The band the card belongs to: base − 20 + step × floor(k / cardsPerStep) (W-08).
  bandCm: number;
  // Where the card's bottom edge is, from the foot of the tree, and how tall it is.
  bottomCm: number;
  heightCm: number;
  side: 'left' | 'right';
}

// W-08: the lowest band sits this far below the base height, so a new card is always near the top.
const FIRST_BAND_BELOW_TOP_CM = 20;
const RULER_TICK_CM = 10;
const RULER_LABEL_CM = 100;
// Drawing sizes: one row of cards is this tall on screen, and the top and trunk art take these heights.
export const CARD_ROW_PX = 96;
export const TOP_ART_CM = 20;
export const TRUNK_ART_CM = 15;

export function treeHeightCm(count: number, tree: TreeConfig): number {
  return tree.baseHeightCm + tree.stepCm * Math.floor(count / tree.cardsPerStep);
}

export function formatMeters(cm: number): string {
  return `${(cm / 100).toFixed(1)}m`;
}

function byId(a: { id: string }, b: { id: string }): number {
  const x = BigInt(a.id);
  const y = BigInt(b.id);
  return x < y ? -1 : x > y ? 1 : 0;
}

// Cards in a band are laid out two to a row, left then right, from the bottom of the band up.
export function rowsPerBand(tree: TreeConfig): number {
  return Math.ceil(tree.cardsPerStep / 2);
}

export function layoutCards(wishes: readonly { id: string }[], tree: TreeConfig): CardSlot[] {
  const rows = rowsPerBand(tree);
  const rowCm = tree.stepCm / rows;
  return [...wishes].sort(byId).map((wish, k) => {
    const bandCm = tree.baseHeightCm - FIRST_BAND_BELOW_TOP_CM + tree.stepCm * Math.floor(k / tree.cardsPerStep);
    const inBand = k % tree.cardsPerStep;
    return {
      id: wish.id,
      bandCm,
      bottomCm: bandCm + rowCm * Math.floor(inBand / 2),
      heightCm: rowCm,
      side: inBand % 2 === 0 ? 'left' : 'right',
    };
  });
}

export function rulerTicks(heightCm: number): { cm: number; label: string | null }[] {
  const ticks: { cm: number; label: string | null }[] = [];
  for (let cm = 0; cm <= heightCm; cm += RULER_TICK_CM) {
    ticks.push({ cm, label: cm % RULER_LABEL_CM === 0 ? `${cm / RULER_LABEL_CM}m` : null });
  }
  return ticks;
}

// How many screen pixels one centimetre of tree takes, so that one row of cards is CARD_ROW_PX tall.
export function pxPerCm(tree: TreeConfig): number {
  return (CARD_ROW_PX * rowsPerBand(tree)) / tree.stepCm;
}
