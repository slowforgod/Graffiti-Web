import { useEffect, useState } from 'react';

// A notice stays fully shown this long, then fades out over FADE_MS and is gone. A click closes it at once.
export const SHOW_MS = 3_000;
// Same length as the opacity transition of .draft-notice in app.css.
export const FADE_MS = 1_000;

interface Props {
  message: string;
  onDismiss: () => void;
}

// A short notice at the bottom of the screen ("낙서 하나는 가로세로 1024px 안에 그려요." and the like).
// Give it `key={message}` so a new message starts the clock again.
export default function FadingNotice({ message, onDismiss }: Props) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setFading(true), SHOW_MS);
    const gone = setTimeout(onDismiss, SHOW_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, [onDismiss]);

  return (
    <p role="status" className={fading ? 'draft-notice fading' : 'draft-notice'} onClick={onDismiss}>
      {message}
    </p>
  );
}
