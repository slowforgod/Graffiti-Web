import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import type { Me } from '../../auth/me';
import { fetchMe, LOGIN_URL } from '../../auth/me';
import KeywordUpload from './KeywordUpload';
import type { AdminWish, WishAction } from './wishAdminApi';
import { EXPORT_URL, fetchAdminWishes, fetchWishActions, hideWish, kstTime, restoreWish } from './wishAdminApi';
import './wishAdmin.css';

const ERRORS: Record<string, string> = {
  STATE_CONFLICT: '이미 다른 처리가 끝났어요. 목록을 새로 읽었어요.',
  NOT_FOUND: '없는 소원이에요. 목록을 새로 읽었어요.',
};

function message(e: unknown): string {
  if (e instanceof ApiError) {
    return ERRORS[e.code] ?? (e.message || '처리하지 못했어요.');
  }
  return '처리하지 못했어요.';
}

const ACTION_LABEL: Record<WishAction['action'], string> = { HIDE: '숨김', RESTORE: '복구' };

function History({ id, version }: { id: string; version: number }) {
  const [actions, setActions] = useState<WishAction[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWishActions(id).then(
      (list) => active && (setActions(list), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [id, version]);

  if (failed) {
    return <p role="alert">기록을 불러오지 못했어요.</p>;
  }
  if (!actions) {
    return <p>불러오는 중…</p>;
  }
  if (actions.length === 0) {
    return <p className="wish-admin-muted">기록이 없어요.</p>;
  }
  return (
    <ol className="wish-admin-history" aria-label={`소원 ${id} 기록`}>
      {actions.map((a, i) => (
        <li key={i}>
          <strong>{ACTION_LABEL[a.action] ?? a.action}</strong> <time dateTime={a.at}>{kstTime(a.at)}</time>{' '}
          <span className="wish-admin-muted">{a.actor ?? '지워진 관리자'}</span>
        </li>
      ))}
    </ol>
  );
}

// /christmas/admin (W-11): the wish list (last changed first, text search, 수정됨), hide and restore with
// their history, the export download and the keyword upload. One line per wish, made for a phone.
export default function WishAdminScreen() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState({ q: '', page: 0 });
  const [list, setList] = useState<{ wishes: AdminWish[]; total: number; size: number }>({
    wishes: [],
    total: 0,
    size: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Bumped to read the list and the open histories again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    fetchMe().then(
      (m) => active && setMe(m),
      () => active && setMe(null),
    );
    return () => {
      active = false;
    };
  }, []);

  const isAdmin = me?.authenticated === true && me.role === 'ADMIN';

  useEffect(() => {
    if (!isAdmin) {
      return;
    }
    let active = true;
    fetchAdminWishes(search.q, search.page).then(
      (page) => active && setList({ wishes: page.wishes, total: page.total, size: page.size }),
      (e: unknown) => active && setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [isAdmin, search, version]);

  const act = useCallback(async (wish: AdminWish) => {
    setBusy(wish.id);
    setError(null);
    try {
      await (wish.status === 'ACTIVE' ? hideWish(wish.id) : restoreWish(wish.id));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
      setVersion((v) => v + 1);
    }
  }, []);

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  if (me === undefined) {
    return <p className="wish-admin">불러오는 중…</p>;
  }
  if (!isAdmin) {
    return (
      <section className="wish-admin">
        <h1>소원 관리자</h1>
        {me?.authenticated && <p role="alert">관리자만 볼 수 있어요.</p>}
        {/* Login always comes back to /admin (W-11); the same session then works here too. */}
        <p>
          <a href={LOGIN_URL}>관리자 로그인 (구글 계정)</a>
        </p>
        <p>로그인 후 이 주소로 다시 오세요</p>
        {me === null && <p role="alert">로그인 상태를 확인하지 못했어요.</p>}
      </section>
    );
  }

  const lastPage = list.size > 0 ? Math.max(0, Math.ceil(list.total / list.size) - 1) : 0;

  return (
    <section className="wish-admin">
      <header className="wish-admin-header">
        <h1>소원 관리자</h1>
        <a href="/christmas">트리로</a>
      </header>

      <section className="wish-admin-export" aria-label="소원 내려받기">
        <a className="wish-admin-button" href={EXPORT_URL} download>
          걸린 소원 내려받기
        </a>
      </section>

      <KeywordUpload />

      <h2>소원 목록</h2>
      <form
        className="wish-admin-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch({ q: query.trim(), page: 0 });
        }}
      >
        <input type="search" aria-label="글 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit">검색</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <p className="wish-admin-muted">{list.total}개</p>
      <ul className="wish-admin-list" aria-label="소원 목록">
        {list.wishes.map((w) => (
          <li key={w.id} className={w.status === 'HIDDEN' ? 'wish-admin-row is-hidden' : 'wish-admin-row'}>
            <div className="wish-admin-line">
              <span className="wish-admin-text" data-testid="wish-text">
                {w.text}
              </span>
              {w.status === 'HIDDEN' && <span className="wish-admin-badge is-hidden">숨김</span>}
              {w.edited && <span className="wish-admin-badge">수정됨</span>}
            </div>
            <div className="wish-admin-line wish-admin-meta">
              <span className="wish-admin-muted">
                #{w.id} · <time dateTime={w.updatedAt}>{kstTime(w.updatedAt)}</time>
              </span>
              <span className="wish-admin-actions">
                <button type="button" aria-expanded={open.has(w.id)} onClick={() => toggle(w.id)}>
                  기록
                </button>
                <button type="button" disabled={busy !== null} onClick={() => void act(w)}>
                  {w.status === 'ACTIVE' ? '숨기기' : '복구'}
                </button>
              </span>
            </div>
            {open.has(w.id) && <History id={w.id} version={version} />}
          </li>
        ))}
      </ul>
      <nav className="wish-admin-pages" aria-label="쪽">
        <button
          type="button"
          disabled={search.page <= 0}
          onClick={() => setSearch((s) => ({ ...s, page: s.page - 1 }))}
        >
          이전
        </button>
        <span className="wish-admin-muted">
          {search.page + 1} / {lastPage + 1}
        </span>
        <button
          type="button"
          disabled={search.page >= lastPage}
          onClick={() => setSearch((s) => ({ ...s, page: s.page + 1 }))}
        >
          다음
        </button>
      </nav>
    </section>
  );
}
