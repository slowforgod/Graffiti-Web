import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GuestStart from '../auth/GuestStart';
import type { GuestStartCopy } from '../auth/GuestStart';
import type { Me } from '../auth/me';
import { fetchMe, withdraw } from '../auth/me';
import HeightRuler from './HeightRuler';
import KeywordPanel from './KeywordPanel';
import { kstDayTime } from './kst';
import MiniTree from './MiniTree';
import MyWishes from './MyWishes';
import { formatMeters, layoutCards, pxPerCm, treeHeightCm } from './treeLayout';
import TreeView from './TreeView';
import type { Board, MyWish, MyWishes as Mine, Season } from './wishApi';
import { createWish, deleteWish, fetchBoard, fetchMine, fetchSeason, updateWish } from './wishApi';
import WishComposer from './WishComposer';

// Polls that fail in a row before the screen says so (spec §6).
const FAILURES_BEFORE_NOTICE = 3;
const PRIVACY_URL = '/privacy.html';

const WISH_START_COPY: GuestStartCopy = {
  title: '소원 걸기 시작하기',
  intro: '로그인 없이 소원을 걸 수 있어요. 쓴 사람은 다른 사람에게 보이지 않아요.',
  kept: '건 소원 글, 이 브라우저의 접속 쿠키',
  purpose: '소원 트리 운영. 소원 키워드를 나누려고 소원 번호와 글(쓴 사람 정보 없이)을 AI(Anthropic Claude)에 보내요.',
  retention:
    '"이 기기 기록 모두 지우기"를 누를 때까지. 쿠키를 지우거나 30일 동안 오지 않으면 이 브라우저에서 내 소원을 다시 고를 수 없어요(소원은 남아요).',
  note: '실명과 연락처를 쓰지 마세요.',
};

async function loadMe(): Promise<Me> {
  try {
    return await fetchMe();
  } catch {
    return { authenticated: false };
  }
}

type Writing = { mode: 'create' } | { mode: 'edit'; wish: MyWish } | null;

