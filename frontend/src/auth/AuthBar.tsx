import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Me } from './me';
import { LOGIN_URL } from './me';

interface Props {
  me: Me | undefined;
  onLogout: () => void;
  onWithdraw: () => Promise<void>;
}

// Account bar at the top right: the login link, or logout and withdrawal. The nickname is not shown (D-50); others
// see it on the cursor. Drawing tools are in the toolbar, admin tools behind the settings button. The withdrawal
// dialog goes to the body, above the header's stacking context, like the consent dialog.
export default function AuthBar({ me, onLogout, onWithdraw }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (me === undefined) {
    return null;
  }
  if (!me.authenticated) {
    return (
      <nav aria-label="계정">
        <a href={LOGIN_URL}>구글 계정으로 로그인</a>
      </nav>
    );
  }

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onWithdraw();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <nav aria-label="계정">
      <button type="button" onClick={onLogout}>
        로그아웃
      </button>{' '}
      <button type="button" onClick={() => setConfirming(true)}>
        탈퇴
      </button>
      {confirming &&
        createPortal(
          <section className="withdraw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="withdraw-title">
            <h2 id="withdraw-title">탈퇴하시겠어요?</h2>
            <p>작성한 낙서와 좋아요가 모두 지워지고 되돌릴 수 없어요.</p>
            {failed && <p role="alert">탈퇴하지 못했어요. 다시 시도해 주세요.</p>}
            <button type="button" onClick={() => void confirm()} disabled={busy}>
              예
            </button>{' '}
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                setFailed(false);
              }}
              disabled={busy}
            >
              아니요
            </button>
          </section>,
          document.body,
        )}
    </nav>
  );
}
