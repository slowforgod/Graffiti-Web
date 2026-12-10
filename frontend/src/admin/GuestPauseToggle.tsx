import { useEffect, useState } from 'react';
import { fetchGuestPause, setGuestPause } from './adminApi';

// One button on the admin screen: stop new guests during an attack, start again after (D-68). The server
// forgets the pause when it restarts.
export default function GuestPauseToggle() {
  const [paused, setPaused] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchGuestPause().then(
      (p) => active && setPaused(p.paused),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);

  if (paused === null) {
    return failed ? <span role="alert">새 게스트 상태를 불러오지 못했어요.</span> : null;
  }

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setPaused((await setGuestPause(!paused)).paused);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="guest-pause">
      {paused ? '새 게스트 멈춤' : '새 게스트 받는 중'}{' '}
      <button type="button" onClick={() => void toggle()} disabled={busy}>
        {paused ? '다시 받기' : '일시 중지'}
      </button>
      {failed && <span role="alert"> 바꾸지 못했어요.</span>}
    </span>
  );
}