// The tree page (/christmas): the growing tree with everyone's wishes, refreshed every poll interval while the
// tab is visible (W-09), my wishes, the keywords, and the guest start (W-03, W-13).
export default function TreeScreen() {
  const [season, setSeason] = useState<Season | null>(null);
  const [seasonFailed, setSeasonFailed] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const [failures, setFailures] = useState(0);
  const [me, setMe] = useState<Me>();
  const [loadedMine, setMine] = useState<Mine | null>(null);
  const [starting, setStarting] = useState(false);
  const [writing, setWriting] = useState<Writing>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  // Callbacks only: the screen changes when an answer comes, never in the same tick as the effect that asks.
  const loadBoard = useCallback(
    () =>
      fetchBoard().then(
        (next) => {
          setBoard(next);
          setFailures(0);
        },
        () => setFailures((n) => n + 1),
      ),
    [],
  );

  const loadMine = useCallback(
    () =>
      fetchMine().then(setMine, () => {
        // Keeps what is shown; the next action reads it again.
      }),
    [],
  );

  useEffect(() => {
    let active = true;
    fetchSeason().then(
      (s) => active && setSeason(s),
      () => active && setSeasonFailed(true),
    );
    void loadMe().then((m) => active && setMe(m));
    void loadBoard();
    return () => {
      active = false;
    };
  }, [loadBoard]);

  const signedIn = me?.authenticated === true;
  useEffect(() => {
    if (signedIn) {
      void loadMine();
    }
  }, [signedIn, loadMine]);
  // What was loaded for someone who has since left (cleared this browser) is not shown.
  const mine = signedIn ? loadedMine : null;

  const pollMs = season === null ? null : season.pollIntervalSec * 1000;
  useEffect(() => {
    if (pollMs === null) {
      return;
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        void loadBoard();
      }
    }, pollMs);
    return () => clearInterval(timer);
  }, [pollMs, loadBoard]);

  const mineIds = useMemo(
    () => new Set((mine?.wishes ?? []).filter((w) => w.status === 'ACTIVE').map((w) => w.id)),
    [mine],
  );

  // My own changes show at once; other people's come with the next poll (W-09).
  const putOnTree = (wish: MyWish) => {
    if (season === null) {
      return;
    }
    setBoard((b) => {
      const wishes = [...(b?.wishes ?? []).filter((w) => w.id !== wish.id), { id: wish.id, text: wish.text }];
      return { wishes, count: wishes.length, heightCm: treeHeightCm(wishes.length, season.tree) };
    });
  };
  const takeOffTree = (id: string) => {
    if (season === null) {
      return;
    }
    setBoard((b) => {
      const wishes = (b?.wishes ?? []).filter((w) => w.id !== id);
      return { wishes, count: wishes.length, heightCm: treeHeightCm(wishes.length, season.tree) };
    });
  };

  const submit = async (text: string) => {
    if (writing === null) {
      return;
    }
    try {
      const saved = writing.mode === 'create' ? await createWish(text) : await updateWish(writing.wish.id, text);
      putOnTree(saved);
      setMine((m) =>
        m === null
          ? m
          : writing.mode === 'create'
            ? { ...m, used: m.used + 1, wishes: [...m.wishes, saved] }
            : { ...m, wishes: m.wishes.map((w) => (w.id === saved.id ? saved : w)) },
      );
      setWriting(null);
    } finally {
      // The server may have taken it even when the answer was lost (spec §6).
      void loadMine();
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteWish(id);
      takeOffTree(id);
    } finally {
      void loadMine();
    }
  };

  const wipe = async () => {
    await withdraw();
    setMine(null);
    setMe(await loadMe());
    void loadBoard();
  };

  const write = () => {
    if (me?.authenticated) {
      setWriting({ mode: 'create' });
    } else {
      setStarting(true);
    }
  };

  const jump = (cm: number) => {
    const box = scroller.current;
    if (box === null || stage.current === null || season === null || board === null) {
      return;
    }
    const y = stage.current.offsetTop + (board.heightCm - cm) * pxPerCm(season.tree) - box.clientHeight / 2;
    box.scrollTo?.({ top: Math.max(y, 0), behavior: 'smooth' });
  };

  // The highest band can sit up to 30 cm under the top (W-08), so the page opens on the newest cards, not on the
  // empty tip. Once, on the first tree that arrives.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || season === null || board === null) {
      return;
    }
    opened.current = true;
    const highest = Math.max(...layoutCards(board.wishes, season.tree).map((c) => c.bottomCm + c.heightCm));
    if (Number.isFinite(highest)) {
      jump(highest);
    }
  });

  const full = mine !== null && mine.used >= mine.limit;
  const hasActive = mineIds.size > 0;

  return (
    <div className="xmas" ref={scroller}>
      <header className="xmas-header">
        <h1>소원 트리</h1>
        {board !== null && (
          <p className="xmas-height">
            지금 트리 높이 <strong>{formatMeters(board.heightCm)}</strong>
            <span className="xmas-count"> · 소원 {board.count}개</span>
          </p>
        )}
        {season?.phase === 'BEFORE' && <p className="xmas-notice">{kstDayTime(season.opensAt)}에 열려요</p>}
        {season?.phase === 'CLOSED' && <p className="xmas-notice">소원 걸기가 마감됐어요.</p>}
        {seasonFailed && <p className="xmas-notice">트리를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
      </header>
      {failures >= FAILURES_BEFORE_NOTICE && (
        <p className="xmas-banner" role="status">
          새 소원을 불러오지 못하고 있어요
        </p>
      )}
      {season !== null && board !== null && (
        <>
          <div className="xmas-stage" ref={stage}>
            <HeightRuler heightCm={board.heightCm} pxPerCm={pxPerCm(season.tree)} />
            <TreeView wishes={board.wishes} heightCm={board.heightCm} tree={season.tree} mineIds={mineIds} />
            <MiniTree heightCm={board.heightCm} onJump={jump} />
          </div>
        </>
      )}
      <div className="xmas-panels">
        <KeywordPanel unlocked={hasActive} />
        {mine !== null && season !== null && (
          <MyWishes
            mine={mine}
            phase={season.phase}
            guest={me?.authenticated === true && me.guest === true}
            onEdit={(wish) => setWriting({ mode: 'edit', wish })}
            onDelete={remove}
            onWipe={wipe}
          />
        )}
        <footer className="xmas-footer">
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
            개인정보 처리방침
          </a>
        </footer>
      </div>
      {season?.phase === 'OPEN' && (
        <div className="xmas-write">
          {full && <p className="xmas-write-note">소원은 {mine.limit}개까지 걸 수 있어요.</p>}
          <button type="button" className="primary" onClick={write} disabled={me === undefined || full}>
            소원 걸기
          </button>
        </div>
      )}
      {starting && me?.authenticated === false && (
        <GuestStart
          copy={WISH_START_COPY}
          siteKey={me.turnstileSiteKey ?? null}
          onStarted={(next) => {
            setMe(next);
            setStarting(false);
            setWriting({ mode: 'create' });
          }}
          onCancel={() => setStarting(false)}
        />
      )}
      {writing !== null && season !== null && (
        <WishComposer
          key={writing.mode === 'edit' ? writing.wish.id : 'new'}
          mode={writing.mode}
          initialText={writing.mode === 'edit' ? writing.wish.text : ''}
          maxLength={season.maxLength}
          onSubmit={submit}
          onCancel={() => setWriting(null)}
        />
      )}
    </div>
  );
}
