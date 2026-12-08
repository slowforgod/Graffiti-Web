import { useEffect, useRef, useState } from 'react';
import type { Rect } from '../canvas/viewport';
import type { ClientConfig } from '../shared/pageConfig';

interface Props {
  config: Pick<ClientConfig, 'width' | 'height' | 'cellSize'>;
  cells: Uint8Array | null;
  view: Rect;
}

const FILLED = '#5C6BC0';
// Screens this narrow (the same width app.css treats as a phone) start with the minimap folded:
// it would cover the canvas there.
const PHONE_WIDTH = 720;

// Occupancy bitmap, one canvas pixel per cell, plus the rectangle the user is looking at (D-08).
// It folds into a small button and opens again (D-53).
export default function Minimap({ config, cells, view }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(() => window.innerWidth > PHONE_WIDTH);
  const cols = config.width / config.cellSize;
  const rows = config.height / config.cellSize;

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, cols, rows);
    if (!cells) {
      return;
    }
    ctx.fillStyle = FILLED;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) {
        ctx.fillRect(i % cols, Math.floor(i / cols), 1, 1);
      }
    }
  }, [cells, cols, rows, open]);

  const pct = (v: number, total: number) => `${Math.min(100, Math.max(0, (v / total) * 100))}%`;
  const left = Math.max(0, view.x);
  const top = Math.max(0, view.y);
  const right = Math.min(config.width, view.x + view.w);
  const bottom = Math.min(config.height, view.y + view.h);

  if (!open) {
    return (
      <button
        type="button"
        className="minimap-toggle folded"
        aria-label="미니맵 펴기"
        title="미니맵 펴기"
        onClick={() => setOpen(true)}
      >
        <MapIcon />
      </button>
    );
  }
  return (
    <div className="minimap-box">
      <button
        type="button"
        className="minimap-toggle"
        aria-label="미니맵 접기"
        title="미니맵 접기"
        onClick={() => setOpen(false)}
      >
        <span aria-hidden="true">−</span>
      </button>
      <div className="minimap" role="img" aria-label="미니맵">
        <canvas ref={canvas} width={cols} height={rows} />
        <div
          className="minimap-view"
          data-testid="minimap-view"
          style={{
            left: pct(left, config.width),
            top: pct(top, config.height),
            width: pct(Math.max(0, right - left), config.width),
            height: pct(Math.max(0, bottom - top), config.height),
          }}
        />
      </div>
    </div>
  );
}

// A folded map: what the button opens.
function MapIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
