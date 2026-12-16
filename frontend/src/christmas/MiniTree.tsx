import type { MouseEvent } from 'react';
import { formatMeters } from './treeLayout';

interface Props {
  heightCm: number;
  onJump: (cm: number) => void;
}

// The whole tree, small. Pressing it scrolls the big tree to that height (W-08).
export default function MiniTree({ heightCm, onJump }: Props) {
  const jump = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.height <= 0) {
      return;
    }
    const fromTop = Math.min(Math.max((event.clientY - box.top) / box.height, 0), 1);
    onJump(Math.round(heightCm * (1 - fromTop)));
  };
  return (
    <button
      type="button"
      className="mini-tree"
      aria-label={`작은 트리 ${formatMeters(heightCm)}, 누른 높이로 이동`}
      onClick={jump}
    >
      <span className="mini-tree-shape" aria-hidden="true" />
      <span className="mini-tree-height" aria-hidden="true">
        {formatMeters(heightCm)}
      </span>
    </button>
  );
}
