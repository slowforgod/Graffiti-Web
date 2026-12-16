import { useState } from 'react';
import { ApiError } from '../api/client';
import type { MyWish, MyWishes as Mine, Phase } from './wishApi';

interface Props {
  mine: Mine;
  phase: Phase;
  guest: boolean;
  onEdit: (wish: MyWish) => void;
  onDelete: (id: string) => Promise<void>;
  onWipe: () => Promise<void>;
}

const WIPE_TEXT = '이 브라우저에서 그린 낙서, 누른 좋아요, 건 소원이 모두 지워지고 되돌릴 수 없어요.';

// My wishes (W-05): the hidden ones stay, marked, and cannot be changed. Editing needs the season open, deleting
// only that it has opened (W-12). A guest can clear everything of this browser here too (W-13).
export default function MyWishes({ mine, phase, guest, onEdit, onDelete, onWipe }: Props) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const [wiping, setWiping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDeleting(null);
      setWiping(false);
    } catch (e) {
      setError(e instanceof ApiError && e.message !== '' ? e.message : failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="my-wishes" aria-labelledby="my-wishes-title">
      <h2 id="my-wishes-title">
        내 소원 <span className="my-wishes-used">{`${mine.used}/${mine.limit}`}</span>
      </h2>
      {mine.wishes.length === 0 && <p>아직 건 소원이 없어요.</p>}
      <ul>
        {mine.wishes.map((wish) => (
          <li key={wish.id} className={wish.status === 'HIDDEN' ? 'my-wish hidden' : 'my-wish'}>
            {wish.status === 'HIDDEN' && <span className="my-wish-hidden">숨겨진 소원</span>}
            <p>{wish.text}</p>
            {wish.status === 'ACTIVE' && (
              <div className="my-wish-actions">
                {phase === 'OPEN' && (
                  <button type="button" onClick={() => onEdit(wish)} disabled={busy}>
                    고치기
                  </button>
                )}
                {phase !== 'BEFORE' && (
                  <button type="button" onClick={() => setDeleting(wish.id)} disabled={busy}>
                    지우기
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {error !== null && !wiping && deleting === null && <p role="alert">{error}</p>}
      {guest && (
        <button type="button" className="my-wishes-wipe" onClick={() => setWiping(true)} disabled={busy}>
          이 기기 기록 모두 지우기
        </button>
      )}
      {deleting !== null && (
        <section className="withdraw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="wish-delete-title">
          <h2 id="wish-delete-title">이 소원을 지울까요?</h2>
          <p>지운 소원은 트리에서 사라지고 되돌릴 수 없어요.</p>
          {error !== null && <p role="alert">{error}</p>}
          <button type="button" onClick={() => void run(() => onDelete(deleting), '지우지 못했어요. 다시 시도해 주세요.')} disabled={busy}>
            예
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              setDeleting(null);
              setError(null);
            }}
            disabled={busy}
          >
            아니요
          </button>
        </section>
      )}
      {wiping && (
        <section className="withdraw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="wish-wipe-title">
          <h2 id="wish-wipe-title">이 기기 기록을 모두 지울까요?</h2>
          <p>{WIPE_TEXT}</p>
          {error !== null && <p role="alert">{error}</p>}
          <button type="button" onClick={() => void run(onWipe, '지우지 못했어요. 다시 시도해 주세요.')} disabled={busy}>
            예
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              setWiping(false);
              setError(null);
            }}
            disabled={busy}
          >
            아니요
          </button>
        </section>
      )}
    </section>
  );
}
