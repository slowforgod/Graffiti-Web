import { formatMeters, rulerTicks } from './treeLayout';

interface Props {
  heightCm: number;
  pxPerCm: number;
}

// The ruler beside the tree, drawn at the same scale: a tick every 10 cm and a number every metre (W-08).
export default function HeightRuler({ heightCm, pxPerCm }: Props) {
  return (
    <div className="height-ruler" role="img" aria-label={`트리 높이 ${formatMeters(heightCm)}`} style={{ height: `${heightCm * pxPerCm}px` }}>
      {rulerTicks(heightCm).map((tick) => (
        <div
          key={tick.cm}
          className={tick.label === null ? 'ruler-tick' : 'ruler-tick major'}
          style={{ bottom: `${tick.cm * pxPerCm}px` }}
        >
          {tick.label !== null && <span className="ruler-label">{tick.label}</span>}
        </div>
      ))}
    </div>
  );
}
