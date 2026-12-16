import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TreeScreen from './TreeScreen';

type Handler = (init: RequestInit | undefined) => Response | Promise<Response>;

const reply = (body: unknown, status = 200) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

const SEASON = {
  phase: 'OPEN',
  opensAt: '2026-12-16T21:00:00Z',
  closesAt: '2026-12-31T15:00:00Z',
  now: '2026-12-20T03:12:45Z',
  rootRedirect: true,
  maxLength: 50,
  maxPerGuest: 3,
  pollIntervalSec: 10,
  tree: { baseHeightCm: 100, stepCm: 10, cardsPerStep: 5 },
};
const VISITOR = { authenticated: false, turnstileSiteKey: null };
const GUEST = {
  authenticated: true,
  id: '7',
  nickname: 'g',
  cursorColor: '#000',
  role: 'USER',
  consentRequired: false,
  banned: false,
  cooldownEndsAt: null,
  guest: true,
};
const board = (n: number) => ({
  heightCm: 100 + 10 * Math.floor(n / 5),
  count: n,
  wishes: Array.from({ length: n }, (_, i) => ({ id: String(i + 1), text: `소원 ${i + 1}` })),
});
const NO_WISHES = { limit: 3, used: 0, wishes: [] };

let routes: Map<string, Handler[]>;
const fetchMock = vi.fn<typeof fetch>();

// Each "METHOD path" answers with its handlers in order; the last one repeats.
function route(key: string, ...handlers: (Handler | Response | object)[]) {
  routes.set(
    key,
    handlers.map((h) => (typeof h === 'function' ? (h as Handler) : h instanceof Response ? () => h.clone() : () => reply(h))),
  );
}

function calls(key: string) {
  return fetchMock.mock.calls.filter(([url, init]) => `${(init?.method ?? 'GET').toUpperCase()} ${String(url)}` === key);
}

