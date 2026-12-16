import { useLayoutEffect, useRef, type CSSProperties } from 'react';

interface Props {
  text: string;
  mine: boolean;
  style?: CSSProperties;
}

// The note has a fixed frame, so a long wish shrinks to fit inside it rather than being cut (AC-20).
const FONT_PX = 18;
const MIN_FONT_PX = 12;
const FONT_STEP_PX = 0.5;

// A wish on the note (image 5), shown when its tag is pressed (W-15). The text is a React text node only, so markup
// in it shows as letters (W-07).
export default function WishCard({ text, mine, style }: Props) {
  const card = useRef<HTMLElement>(null);
  const body = useRef<HTMLParagraphElement>(null);
  const height = style?.height;

  useLayoutEffect(() => {
    const fit = () => {
      const box = card.current;
      const p = body.current;
      if (box === null || p === null) {
        return;
      }
      let px = FONT_PX;
      p.style.fontSize = `${px}px`;
      while (box.scrollHeight > box.clientHeight && px > MIN_FONT_PX) {
        px -= FONT_STEP_PX;
        p.style.fontSize = `${px}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [text, height]);

  return (
    <article ref={card} className={mine ? 'wish-card mine' : 'wish-card'} aria-label={mine ? '내 소원' : undefined} style={style}>
      <p ref={body}>{text}</p>
    </article>
  );
}
