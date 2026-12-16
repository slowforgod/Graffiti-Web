import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import type { Me } from './me';
import { becomeGuest } from './me';
import { renderTurnstile } from './turnstile';

// The words of the dialog; the board's are the default. The wish tree passes its own (W-13).
export interface GuestStartCopy {
  title: string;
  intro: string;
  kept: string;
  purpose: string;
  retention: string;
  // An extra line under the list, such as a warning about what not to write.
  note?: string;
}

const BOARD_COPY: GuestStartCopy = {
  title: '낙서 시작하기',
  intro: '로그인 없이 그릴 수 있어요. 작성자는 다른 사람에게 보이지 않아요.',
  kept: '그린 낙서, 누른 좋아요, 이 브라우저의 접속 쿠키',
  purpose: '낙서장 운영, 부적절한 낙서 검사와 삭제',
  retention:
    '"이 기기 기록 모두 지우기"를 누를 때까지. 쿠키를 지우거나 30일 동안 오지 않으면 이 브라우저에서 내 낙서를 다시 고를 수 없어요(낙서는 남아요).',
};

interface Props {
  copy?: GuestStartCopy;
  // Null: the server checks no Turnstile token (local development), so no widget is shown.
  siteKey: string | null;
  onStarted: (me: Me) => void;
  onCancel: () => void;
}

const PRIVACY_URL = '/privacy.html';

const ERRORS: Record<string, string> = {
  TURNSTILE_FAILED: '확인에 실패했어요. 다시 시도해 주세요.',
  TURNSTILE_UNAVAILABLE: '지금은 시작할 수 없어요. 잠시 후 다시 시도해 주세요.',
  GUEST_PAUSED: '지금은 새로 시작할 수 없어요. 잠시 후 다시 시도해 주세요.',
  RATE_LIMITED: '지금 시작하는 사람이 많아요. 잠시 후 다시 시도해 주세요.',
};

// The first time someone draws or likes, they become a guest (D-68): what is kept and for how long, the
// Turnstile check, and "시작하기", which is the agreement (18-anonymous §5.1). No login.
export default function GuestStart({ copy = BOARD_COPY, siteKey, onStarted, onCancel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState<string | null>(null);
  const [widgetFailed, setWidgetFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped to show a fresh widget: a token is good for one try only.
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (siteKey === null || box.current === null) {
      return;
    }
    setToken(null);
    setWidgetFailed(false);
    return renderTurnstile(box.current, siteKey, { onToken: setToken, onError: () => setWidgetFailed(true) });
  }, [siteKey, round]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      onStarted(await becomeGuest(token));
    } catch (e) {
      setError(e instanceof ApiError ? (ERRORS[e.code] ?? e.message) : '시작하지 못했어요. 다시 시도해 주세요.');
      setRound((r) => r + 1);
      setBusy(false);
    }
  };

  const ready = siteKey === null || token !== null;
  return (
    <section className="consent-screen" role="dialog" aria-modal="true" aria-labelledby="guest-start-title">
      <h2 id="guest-start-title">{copy.title}</h2>
      <p>{copy.intro}</p>
      <dl>
        <dt>남는 것</dt>
        <dd>{copy.kept}</dd>
        <dt>이용 목적</dt>
        <dd>{copy.purpose}</dd>
        <dt>보관 기간</dt>
        <dd>{copy.retention}</dd>
      </dl>
      {copy.note !== undefined && <p>{copy.note}</p>}
      <p className="consent-policy">
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          개인정보 처리방침
        </a>
      </p>
      {siteKey !== null && <div ref={box} className="turnstile-box" />}
      {widgetFailed && <p role="alert">확인 창을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => void start()} disabled={busy || !ready}>
        시작하기
      </button>{' '}
      <button type="button" onClick={onCancel} disabled={busy}>
        취소
      </button>
    </section>
  );
}
