import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../api/client';
import type { FeedbackAnswer, FeedbackQuestion } from './feedbackApi';
import { OTHER_MAX_LENGTH, QUESTIONS, sendFeedback } from './feedbackApi';

// What is ticked and typed, per question id.
type Picks = Record<string, Set<string>>;
type Words = Record<string, string>;

function wordsChoice(q: FeedbackQuestion): string | undefined {
  return q.choices.find((c) => c.takesWords)?.id;
}

function wantsWords(q: FeedbackQuestion, picks: Picks): boolean {
  const id = wordsChoice(q);
  return id !== undefined && (picks[q.id]?.has(id) ?? false);
}

// The answered questions, in the order shown, with their choices in the order shown (as the server keeps them).
function answers(picks: Picks, words: Words): FeedbackAnswer[] {
  return QUESTIONS.filter((q) => (picks[q.id]?.size ?? 0) > 0).map((q) => ({
    question: q.id,
    choices: q.choices.filter((c) => picks[q.id]?.has(c.id)).map((c) => c.id),
    ...(wantsWords(q, picks) ? { other: (words[q.id] ?? '').trim() } : {}),
  }));
}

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
// signed in or not. Several choices may be ticked in each question, a question may be left blank, and a choice
// that takes words ("다른 의견", "직접 입력") opens a box for the sender's own words.
export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<Picks>({});
  const [words, setWords] = useState<Words>({});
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

  const answered = answers(picks, words);
  const ready =
    answered.length > 0 && answered.every((a) => a.other === undefined || a.other !== '') && status.kind !== 'sending';

  const toggle = (question: string, id: string) => {
    setPicks((now) => {
      const next = new Set(now[question]);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { ...now, [question]: next };
    });
  };

  const submit = async () => {
    setStatus({ kind: 'sending' });
    try {
      await sendFeedback(answered);
      setPicks({});
      setWords({});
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
                <p className="feedback-hint">
                  여러 개 고를 수 있고, 답하고 싶은 질문만 답해도 돼요. 누가 보냈는지는 저장하지 않아요.
                </p>
                {QUESTIONS.map((q, i) => (
                  <fieldset key={q.id}>
                    <legend>
                      {i + 1}. {q.title}
                    </legend>
                    {q.choices.map((c) => (
                      <label key={c.id} className="feedback-choice">
                        <input
                          type="checkbox"
                          checked={picks[q.id]?.has(c.id) ?? false}
                          onChange={() => toggle(q.id, c.id)}
                        />
                        {c.label}
                      </label>
                    ))}
                    {wantsWords(q, picks) && (
                      <>
                        <textarea
                          className="feedback-words"
                          aria-label={`${i + 1}번 ${q.choices.find((c) => c.takesWords)?.label ?? ''}`}
                          placeholder="자유롭게 적어 주세요."
                          maxLength={OTHER_MAX_LENGTH}
                          rows={3}
                          value={words[q.id] ?? ''}
                          onChange={(e) => {
                            const value = e.target.value;
                            setWords((now) => ({ ...now, [q.id]: value }));
                          }}
                          autoFocus
                        />
                        <p className="feedback-count">
                          {(words[q.id] ?? '').length}/{OTHER_MAX_LENGTH}
                        </p>
                      </>
                    )}
                  </fieldset>
                ))}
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
