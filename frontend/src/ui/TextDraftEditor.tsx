import { useEffect, useRef } from 'react';
import type { Viewport } from '../canvas/viewport';
import type { TextDraft } from '../tools/draft';
import { fontInfo } from '../fonts/fonts';

interface Props {
  draft: TextDraft;
  color: string;
  viewport: Viewport;
  // Where a line wraps, in world pixels (D-59); the editor is this wide so it wraps where the sent text does.
  wrapWidth: number;
  onChange: (text: string) => boolean;
}

// Room above and below the line, in font sizes. A textarea cuts off whatever leaves its box, and with a line
// height of 1 the tall letters of some fonts (Jalnan) reach past it; the canvas draws them uncut.
const EDGE_EM = 0.25;

// Where the author types a text draft. The letters stay in this box until posted: other people see an
// empty "작성 중…" box (D-33). The value is plain text, never HTML (SEC-12). It holds what the author typed;
// the textarea itself wraps it (CSS `word-break: break-all`) at the same width as the sent text, so its value
// never changes under an input method that is still composing a letter.
export default function TextDraftEditor({ draft, color, viewport, wrapWidth, onChange }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  const s = viewport.scale;
  const edge = Math.ceil(draft.size * s * EDGE_EM);
  const width = Math.max(wrapWidth, draft.w);
  // The dashed frame is the text's own box, so it fits the letters and the move, ✓ and ✗ controls sit on its
  // corners; the wider textarea that wraps the lines has no frame of its own.
  return (
    <>
      <div
        className="text-draft-frame"
        aria-hidden="true"
        style={{
          left: draft.x * s + viewport.x,
          top: draft.y * s + viewport.y - edge,
          width: draft.w * s,
          height: draft.h * s + 2 * edge,
        }}
      />
      <textarea
        ref={box}
        aria-label="낙서 글자"
        className="text-draft"
        value={draft.raw}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{
          // Lines sit in the textarea as in the box (D-60): it spans the wrap width from the left edge, around
          // the centre, or up to the right edge the text grows from.
          left: (draft.ax - (draft.a === 'left' ? 0 : draft.a === 'center' ? width / 2 : width)) * s + viewport.x,
          top: draft.y * s + viewport.y - edge,
          width: width * s,
          textAlign: draft.a,
          height: draft.h * s,
          paddingTop: edge,
          paddingBottom: edge,
          fontSize: draft.size * s,
          fontFamily: fontInfo(draft.f).family,
          color,
        }}
      />
    </>
  );
}
