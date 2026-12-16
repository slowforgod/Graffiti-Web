import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../auth/me';
import { TEST_CONFIG } from '../canvas/testConfig';
import AdminScreen from './AdminScreen';
import { describeChecks } from './adminApi';

// Konva needs a real canvas; the preview only says which doodle it would draw.
vi.mock('./DoodlePreview', () => ({
  default: ({ doodle }: { doodle: { id: string } }) => <span>preview {doodle.id}</span>,
}));

const savePng = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../mine/png', () => ({ savePng }));

const admin = {
  authenticated: true,
  id: '1',
  nickname: '익명의 펭귄 #1',
  cursorColor: '#000000',
  role: 'ADMIN',
  consentRequired: false,
  banned: false,
  cooldownEndsAt: null,
} as Me;

function item(id: string, status: string, pageEnded = false, moderationState = status) {
  return {
    id,
    pageId: '3',
    pageEnded,
    kind: 'DRAWING',
    bbox: { x: 0, y: 0, w: 10, h: 10 },
    payload: { v: 1, strokes: [] },
    status,
    moderationState,
    moderationDetail: { checks: [{ check: 'word-filter', outcome: 'SKIPPED' }], heldAsUnchecked: true },
    submittedAt: '2026-10-21T00:00:00Z',
    author: { id: '9', nickname: '익명의 고양이 #2', email: 'cat@khu.ac.kr' },
  };
}

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function route(handlers: Record<string, (init?: RequestInit) => Response>) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    // The new-guest pause switch in the header (D-68) asks once; GuestPauseToggle has its own test.
    if (url === '/api/admin/guests/pause' && !handlers[url]) {
      return new Response(JSON.stringify({ paused: false }), { status: 200 });
    }
    const key = Object.keys(handlers).find((k) => url.startsWith(k));
    if (!key) {
      throw new Error(`unexpected ${url}`);
    }
    return handlers[key]!(init);
  });
}

