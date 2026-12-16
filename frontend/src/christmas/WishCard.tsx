import type { CSSProperties } from 'react';

interface Props {
  text: string;
  mine: boolean;
  style?: CSSProperties;
}

// A wish on paper. The text is a React text node only, so markup in it shows as letters (W-07).
export default function WishCard({ text, mine, style }: Props) {
  return (
    <article className={mine ? 'wish-card mine' : 'wish-card'} aria-label={mine ? '내 소원' : undefined} style={style}>
      <p>{text}</p>
    </article>
  );
}
