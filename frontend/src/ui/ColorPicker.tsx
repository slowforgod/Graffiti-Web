import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { hsvaOf, hsvaToHex, parseHex, rgbToHsv } from '../shared/color';
import type { Hsva } from '../shared/color';

interface Props {
  // The colour now in use, as CSS hex; the picker opens on it.
  value: string;
  // Whether the free colour, not a palette swatch, is the one in use.
  selected: boolean;
  // The least alpha the server takes (D-58).
  minAlpha: number;
  onChange: (hex: string) => void;
}

// The browser's screen eyedropper (Chromium only). Other browsers get no eyedropper button.
interface EyeDropperApi {
  open(): Promise<{ sRGBHex: string }>;
}
type EyeDropperCtor = new () => EyeDropperApi;

function eyeDropper(): EyeDropperCtor | undefined {
  return (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// Where a pointer is inside `el`, 0..1 on both axes.
function spot(el: HTMLElement, e: ReactPointerEvent) {
  const r = el.getBoundingClientRect();
  return { x: clamp01((e.clientX - r.left) / (r.width || 1)), y: clamp01((e.clientY - r.top) / (r.height || 1)) };
}

// Calls `move` on press and on every drag move, keeping the pointer while it is down.
function dragHandlers(move: (el: HTMLElement, e: ReactPointerEvent) => void) {
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      move(e.currentTarget, e);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        move(e.currentTarget, e);
      }
    },
  };
}

// Arrow keys on a slider: `step` per press, ten times with Shift.
function arrowStep(e: KeyboardEvent, step: number): [number, number] | null {
  const big = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft':
      return [-step * big, 0];
    case 'ArrowRight':
      return [step * big, 0];
    case 'ArrowUp':
      return [0, step * big];
    case 'ArrowDown':
      return [0, -step * big];
    default:
      return null;
  }
}

