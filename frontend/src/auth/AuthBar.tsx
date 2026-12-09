import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ICONS } from '../ui/icons';
import type { Me } from './me';
import { LOGIN_URL } from './me';

interface Props {
  me: Me | undefined;
  onLogout: () => void;
  onWithdraw: () => Promise<void>;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  // The canvas puts the "내 낙서" tab here (D-64); absent while the menu is closed.
  mineSlotRef: (element: HTMLDivElement | null) => void;
}

// Account at the top right: the login link, or the profile picture (D-64). It opens a menu, top to bottom
// 내 낙서 (a tab that unfolds), 로그아웃, 탈퇴 (D-63). The nickname is not shown (D-50). The menu and the
// withdrawal dialog go to the body, above the header's stacking context, like the consent dialog.
export default function AuthBar({ me, onLogout, onWithdraw, menuOpen, onMenu, mineSlotRef }: Props) {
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
    <>
      <button
        type="button"
        className="icon-button profile-button"
        aria-label="내 정보"
        title="내 정보"
        aria-expanded={menuOpen}
        onClick={() => onMenu(!menuOpen)}
      >
        <img src={ICONS.profile} alt="" />
      </button>
      {menuOpen &&
        createPortal(
          <nav className="profile-menu" aria-label="계정">
            <div ref={mineSlotRef} />
            <button
              type="button"
              className="profile-menu-item"
              onClick={() => {
                onMenu(false);
                onLogout();
              }}
            >
              로그아웃
            </button>
            <button type="button" className="profile-menu-item" onClick={() => setConfirming(true)}>
              탈퇴
            </button>
          </nav>,
          document.body,
        )}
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
    </>
  );
}
