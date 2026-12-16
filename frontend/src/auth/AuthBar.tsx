import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ICONS } from '../ui/icons';
import type { Me } from './me';

interface Props {
  me: Me | undefined;
  onLogout: () => void;
  onWithdraw: () => Promise<void>;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  // The canvas puts the "내 낙서" tab here (D-64); absent while the menu is closed.
  mineSlotRef: (element: HTMLDivElement | null) => void;
}

// Account at the top right: the profile picture (D-64), shown once someone is a guest or an admin. Nothing before
// that: there is no login for others (D-68). It opens a menu, top to bottom 내 낙서 (a tab that unfolds), then for a
// guest "이 기기 기록 모두 지우기", for an admin's Google account 로그아웃 and 탈퇴 (D-63). The nickname is not shown
// (D-50). The menu and the confirmation go to the body, above the header's stacking context, like the dialogs.
export default function AuthBar({ me, onLogout, onWithdraw, menuOpen, onMenu, mineSlotRef }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (me === undefined) {
    return null;
  }
  if (!me.authenticated) {
    return null;
  }
  const guest = me.guest === true;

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
            {!guest && (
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
            )}
            <button type="button" className="profile-menu-item" onClick={() => setConfirming(true)}>
              {guest ? '이 기기 기록 모두 지우기' : '탈퇴'}
            </button>
          </nav>,
          document.body,
        )}
      {confirming &&
        createPortal(
          <section className="withdraw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="withdraw-title">
            <h2 id="withdraw-title">{guest ? '이 기기 기록을 모두 지울까요?' : '탈퇴하시겠어요?'}</h2>
            <p>
              {guest
                ? '이 브라우저에서 그린 낙서, 누른 좋아요, 건 소원이 모두 지워지고 되돌릴 수 없어요.'
                : '작성한 낙서와 좋아요가 모두 지워지고 되돌릴 수 없어요.'}
            </p>
            {failed && (
              <p role="alert">{guest ? '지우지 못했어요. 다시 시도해 주세요.' : '탈퇴하지 못했어요. 다시 시도해 주세요.'}</p>
            )}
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