// A free colour like Figma's (D-58): saturation and brightness square, hue bar, opacity bar, eyedropper and hex.
export default function ColorPicker({ value, selected, minAlpha, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [hsva, setHsva] = useState<Hsva>(() => hsvaOf(value));
  const [seen, setSeen] = useState(value);
  const [hexText, setHexText] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // A colour picked elsewhere (a palette swatch) moves the picker to it; its own changes keep their hue.
  if (value !== seen) {
    setSeen(value);
    if (hsvaToHex(hsva, minAlpha) !== value) {
      setHsva(hsvaOf(value));
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const set = (next: Hsva) => {
    const a = Math.max(minAlpha, next.a);
    const fixed = { ...next, a };
    setHsva(fixed);
    setHexText(null);
    onChange(hsvaToHex(fixed, minAlpha));
  };

  const fromRgb = (r: number, g: number, b: number, a: number) => {
    const [h, s, v] = rgbToHsv(r, g, b);
    // A grey has no hue: keep the one the bar shows.
    set({ h: s === 0 ? hsva.h : h, s, v, a });
  };

  const current = hsvaToHex(hsva, minAlpha);
  const opaque = current.slice(0, 7);
  const hueColor = hsvaToHex({ h: hsva.h, s: 1, v: 1, a: 255 }, minAlpha);
  const alphaPercent = Math.round((hsva.a / 255) * 100);
  const minPercent = Math.ceil((minAlpha / 255) * 100);
  const Dropper = eyeDropper();

  const pickFromScreen = () => {
    if (!Dropper) {
      return;
    }
    new Dropper()
      .open()
      .then((r) => {
        const rgb = parseHex(r.sRGBHex);
        if (rgb) {
          fromRgb(rgb.r, rgb.g, rgb.b, hsva.a);
        }
      })
      // Escape or a refused permission: nothing changes.
      .catch(() => undefined);
  };

  const commitHex = () => {
    if (hexText === null) {
      return;
    }
    const rgb = parseHex(hexText);
    if (rgb) {
      fromRgb(rgb.r, rgb.g, rgb.b, hexText.replace('#', '').trim().length === 8 ? rgb.a : hsva.a);
    } else {
      setHexText(null);
    }
  };

  const setAlphaPercent = (percent: number) => {
    if (Number.isFinite(percent)) {
      set({ ...hsva, a: Math.round((Math.min(100, Math.max(minPercent, percent)) / 100) * 255) });
    }
  };

  // Typing keys belong to the picker, not to the canvas shortcuts.
  const onPanelKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="color-picker" ref={root}>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="다른 색 고르기"
        title="다른 색 고르기"
        className="swatch color-picker-button"
        style={selected ? { background: value } : undefined}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className="color-picker-panel" role="dialog" aria-label="색 고르기" onKeyDown={onPanelKey}>
          <div
            className="color-picker-sv"
            role="slider"
            tabIndex={0}
            aria-label="채도와 밝기"
            aria-valuetext={`채도 ${Math.round(hsva.s * 100)}%, 밝기 ${Math.round(hsva.v * 100)}%`}
            style={{ background: hueColor }}
            {...dragHandlers((el, e) => {
              const p = spot(el, e);
              set({ ...hsva, s: p.x, v: 1 - p.y });
            })}
            onKeyDown={(e) => {
              const d = arrowStep(e, 0.01);
              if (d) {
                e.preventDefault();
                set({ ...hsva, s: clamp01(hsva.s + d[0]), v: clamp01(hsva.v + d[1]) });
              }
            }}
          >
            <span
              className="color-picker-thumb"
              style={{ left: `${hsva.s * 100}%`, top: `${(1 - hsva.v) * 100}%`, background: opaque }}
            />
          </div>
          <div className="color-picker-row">
            {Dropper && (
              <button
                type="button"
                className="icon-button color-picker-dropper"
                aria-label="화면에서 색 따오기"
                title="화면에서 색 따오기"
                onClick={pickFromScreen}
              >
                <DropperIcon />
              </button>
            )}
            <div className="color-picker-bars">
              <div
                className="color-picker-bar color-picker-hue"
                role="slider"
                tabIndex={0}
                aria-label="색조"
                aria-valuemin={0}
                aria-valuemax={360}
                aria-valuenow={Math.round(hsva.h)}
                {...dragHandlers((el, e) => set({ ...hsva, h: spot(el, e).x * 360 }))}
                onKeyDown={(e) => {
                  const d = arrowStep(e, 1);
                  if (d) {
                    e.preventDefault();
                    set({ ...hsva, h: Math.min(360, Math.max(0, hsva.h + d[0] + d[1])) });
                  }
                }}
              >
                <span className="color-picker-thumb" style={{ left: `${(hsva.h / 360) * 100}%`, background: hueColor }} />
              </div>
              <div
                className="color-picker-bar color-picker-alpha"
                role="slider"
                tabIndex={0}
                aria-label="불투명도"
                aria-valuemin={minPercent}
                aria-valuemax={100}
                aria-valuenow={alphaPercent}
                {...dragHandlers((el, e) => setAlphaPercent(spot(el, e).x * 100))}
                onKeyDown={(e) => {
                  const d = arrowStep(e, 1);
                  if (d) {
                    e.preventDefault();
                    setAlphaPercent(alphaPercent + d[0] + d[1]);
                  }
                }}
              >
                <span className="color-picker-alpha-fill" style={{ background: `linear-gradient(to right, transparent, ${opaque})` }} />
                <span className="color-picker-thumb" style={{ left: `${(hsva.a / 255) * 100}%`, background: current }} />
              </div>
            </div>
          </div>
          <div className="color-picker-fields">
            <input
                className="color-picker-hex"
                aria-label="색 코드"
                value={hexText ?? opaque.slice(1)}
                maxLength={9}
                spellCheck={false}
                onChange={(e) => setHexText(e.target.value)}
                onBlur={commitHex}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitHex();
                  }
                }}
              />
            <label>
              <input
                className="color-picker-percent"
                type="number"
                aria-label="불투명도(%)"
                min={minPercent}
                max={100}
                value={alphaPercent}
                onChange={(e) => setAlphaPercent(Number(e.target.value))}
              />
              %
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

function DropperIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M15.5 4.5a2.1 2.1 0 0 1 3 3L16 10l1 1-1.5 1.5-5-5L12 6l1 1zM11.5 8.5 5 15v4h4l6.5-6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
