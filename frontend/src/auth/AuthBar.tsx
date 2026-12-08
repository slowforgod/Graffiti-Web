import type { Me } from './me';
import { LOGIN_URL } from './me';

interface Props {
  me: Me | undefined;
  onLogout: () => void;
}

// Account bar at the top right: the login link, or logout. The nickname is not shown (D-50); others see it on
// the cursor. Drawing tools are in the toolbar, admin tools behind the settings button.
export default function AuthBar({ me, onLogout }: Props) {
  if (me === undefined) {
    return null;
  }
  if (!me.authenticated) {
    return (
      <nav aria-label="계정">
        <a href={LOGIN_URL}>경희대 계정으로 로그인</a>
      </nav>
    );
  }
  return (
    <nav aria-label="계정">
      <button type="button" onClick={onLogout}>
        로그아웃
      </button>
    </nav>
  );
}
