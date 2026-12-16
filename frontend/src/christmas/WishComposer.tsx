import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { ApiError } from '../api/client';
import { checkWish } from './wishLength';

interface Props {
  mode: 'create' | 'edit';
  initialText?: string;
  maxLength: number;
  // Rejects with ApiError for a refusal, anything else when the answer never came.
  onSubmit: (text: string) => Promise<void>;
  onCancel: () => void;
}

// The server checks code points too; the browser only checks what a person can see while typing (W-04).
const NO_CODE_POINT_LIMIT = Number.POSITIVE_INFINITY;

// Writing or editing one wish: what is left to type, and the server's words when it refuses.
export default function WishComposer({ mode, initialText = '', maxLength, onSubmit, onCancel }: Props) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { length, reason } = checkWish(text, { maxLength, maxCodePoints: NO_CODE_POINT_LIMIT });
  const action = mode === 'create' ? '소원 걸기' : '고치기';

  const local =
    reason === 'TOO_LONG' ? `${maxLength}자까지 쓸 수 있어요.` : reason === 'CONTROL_CHAR' ? '줄바꿈 없이 한 줄로 써 주세요.' : null;
  const message = local ?? error;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || reason !== null) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(text);
    } catch (e) {
      setError(
        e instanceof ApiError && e.message !== ''
          ? e.message
          : mode === 'create'
            ? '걸지 못했어요. 다시 시도해 주세요.'
            : '고치지 못했어요. 다시 시도해 주세요.',
      );
      setBusy(false);
    }
  };

  // Enter sends; a wish is one line (W-04).
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <section className="wish-composer" role="dialog" aria-modal="true" aria-labelledby="wish-composer-title">
      <form onSubmit={(e) => void submit(e)}>
        <h2 id="wish-composer-title">{mode === 'create' ? '소원 걸기' : '소원 고치기'}</h2>
        <label className="wish-composer-label" htmlFor="wish-composer-text">
          소원
        </label>
        <div className="wish-composer-memo">
          <textarea
            id="wish-composer-text"
            value={text}
            rows={3}
            autoFocus
            placeholder="실명과 연락처는 쓰지 마세요"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={busy}
          />
        </div>
        <p className={reason === 'TOO_LONG' ? 'wish-composer-count over' : 'wish-composer-count'}>
          {length}/{maxLength}
        </p>
        {message !== null && <p role="alert">{message}</p>}
        <div className="wish-composer-actions">
          <button type="button" onClick={onCancel} disabled={busy}>
            취소
          </button>
          <button type="submit" className="primary" disabled={busy || reason !== null}>
            {action}
          </button>
        </div>
      </form>
    </section>
  );
}
