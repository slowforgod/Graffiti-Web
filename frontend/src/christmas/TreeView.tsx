import topArt from './assets/tree-top.png';
import trunkArt from './assets/tree-trunk.png';
import { layoutCards, pxPerCm, TOP_ART_CM, TRUNK_ART_CM } from './treeLayout';
import type { TreeConfig } from './treeLayout';
import WishCard from './WishCard';

interface Props {
  wishes: { id: string; text: string }[];
  heightCm: number;
  tree: TreeConfig;
  mineIds: ReadonlySet<string>;
}

// Gap between cards that share a band, in pixels.
const CARD_GAP_PX = 6;

// The tree drawn to scale: the top, the branch art repeated to fill the height, the trunk, and the cards at the
// places W-08 gives them. Replacing the PNGs under assets/ with files of the same name changes the art (AC-19).
export default function TreeView({ wishes, heightCm, tree, mineIds }: Props) {
  const scale = pxPerCm(tree);
  const text = new Map(wishes.map((w) => [w.id, w.text]));
  return (
    <div className="tree-view" style={{ height: `${heightCm * scale}px` }}>
      <div className="tree-art" aria-hidden="true">
        <img className="tree-top" src={topArt} alt="" style={{ height: `${TOP_ART_CM * scale}px` }} />
        <div className="tree-branches" style={{ top: `${TOP_ART_CM * scale}px`, bottom: `${TRUNK_ART_CM * scale}px` }} />
        <img className="tree-trunk" src={trunkArt} alt="" style={{ height: `${TRUNK_ART_CM * scale}px` }} />
      </div>
      {layoutCards(wishes, tree).map((slot) => (
        <WishCard
          key={slot.id}
          text={text.get(slot.id) ?? ''}
          mine={mineIds.has(slot.id)}
          style={{
            bottom: `${slot.bottomCm * scale}px`,
            height: `${slot.heightCm * scale - CARD_GAP_PX}px`,
            [slot.side]: '3%',
          }}
        />
      ))}
    </div>
  );
}