beforeEach(() => {
  routes = new Map();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    const key = `${(init?.method ?? 'GET').toUpperCase()} ${String(url)}`;
    const handlers = routes.get(key);
    if (!handlers || handlers.length === 0) {
      throw new Error(`unexpected ${key}`);
    }
    const handler = handlers.length > 1 ? handlers.shift()! : handlers[0]!;
    return handler(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  route('GET /api/wishes/season', SEASON);
  route('GET /api/wishes', board(5));
  route('GET /api/me', VISITOR);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
});

describe('TreeScreen', () => {
  it('shows the tree, its height in metres, and no link to the graffiti board (AC-6, AC-14)', async () => {
    render(<TreeScreen />);
    expect(await screen.findAllByRole('button', { name: '소원 보기' })).toHaveLength(5);
    expect(screen.getByText('1.1m', { selector: 'strong' })).toBeInTheDocument();
    const hrefs = screen.queryAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/privacy.html']);
    expect(screen.getByRole('button', { name: '소원 걸기' })).toBeInTheDocument();
  });

  it('before opening says when it opens and offers no way to write (AC-30)', async () => {
    route('GET /api/wishes/season', { ...SEASON, phase: 'BEFORE', now: '2026-12-16T20:00:00Z' });
    route('GET /api/wishes', board(0));
    render(<TreeScreen />);
    expect(await screen.findByText('12월 17일 오전 6시에 열려요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '소원 걸기' })).not.toBeInTheDocument();
  });

  it('after closing says so and offers no way to write (W-12)', async () => {
    route('GET /api/wishes/season', { ...SEASON, phase: 'CLOSED' });
    render(<TreeScreen />);
    expect(await screen.findByText('소원 걸기가 마감됐어요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '소원 걸기' })).not.toBeInTheDocument();
  });

  it('asks a visitor to start as a guest with the wish wording, then lets them write (AC-45)', async () => {
    route('POST /api/guest', GUEST);
    route('GET /api/wishes/mine', NO_WISHES);
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '소원 걸기' }));

    const dialog = screen.getByRole('dialog', { name: '소원 걸기 시작하기' });
    expect(dialog).toHaveTextContent('소원 글');
    expect(dialog).toHaveTextContent('Anthropic');
    expect(dialog).toHaveTextContent('실명과 연락처를 쓰지 마세요');
    expect(within(dialog).getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy.html');
    await userEvent.click(within(dialog).getByRole('button', { name: '시작하기' }));

    expect(await screen.findByRole('textbox', { name: '소원' })).toBeInTheDocument();
    expect(calls('POST /api/guest')).toHaveLength(1);
  });

  it('highlights my new card as soon as the server answers, before the next refresh (AC-17)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', NO_WISHES, {
      limit: 3,
      used: 1,
      wishes: [{ id: '10', text: '가족 모두 건강하기', status: 'ACTIVE' }],
    });
    route('POST /api/wishes', reply({ id: '10', text: '가족 모두 건강하기', status: 'ACTIVE' }, 201));
    route('GET /api/wishes', board(9));
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '소원 걸기' }));
    await userEvent.type(screen.getByRole('textbox', { name: '소원' }), '가족 모두 건강하기{Enter}');

    await userEvent.click(await screen.findByRole('button', { name: '내 소원 보기' }));
    expect(screen.getByRole('article', { name: '내 소원' })).toHaveTextContent('가족 모두 건강하기');
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(calls('GET /api/wishes')).toHaveLength(1);
    expect(screen.getByText('1.2m', { selector: 'strong' })).toBeInTheDocument();
    expect(calls('POST /api/wishes')[0]![1]).toMatchObject({ body: JSON.stringify({ text: '가족 모두 건강하기' }) });
    await waitFor(() => expect(calls('GET /api/wishes/mine')).toHaveLength(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reads the mine list again when the answer to a new wish never came (spec §6)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', NO_WISHES);
    route('POST /api/wishes', () => Promise.reject(new TypeError('Failed to fetch')));
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '소원 걸기' }));
    await userEvent.type(screen.getByRole('textbox', { name: '소원' }), '취직{Enter}');
    expect(await screen.findByText('걸지 못했어요. 다시 시도해 주세요.')).toBeInTheDocument();
    await waitFor(() => expect(calls('GET /api/wishes/mine')).toHaveLength(2));
  });

  it('hangs a tag, not the text, and shows the wish on a note when the tag is pressed (현 2026-12-17)', async () => {
    route('GET /api/wishes', { heightCm: 100, count: 1, wishes: [{ id: '1', text: '취직하기' }] });
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '소원 보기' }));
    expect(screen.getByRole('dialog', { name: '소원' })).toHaveTextContent('취직하기');
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '소원' })).not.toBeInTheDocument();
    expect(screen.queryByText('취직하기')).not.toBeInTheDocument();
  });

  it('reads other people\'s cards every 10 seconds while the tab is visible, and says so after 3 failures (W-09)', async () => {
    vi.useFakeTimers();
    route('GET /api/wishes', board(5), board(6), () => reply({}, 500));
    render(<TreeScreen />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getAllByRole('button', { name: '소원 보기' })).toHaveLength(5);

    await act(() => vi.advanceTimersByTimeAsync(9999));
    expect(calls('GET /api/wishes')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(calls('GET /api/wishes')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '소원 보기' })).toHaveLength(6);
    expect(calls('GET /api/wishes')[1]![1]).toMatchObject({ cache: 'no-cache' });

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    await act(() => vi.advanceTimersByTimeAsync(30000));
    expect(calls('GET /api/wishes')).toHaveLength(2);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });

    await act(() => vi.advanceTimersByTimeAsync(20000));
    expect(screen.queryByText('새 소원을 불러오지 못하고 있어요')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '소원 보기' })).toHaveLength(6);
    await act(() => vi.advanceTimersByTimeAsync(10000));
    expect(screen.getByText('새 소원을 불러오지 못하고 있어요')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '소원 보기' })).toHaveLength(6);
  });

  it('keeps keywords locked until I have a wish on the tree (AC-38)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', { limit: 3, used: 1, wishes: [{ id: '3', text: '숨김', status: 'HIDDEN' }] });
    render(<TreeScreen />);
    expect(await screen.findByText('숨겨진 소원')).toBeInTheDocument();
    expect(screen.getByText('소원을 걸면 모두의 소원 키워드를 볼 수 있어요')).toBeInTheDocument();
    expect(calls('GET /api/wishes/keywords')).toHaveLength(0);
  });

  it('shows keywords to someone with a wish on the tree (AC-39)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', { limit: 3, used: 1, wishes: [{ id: '3', text: '소원 3', status: 'ACTIVE' }] });
    route('GET /api/wishes/keywords', {
      report: { asOf: '2026-12-19T15:00:00Z', total: 5, keywords: [{ keyword: '취업', count: 2 }] },
    });
    render(<TreeScreen />);
    expect(await screen.findByText('12월 20일 기준')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '내 소원 보기' }));
    expect(screen.getByRole('article', { name: '내 소원' })).toHaveTextContent('소원 3');
  });

  it('turns the button off when all wishes are used (W-05)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', {
      limit: 3,
      used: 3,
      wishes: ['1', '2', '3'].map((id) => ({ id, text: `소원 ${id}`, status: 'ACTIVE' })),
    });
    route('GET /api/wishes/keywords', { report: null });
    render(<TreeScreen />);
    await waitFor(() => expect(screen.getByRole('button', { name: '소원 걸기' })).toBeDisabled());
    expect(screen.getByText('소원은 3개까지 걸 수 있어요.')).toBeInTheDocument();
  });

  it('deletes my wish and takes it off the tree at once (AC-15)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', { limit: 3, used: 1, wishes: [{ id: '5', text: '소원 5', status: 'ACTIVE' }] }, NO_WISHES);
    route('GET /api/wishes/keywords', { report: null });
    route('DELETE /api/wishes/5', reply(undefined, 204));
    render(<TreeScreen />);
    expect(await screen.findByText('1.1m', { selector: 'strong' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: '지우기' }));
    await userEvent.click(screen.getByRole('button', { name: '예' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '내 소원 보기' })).not.toBeInTheDocument());
    expect(screen.getByText('1.0m', { selector: 'strong' })).toBeInTheDocument();
  });

  it('edits my wish in place (W-09)', async () => {
    route('GET /api/me', GUEST);
    route('GET /api/wishes/mine', { limit: 3, used: 1, wishes: [{ id: '5', text: '소원 5', status: 'ACTIVE' }] });
    route('GET /api/wishes/keywords', { report: null });
    route('PUT /api/wishes/5', { id: '5', text: '새 소원', status: 'ACTIVE' });
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '고치기' }));
    const field = screen.getByRole('textbox', { name: '소원' });
    await userEvent.clear(field);
    await userEvent.type(field, '새 소원{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: '내 소원 보기' }));
    expect(screen.getByRole('article', { name: '내 소원' })).toHaveTextContent('새 소원');
  });

  it('clears this browser\'s records and goes back to a visitor (W-13)', async () => {
    route('GET /api/me', GUEST, VISITOR);
    route('GET /api/wishes/mine', NO_WISHES);
    route('DELETE /api/me', reply(undefined, 204));
    render(<TreeScreen />);
    await userEvent.click(await screen.findByRole('button', { name: '이 기기 기록 모두 지우기' }));
    await userEvent.click(screen.getByRole('button', { name: '예' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /내 소원/ })).not.toBeInTheDocument());
    expect(calls('DELETE /api/me')).toHaveLength(1);
  });

  it('scrolls to the height pressed on the small tree (AC-18)', async () => {
    render(<TreeScreen />);
    const mini = await screen.findByRole('button', { name: /작은 트리/ });
    const scrollTo = vi.fn();
    const scroller = document.querySelector('.xmas') as HTMLElement;
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
    vi.spyOn(mini, 'getBoundingClientRect').mockReturnValue({ top: 0, height: 100 } as DOMRect);
    fireEvent.click(mini, { clientY: 50 });
    expect(scrollTo).toHaveBeenCalled();
  });
});
