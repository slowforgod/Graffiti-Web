import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { asOfLabel } from './admin/wishAdminApi';
import type { KeywordReport } from './wishApi';
import { fetchKeywords } from './wishApi';

interface Props {
  // Whether I have a wish on the tree; the server checks again (W-10).
  unlocked: boolean;
}

const LOCKED = '소원을 걸면 모두의 소원 키워드를 볼 수 있어요';

type State = { kind: 'locked' } | { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; report: KeywordReport | null };

// What everyone wishes for, as counted by the last uploaded keyword result (W-10).
export default function KeywordPanel({ unlocked }: Props) {
  const [loaded, setState] = useState<State>({ kind: 'loading' });
  const state: State = unlocked ? loaded : { kind: 'locked' };

  useEffect(() => {
    if (!unlocked) {
      return;
    }
    let active = true;
    fetchKeywords().then(
      ({ report }) => active && setState({ kind: 'ready', report }),
      (e: unknown) =>
        active &&
        setState(e instanceof ApiError && (e.code === 'WISH_KEYWORDS_LOCKED' || e.status === 401) ? { kind: 'locked' } : { kind: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, [unlocked]);

  const max = state.kind === 'ready' && state.report !== null ? Math.max(...state.report.keywords.map((k) => k.count)) : 1;
  return (
    <section className="keyword-panel" aria-labelledby="keyword-title">
      <h2 id="keyword-title">모두의 소원 키워드</h2>
      {state.kind === 'locked' && <p className="keyword-locked">{LOCKED}</p>}
      {state.kind === 'loading' && <p>불러오는 중…</p>}
      {state.kind === 'failed' && <p>키워드를 불러오지 못했어요.</p>}
      {state.kind === 'ready' && state.report === null && <p>아직 모인 키워드가 없어요.</p>}
      {state.kind === 'ready' && state.report !== null && (
        <>
          <p className="keyword-as-of">{asOfLabel(state.report.asOf)}</p>
          <ul className="keyword-list">
            {state.report.keywords.map((k) => (
              <li key={k.keyword}>
                <span className="keyword-name">{k.keyword}</span>
                <span className="keyword-bar" style={{ width: `${(k.count / max) * 100}%` }} aria-hidden="true" />
                <span className="keyword-count">{k.count}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
