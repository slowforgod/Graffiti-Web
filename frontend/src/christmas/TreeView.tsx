import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import branchArt2 from './assets/tree-branch-2.png';
import branchArt from './assets/tree-branch.png';
import topArt from './assets/tree-top.png';
import trunkArt from './assets/tree-trunk.png';
import { layoutCards, pxPerCm, stackArt } from './treeLayout';
import type { ArtSizes, TreeConfig } from './treeLayout';
import WishCard from './WishCard';
import WishTag from './WishTag';

interface Props {
  wishes: { id: string; text: string }[];
  heightCm: number;
  tree: TreeConfig;
  mineIds: ReadonlySet<string>;
}

// Gap between cards that share a band, in pixels.
const CARD_GAP_PX = 6;

// The branch layer pictures, taken in turn from the trunk up. Another picture is one more import here.
const LAYER_ART: [string, ...string[]] = [branchArt, branchArt2];

// Each picture's height ÷ width, read from the files, so a replaced picture keeps its own shape (AC-19).
function useArtSizes(): ArtSizes | null {
  const [sizes, setSizes] = useState<ArtSizes | null>(null);
  useEffect(() => {
    let active = true;
    const ratio = (src: string) =>
      new Promise<number>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img.naturalHeight / img.naturalWidth);
        img.onerror = reject;
        img.src = src;
      });
    Promise.all([ratio(topArt), ratio(LAYER_ART[0]), ratio(trunkArt)]).then(
      ([topRatio, layerRatio, trunkRatio]) => active && setSizes({ topRatio, layerRatio, trunkRatio }),
      () => {
        // No art: the cards still show on the plain background.
      },
    );
    return () => {
      active = false;
    };
  }, []);
  return sizes;
}

function useWidth() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) {
      return;
    }
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [box, width] as const;
}

const ART_SRC = { top: topArt, trunk: trunkArt } as const;

// The tree drawn to scale: the trunk, branch layers overlapping like the tiers of a skirt (stackArt), the top, and
// a tag at each place W-08 gives a wish; pressing a tag shows the wish on a note (W-15). Replacing the PNGs under
// assets/ with files of the same name changes the art (AC-19).
export default function TreeView({ wishes, heightCm, tree, mineIds }: Props) {
  const scale = pxPerCm(tree);
  const text = new Map(wishes.map((w) => [w.id, w.text]));
  const sizes = useArtSizes();
  const [box, width] = useWidth();
  // The wish whose note is open; a tag shows no words until it is pressed.
  const [open, setOpen] = useState<string | null>(null);
  const heightPx = heightCm * scale;
  const art = sizes === null || width === 0 ? [] : stackArt(heightPx, width, tree.stepCm * scale, sizes, LAYER_ART.length);
  return (
    <div className="tree-view" ref={box} style={{ height: `${heightPx}px` }}>
      <div className="tree-art" aria-hidden="true">
        {art.map((piece) => (
          <img
            key={`${piece.kind}-${piece.z}`}
            className={`tree-${piece.kind}`}
            src={piece.kind === 'layer' ? LAYER_ART[piece.variant] : ART_SRC[piece.kind]}
            alt=""
            style={{ bottom: `${piece.bottomPx}px`, height: `${piece.heightPx}px`, zIndex: piece.z }}
          />
        ))}
      </div>
      {layoutCards(wishes, tree).map((slot) => (
        <WishTag
          key={slot.id}
          mine={mineIds.has(slot.id)}
          onOpen={() => setOpen(slot.id)}
          style={{
            bottom: `${slot.bottomCm * scale}px`,
            height: `${slot.heightCm * scale - CARD_GAP_PX}px`,
            [slot.side]: '3%',
          }}
        />
      ))}
      {open !== null && text.has(open) && (
        <div className="wish-note" role="dialog" aria-modal="true" aria-label="소원" onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <WishCard text={text.get(open) ?? ''} mine={mineIds.has(open)} />
            <button type="button" className="wish-note-close" onClick={() => setOpen(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
