import { useCallback, useEffect, useState } from 'react';
import AdminMenu from './admin/AdminMenu';
import AdminScreen from './admin/AdminScreen';
import { ADMIN_PATH } from './admin/adminApi';
import AuthBar from './auth/AuthBar';
import CanvasScreen from './canvas/CanvasScreen';
import ConsentScreen from './auth/ConsentScreen';
import GuestStart from './auth/GuestStart';
import LoginErrorBanner from './auth/LoginErrorBanner';
import type { Me } from './auth/me';
import { consent, fetchMe, logout, withdraw } from './auth/me';

const LOGIN_ERROR_PARAM = 'loginError';

// Reads ?loginError= once and removes it from the address bar so a reload does not show it again.
function takeLoginError(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get(LOGIN_ERROR_PARAM);
  if (code !== null) {
    url.searchParams.delete(LOGIN_ERROR_PARAM);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  return code;
}

// A failed lookup shows the signed-out bar; the user can still try to log in.
async function loadMe(): Promise<Me> {
  try {
    return await fetchMe();
  } catch {
    return { authenticated: false };
  }
}

export default function App() {
  const [me, setMe] = useState<Me>();
  const [loginError, setLoginError] = useState<string | null>(takeLoginError);
  // Where the canvas puts "공감 많이 받은 낙서", next to the title (D-50).
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  // The profile menu (D-64) and where the canvas puts its "내 낙서" tab in it.
  const [menuOpen, setMenuOpen] = useState(false);
  const [mineSlot, setMineSlot] = useState<HTMLDivElement | null>(null);
  // The "낙서 시작하기" dialog: a visitor becomes a guest before drawing or liking (D-68).
  const [starting, setStarting] = useState(false);

  const refresh = useCallback(async () => {
    setMe(await loadMe());
  }, []);

  useEffect(() => {
    let active = true;
    void loadMe().then((loaded) => {
      if (active) {
        setMe(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      await refresh();
    }
  }, [refresh]);

  // A failed withdrawal throws, so the dialog can say so; on success the bar turns back into the login link.
  const leave = useCallback(async () => {
    await withdraw();
    setMenuOpen(false);
    await refresh();
  }, [refresh]);

  const agree = useCallback(async () => {
    setMe(await consent());
  }, []);

  if (window.location.pathname === ADMIN_PATH) {
    return (
      <main>
        <LoginErrorBanner code={loginError} onClose={() => setLoginError(null)} />
        <AdminScreen me={me} />
      </main>
    );
  }

  return (
    <main>
      <CanvasScreen
        me={me}
        headerSlot={headerSlot}
        mineSlot={mineSlot}
        menuOpen={menuOpen}
        onStart={() => setStarting(true)}
      />
      <header className="app-header">
        <h1>경희대 낙서장</h1>
        <div className="header-slot" ref={setHeaderSlot} />
        <div className="header-right">
          <AdminMenu me={me} />
          <AuthBar
            me={me}
            onLogout={() => void signOut()}
            onWithdraw={leave}
            menuOpen={menuOpen}
            onMenu={setMenuOpen}
            mineSlotRef={setMineSlot}
          />
        </div>
      </header>
      <LoginErrorBanner code={loginError} onClose={() => setLoginError(null)} />
      {starting && me?.authenticated === false && (
        <GuestStart
          siteKey={me.turnstileSiteKey ?? null}
          onStarted={(next) => {
            setMe(next);
            setStarting(false);
          }}
          onCancel={() => setStarting(false)}
        />
      )}
      {me?.authenticated && me.consentRequired && (
        <ConsentScreen onAgree={agree} onCancel={() => void signOut()} />
      )}
    </main>
  );
}
