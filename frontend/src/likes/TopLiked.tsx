import { useState } from 'react';
import DoodlePreview from '../admin/DoodlePreview';
import type { Doodle } from '../canvas/doodles';
import { fetchTopLiked } from './likesApi';

// Side of each doodle's picture in the list, in screen pixels.
const PREVIEW_SIZE = 64;

const LOAD_FAILED = '불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

interface Props {
  pageId: string;
  palette: string[];
  // Takes the view to a doodle picked from the list.
  onPick: (doodle: Doodle) => void;
}

// "공감 많이 받은 낙서" in the header (D-50): opens a tab below with the most liked doodles of this page, most
// liked first, read afresh each time it opens. Picking one takes the view there.
export default function TopLiked({ pageId, palette, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Doodle[] | null>(null);
  const [failed, setFailed] = useState(false);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setItems(null);
    setFailed(false);
    fetchTopLiked(pageId).then(setItems, () => setFailed(true));
  };

  return (
    <div className="top-liked">
      <button type="button" className="top-liked-button" aria-expanded={open} onClick={toggle}>
        공감 많이 받은 낙서 {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="top-liked-panel" role="region" aria-label="공감 많이 받은 낙서">
          {failed && <p className="top-liked-note">{LOAD_FAILED}</p>}
          {!failed && items === null && <p className="top-liked-note">불러오는 중…</p>}
          {items?.length === 0 && <p className="top-liked-note">아직 공감 받은 낙서가 없어요.</p>}
          {items && items.length > 0 && (
            <ol className="top-liked-list">
              {items.map((d, i) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className="top-liked-item"
                    aria-label={`${i + 1}위, 좋아요 ${d.likes ?? 0}개`}
                    onClick={() => onPick(d)}
                  >
                    <span className="top-liked-rank">{i + 1}</span>
                    <DoodlePreview doodle={d} palette={palette} maxSize={PREVIEW_SIZE} />
                    <span className="top-liked-count">{d.likes ?? 0} ❤️</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
