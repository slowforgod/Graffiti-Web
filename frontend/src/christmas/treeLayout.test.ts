import { describe, expect, it } from 'vitest';
import { formatMeters, layoutCards, rulerTicks, stackArt, treeHeightCm } from './treeLayout';
import type { ArtPiece } from './treeLayout';

const tree = { baseHeightCm: 100, stepCm: 10, cardsPerStep: 5 };
const wishes = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1) }));

describe('treeHeightCm and formatMeters (W-08, AC-13, AC-14)', () => {
  it.each([
    [0, 100, '1.0m'],
    [4, 100, '1.0m'],
    [5, 110, '1.1m'],
    [100, 300, '3.0m'],
    [500, 1100, '11.0m'],
  ])('%i cards make %i cm, shown as %s', (count, cm, shown) => {
    expect(treeHeightCm(count, tree)).toBe(cm);
    expect(formatMeters(cm)).toBe(shown);
  });
});

describe('layoutCards (W-08, AC-16)', () => {
  it('hangs each new card in the highest band, within 30 cm of the top, and never moves the others', () => {
    for (let n = 1; n <= 23; n += 1) {
      const before = layoutCards(wishes(n - 1), tree);
      const after = layoutCards(wishes(n), tree);
      expect(after.slice(0, n - 1)).toEqual(before);
      const newest = after[n - 1]!;
      expect(newest.id).toBe(String(n));
      expect(Math.max(...after.map((c) => c.bandCm))).toBe(newest.bandCm);
      const height = treeHeightCm(n, tree);
      expect(height - newest.bandCm).toBeLessThanOrEqual(30);
      expect(newest.bottomCm + newest.heightCm).toBeLessThanOrEqual(height);
    }
  });

  it('places cards by id order, numerically, and alternates left and right inside a band', () => {
    const cards = layoutCards([{ id: '10' }, { id: '9' }, { id: '100' }, { id: '11' }], tree);
    expect(cards.map((c) => c.id)).toEqual(['9', '10', '11', '100']);
    expect(cards.map((c) => c.side)).toEqual(['left', 'right', 'left', 'right']);
    expect(cards.every((c) => c.bandCm === 80)).toBe(true);
  });

  it('moves the cards above a removed card down one place', () => {
    const all = layoutCards(wishes(7), tree);
    const without = layoutCards(wishes(7).filter((w) => w.id !== '2'), tree);
    expect(without.find((c) => c.id === '7')).toMatchObject({ bandCm: all[5]!.bandCm, bottomCm: all[5]!.bottomCm });
    expect(without.find((c) => c.id === '1')).toEqual(all[0]);
  });
});

describe('rulerTicks (W-08, AC-18)', () => {
  it('ticks every 10 cm and labels every metre', () => {
    const ticks = rulerTicks(300);
    expect(ticks).toHaveLength(31);
    expect(ticks.filter((t) => t.label !== null).map((t) => [t.cm, t.label])).toEqual([
      [0, '0m'],
      [100, '1m'],
      [200, '2m'],
      [300, '3m'],
    ]);
  });
});

describe('stackArt: the tree drawn as overlapping layers, like a skirt (3단계)', () => {
  // Height ÷ width of the three pictures, about as the art in assets/ is.
  const sizes = { topRatio: 0.986, layerRatio: 0.662, trunkRatio: 0.496 };
  const layers = (pieces: ArtPiece[]) => pieces.filter((p) => p.kind === 'layer').sort((a, b) => a.bottomPx - b.bottomPx);

  it.each([
    ['phone', 300],
    ['pc', 870],
  ])('leaves no gap from the trunk to the top on a %s', (_, width) => {
    const height = 3480;
    const pieces = stackArt(height, width, 348, sizes);
    const trunk = pieces.find((p) => p.kind === 'trunk')!;
    const top = pieces.find((p) => p.kind === 'top')!;
    const ls = layers(pieces);
    expect(trunk.bottomPx).toBe(0);
    expect(top.bottomPx + top.heightPx).toBeCloseTo(height);
    expect(ls.length).toBeGreaterThan(0);
    // the first layer starts inside the trunk piece, each layer starts inside the one under it,
    // and the last one ends inside the top piece, which is drawn over it
    expect(ls[0]!.bottomPx).toBeLessThan(trunk.heightPx * 0.7);
    for (let k = 1; k < ls.length; k++) {
      expect(ls[k]!.bottomPx - ls[k - 1]!.bottomPx).toBeLessThanOrEqual(ls[k - 1]!.heightPx * 0.62 + 1e-9);
    }
    const last = ls[ls.length - 1]!;
    expect(last.bottomPx + last.heightPx).toBeGreaterThan(top.bottomPx + top.heightPx * 0.3);
    expect(last.bottomPx + last.heightPx).toBeLessThan(top.bottomPx + top.heightPx * 0.8);
  });

  it('puts every higher piece in front of the one under it', () => {
    const pieces = [...stackArt(6000, 600, 348, sizes)].sort((a, b) => a.bottomPx - b.bottomPx);
    for (let k = 1; k < pieces.length; k++) {
      expect(pieces[k]!.z).toBeGreaterThan(pieces[k - 1]!.z);
    }
    expect(pieces[0]!.kind).toBe('trunk');
    expect(pieces[pieces.length - 1]!.kind).toBe('top');
  });

  it('adds one layer for every 10 cm where a layer is tall enough, and keeps the old ones in place', () => {
    const before = layers(stackArt(3480, 870, 348, sizes));
    const after = layers(stackArt(3480 + 348, 870, 348, sizes));
    expect(after.length).toBe(before.length + 1);
    expect(after.slice(0, -2).map((l) => l.bottomPx)).toEqual(before.slice(0, -1).map((l) => l.bottomPx));
  });

  it('takes the layer pictures in turn when there is more than one', () => {
    expect(layers(stackArt(6000, 600, 348, sizes, 2)).map((l) => l.variant).slice(0, 4)).toEqual([0, 1, 0, 1]);
    expect(new Set(layers(stackArt(6000, 600, 348, sizes, 1)).map((l) => l.variant))).toEqual(new Set([0]));
  });
});
