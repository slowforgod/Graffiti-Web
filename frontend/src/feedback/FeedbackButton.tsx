import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../api/client';
import { OTHER_MAX_LENGTH, WHY_NO_DOODLE, sendFeedback } from './feedbackApi';

// One question for now; more can be added to QUESTIONS and shown here.
const QUESTION = WHY_NO_DOODLE;

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; message: string };

function failure(e: unknown): string {
  if (e instanceof ApiError && e.code === 'RATE_LIMITED') {
    return '잠시 뒤에 다시 보내 주세요.';
  }
  if (e instanceof ApiError && e.code === 'CSRF_INVALID') {
    return e.message;
  }
  return '보내지 못했어요. 다시 시도해 주세요.';
}

// On a phone the toolbar takes the whole bottom edge and its height changes as it wraps, so the button sits
// above it: the toolbar's height goes into --toolbar-height for app.css.
function useToolbarHeight() {
  useEffect(() => {
    const toolbar = document.querySelector<HTMLElement>('.toolbar');
    if (!toolbar || typeof ResizeObserver === 'undefined') {
      return;
    }
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--toolbar-height', `${toolbar.offsetHeight}px`));
    observer.observe(toolbar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--toolbar-height');
    };
  }, []);
}

// "피드백 to 기획자" (17-feedback, D-66): a button at the bottom left that opens a short survey. Anyone may answer,
// signed in or not. Several choices may be ticked; "다른 의견" opens a box for the sender's own words.
export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [words, setWords] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const titleId = useId();
  useToolbarHeight();

  // Closing keeps what was ticked and typed, but not the thanks or the error.
  const close = () => {
    setOpen(false);
    setStatus((s) => (s.kind === 'sending' ? s : { kind: 'idle' }));
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setStatus((s) => (s.kind === 'sending' ? s : { kind: 'idle' }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const otherChoice = QUESTION.choices.find((c) => c.takesWords);
  const wantsWords = otherChoice !== undefined && picked.has(otherChoice.id);
  const ready = picked.size > 0 && (!wantsWords || words.trim() !== '') && status.kind !== 'sending';

  const toggle = (id: string) => {
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const submit = async () => {
    setStatus({ kind: 'sending' });
    try {
      await sendFeedback({
        question: QUESTION.id,
        // In the order shown, like the server keeps them.
        choices: QUESTION.choices.filter((c) => picked.has(c.id)).map((c) => c.id),
        ...(wantsWords ? { other: words.trim() } : {}),
      });
      setPicked(new Set());
      setWords('');
      setStatus({ kind: 'sent' });
    } catch (e) {
      setStatus({ kind: 'failed', message: failure(e) });
    }
  };

  return (
    <>
      <button type="button" className="feedback-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        피드백 to 기획자
      </button>
      {open &&
        createPortal(
          <section className="feedback-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            {status.kind === 'sent' ? (
              <>
                <h2 id={titleId}>의견 고마워요!</h2>
                <p>보내 주신 의견은 더 나은 낙서장을 만드는 데 쓸게요.</p>
                <button type="button" onClick={close}>
                  닫기
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ready) {
                    void submit();
                  }
                }}
              >
                <h2 id={titleId}>피드백 to 기획자</h2>
                <fieldset>
                  <legend>{QUESTION.title}</legend>
                  <p className="feedback-hint">여러 개 고를 수 있어요. 누가 보냈는지는 저장하지 않아요.</p>
                  {QUESTION.choices.map((c) => (
                    <label key={c.id} className="feedback-choice">
                      <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                      {c.label}
                    </label>
                  ))}
                  {wantsWords && (
                    <>
                      <textarea
                        className="feedback-words"
                        aria-label="다른 의견"
                        placeholder="자유롭게 적어 주세요."
                        maxLength={OTHER_MAX_LENGTH}
                        rows={4}
                        value={words}
                        onChange={(e) => setWords(e.target.value)}
                        autoFocus
                      />
                      <p className="feedback-count">
                        {words.length}/{OTHER_MAX_LENGTH}
                      </p>
                    </>
                  )}
                </fieldset>
                {status.kind === 'failed' && <p role="alert">{status.message}</p>}
                <div className="feedback-actions">
                  <button type="submit" disabled={!ready}>
                    {status.kind === 'sending' ? '보내는 중…' : '보내기'}
                  </button>
                  <button type="button" onClick={close}>
                    닫기
                  </button>
                </div>
              </form>
            )}
          </section>,
          document.body,
        )}
    </>
  );
}