describe('AdminScreen', () => {
  it('refuses people who are not admins', async () => {
    await act(async () => {
      render(<AdminScreen me={{ ...admin, role: 'USER' } as Me} />);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('관리자만 볼 수 있어요.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // The wish tree may take over / (W-02), so the way back to the canvas is /graffiti (19 AC-5).
  it('links back to the canvas at /graffiti, signed in or not', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 20, total: 0 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    const { unmount } = await act(async () => render(<AdminScreen me={admin} />));
    expect(screen.getByRole('link', { name: '캔버스로' })).toHaveAttribute('href', '/graffiti');
    unmount();

    await act(async () => {
      render(<AdminScreen me={{ ...admin, role: 'USER' } as Me} />);
    });
    expect(screen.getByRole('link', { name: '캔버스로 돌아가기' })).toHaveAttribute('href', '/graffiti');
  });

  it('lists held doodles and publishes or rejects them', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [item('5', 'HELD'), item('6', 'HELD')], page: 0, size: 20, total: 2 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
      '/api/admin/doodles/5/restore': () => reply({ doodle: item('5', 'PUBLISHED') }),
      '/api/admin/doodles/6/reject': () => reply({ id: '6', status: 'REJECTED' }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    const list = await screen.findByRole('list', { name: '낙서 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(within(list).getAllByText(/cat@khu.ac.kr/)).toHaveLength(2);
    expect(screen.getByText('2개')).toBeInTheDocument();

    const [first, second] = within(list).getAllByRole('listitem');
    await act(async () => within(first!).getByRole('button', { name: '게시' }).click());
    await act(async () => within(second!).getByRole('button', { name: '거부' }).click());

    expect(within(list).queryAllByRole('listitem')).toHaveLength(0);
    const posts = fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST').map((c) => String(c[0]));
    expect(posts).toEqual(['/api/admin/doodles/5/restore', '/api/admin/doodles/6/reject']);
  });

  it('keeps the doodle and explains when its page has ended', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [item('5', 'HELD')], page: 0, size: 20, total: 1 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
      '/api/admin/doodles/5/restore': () =>
        reply({ error: { code: 'PAGE_ENDED', message: '이 페이지는 이미 넘어갔어요.' } }, 409),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });
    const list = await screen.findByRole('list', { name: '낙서 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));

    await act(async () => screen.getByRole('button', { name: '게시' }).click());

    expect(screen.getByRole('alert')).toHaveTextContent('이미 끝난 페이지의 낙서라 게시할 수 없어요.');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  });

  it('switches to the rejected list', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 20, total: 0 }),
      '/api/admin/doodles?moderation=REJECTED': () => reply({ items: [item('8', 'REJECTED')], page: 0, size: 20, total: 1 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    await act(async () => screen.getByRole('button', { name: '거부' }).click());

    expect(await screen.findByRole('button', { name: '복구해서 게시' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '거부', pressed: true })).toBeInTheDocument();
  });

  it('lists passed doodles and takes one off the canvas as rejected', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 20, total: 0 }),
      '/api/admin/doodles?moderation=PASSED': () =>
        reply({ items: [item('7', 'PUBLISHED', false, 'PASSED')], page: 0, size: 20, total: 1 }),
      '/api/admin/doodles?moderation=REJECTED': () =>
        reply({ items: [item('7', 'REJECTED', false, 'PASSED')], page: 0, size: 20, total: 1 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
      '/api/admin/doodles/7/reject': () => reply({ id: '7', status: 'REJECTED' }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    await act(async () => screen.getByRole('button', { name: '통과 게시' }).click());
    const list = await screen.findByRole('list', { name: '낙서 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    expect(within(list).queryByRole('button', { name: '게시' })).not.toBeInTheDocument();

    await act(async () => within(list).getByRole('button', { name: '거부하고 내리기' }).click());

    expect(within(list).queryAllByRole('listitem')).toHaveLength(0);
    const posts = fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST').map((c) => String(c[0]));
    expect(posts).toEqual(['/api/admin/doodles/7/reject']);

    await act(async () => screen.getByRole('button', { name: '거부' }).click());
    expect(await screen.findByText('게시된 뒤 관리자가 내림')).toBeInTheDocument();
  });

  it('loads every page of a long list and shows the likes of published doodles', async () => {
    const passed = Array.from({ length: 130 }, (_, i) => ({ ...item(String(100 + i), 'PUBLISHED', false, 'PASSED'), likes: i === 0 ? 3 : 0 }));
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 100, total: 0 }),
      '/api/admin/doodles?moderation=PASSED&page=0&size=100': () =>
        reply({ items: passed.slice(0, 100), page: 0, size: 100, total: 130 }),
      '/api/admin/doodles?moderation=PASSED&page=1&size=100': () =>
        reply({ items: passed.slice(100), page: 1, size: 100, total: 130 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    await act(async () => screen.getByRole('button', { name: '통과 게시' }).click());
    const list = await screen.findByRole('list', { name: '낙서 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(130));
    expect(screen.getByText('130개')).toBeInTheDocument();
    const first = within(list).getAllByRole('listitem')[0]!;
    expect(within(first).getByText('3 ❤️')).toBeInTheDocument();
    expect(within(within(list).getAllByRole('listitem')[1]!).getByText('0 ❤️')).toBeInTheDocument();
  });

  it('loads every page of the action log', async () => {
    const log = Array.from({ length: 120 }, (_, i) => ({
      id: String(i + 1),
      actorType: 'ADMIN',
      actorId: '1',
      action: 'REJECT',
      targetDoodleId: String(i + 1),
      targetUserId: null,
      reason: null,
      detail: null,
      createdAt: '2026-10-21T00:00:00Z',
    }));
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 100, total: 0 }),
      '/api/admin/actions?page=0&size=100': () => reply({ items: log.slice(0, 100), page: 0, size: 100, total: 120 }),
      '/api/admin/actions?page=1&size=100': () => reply({ items: log.slice(100), page: 1, size: 100, total: 120 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    await act(async () => screen.getByRole('button', { name: '조치 기록' }).click());
    const logList = await screen.findByRole('list', { name: '조치 기록' });
    await waitFor(() => expect(within(logList).getAllByRole('listitem')).toHaveLength(120));
  });
});

describe('AdminScreen feedback (D-66)', () => {
  it('shows how often each choice was ticked and every answer with its words', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [], page: 0, size: 100, total: 0 }),
      '/api/admin/feedback?page=0&size=100': () =>
        reply({
          items: [
            {
              id: '2',
              signedIn: false,
              createdAt: '2026-12-09T00:00:00Z',
              answers: [
                { question: 'why-no-doodle', choices: ['too-many-eyes', 'other'], other: '부끄러워요' },
                { question: 'what-would-help', choices: ['balance-game'], other: null },
              ],
            },
            {
              id: '1',
              signedIn: true,
              createdAt: '2026-12-08T00:00:00Z',
              answers: [{ question: 'why-no-doodle', choices: ['no-need'], other: null }],
            },
          ],
          page: 0,
          size: 100,
          total: 2,
          counts: {
            'why-no-doodle': { 'no-need': 1, 'too-many-eyes': 1, other: 1 },
            'what-would-help': { 'balance-game': 1 },
          },
        }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });

    await act(async () => screen.getByRole('button', { name: '의견' }).click());
    const list = await screen.findByRole('list', { name: '의견 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('(비로그인)');
    expect(first).toHaveTextContent(
      '낙서를 안 하게 되는 이유가 있다면? → 익명이라도 많은 사람들이 보는 게 부담스러움, 다른 의견부끄러워요',
    );
    expect(first).toHaveTextContent('무엇이 있으면 낙서해 볼 것 같나요? → 밸런스게임');
    expect(second).toHaveTextContent('(로그인) 낙서를 안 하게 되는 이유가 있다면? → 딱히 낙서를 할 필요를 못 느낌');
    const summary = screen.getByRole('region', { name: '낙서를 안 하게 되는 이유가 있다면? 집계' });
    expect(summary).toHaveTextContent('딱히 낙서를 할 필요를 못 느낌: 1');
    expect(summary).toHaveTextContent('그리기 도구가 불편함: 0');
    expect(summary).toHaveTextContent('다른 의견: 1');
    const help = screen.getByRole('region', { name: '무엇이 있으면 낙서해 볼 것 같나요? 집계' });
    expect(help).toHaveTextContent('밸런스게임: 1');
    expect(screen.getByText('2개')).toBeInTheDocument();
  });
});

describe('AdminScreen PNG', () => {
  it('saves one doodle as a PNG from its card', async () => {
    route({
      '/api/admin/doodles?moderation=HELD': () => reply({ items: [item('5', 'HELD')], page: 0, size: 100, total: 1 }),
      '/api/pages/current': () => reply({ config: TEST_CONFIG }),
    });
    await act(async () => {
      render(<AdminScreen me={admin} />);
    });
    const list = await screen.findByRole('list', { name: '낙서 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));

    await act(async () => within(list).getByRole('button', { name: 'PNG 저장' }).click());

    expect(savePng).toHaveBeenCalledWith(
      [expect.objectContaining({ id: '5' })],
      TEST_CONFIG.palette,
      { width: TEST_CONFIG.width, height: TEST_CONFIG.height },
      '낙서-5.png',
    );
    expect(fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST')).toHaveLength(0);
  });
});

describe('describeChecks', () => {
  it('names each check and outcome without any user text', () => {
    expect(
      describeChecks({
        checks: [
          { check: 'word-filter', outcome: 'PASS' },
          { check: 'chatkhu', outcome: 'ERROR', note: 'TIMEOUT' },
        ],
        ml: { check: 'ml', outcome: 'BLOCK', category: 'SEXUAL', mode: 'SHADOW' },
      }),
    ).toBe('word-filter 통과 · chatkhu 실패(TIMEOUT) · ml(SHADOW) 차단(SEXUAL)');
    expect(describeChecks({ checks: [], heldAsUnchecked: true })).toBe('실제 검사 없음 → 보류');
    expect(describeChecks(null)).toBe('검사 기록 없음');
  });
});
