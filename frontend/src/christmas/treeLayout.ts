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
// Drawing size: one row of cards is this tall on screen, enough for 50 Korean letters on a phone (AC-20).
export const CARD_ROW_PX = 116;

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

// How the tree art is stacked. Each picture is drawn the full width of the tree, so the widest part of each is
// the same and the tree does not get narrower as it grows. The trunk with its spread-out lowest branches sits at the
// foot, branch layers go up from it like the tiers of a skirt, and the top with its star ends the tree. A higher
// piece is always in front, so its hanging branches cover the straight top edge of the piece under it.
export interface ArtSizes {
  // Height ÷ width of each picture, read from the files themselves.
  topRatio: number;
  layerRatio: number;
  trunkRatio: number;
}

export interface ArtPiece {
  kind: 'top' | 'layer' | 'trunk';
  bottomPx: number;
  heightPx: number;
  z: number;
  // Which layer picture, when there are several: they are taken in turn.
  variant: number;
}

// The first layer starts this far up the trunk piece, so it covers the cut top of the trunk's branches.
const TRUNK_SHOWN = 0.55;
// A layer starts at most this far up the one under it, so the lower one's top edge is always covered.
const LAYER_STEP_MAX = 0.62;
// The last layer ends this far up the top piece, under its branches.
const TOP_COVERS = 0.45;

export function stackArt(heightPx: number, widthPx: number, stepPx: number, sizes: ArtSizes, variants = 1): ArtPiece[] {
  const trunkH = widthPx * sizes.trunkRatio;
  const layerH = widthPx * sizes.layerRatio;
  const topH = widthPx * sizes.topRatio;
  // One layer for each step of the tree where a layer is tall enough; closer together on a narrow screen.
  const step = Math.min(stepPx, layerH * LAYER_STEP_MAX);
  const first = trunkH * TRUNK_SHOWN;
  const lastTop = heightPx - topH * TOP_COVERS;

  const bottoms: number[] = [];
  for (let y = first; y + layerH < lastTop; y += step) {
    bottoms.push(y);
  }
  // The last layer is set against the top piece, wherever the steps end.
  bottoms.push(Math.max(lastTop - layerH, first));

  const pieces: ArtPiece[] = [{ kind: 'trunk', bottomPx: 0, heightPx: trunkH, z: 0, variant: 0 }];
  bottoms.forEach((bottomPx, k) =>
    pieces.push({ kind: 'layer', bottomPx, heightPx: layerH, z: k + 1, variant: k % Math.max(variants, 1) }),
  );
  pieces.push({ kind: 'top', bottomPx: heightPx - topH, heightPx: topH, z: bottoms.length + 1, variant: 0 });
  return pieces;
}
