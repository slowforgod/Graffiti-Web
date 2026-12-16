import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WishAdminScreen from './WishAdminScreen';

const ADMIN_ME = {
  authenticated: true,
  id: '1',
  nickname: '관리자',
  cursorColor: '#000000',
  role: 'ADMIN',
  consentRequired: false,
  banned: false,
  cooldownEndsAt: null,
};

function wish(id: string, text: string, extra: Partial<Record<string, unknown>> = {}) {
  return {
    id,
    text,
    status: 'ACTIVE',
    edited: false,
    createdAt: '2026-12-19T01:00:00Z',
    updatedAt: '2026-12-19T02:00:00Z',
    ...extra,
  };
}

function reply(body: unknown, status = 200): Response {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function listOf(wishes: unknown[], total = wishes.length, page = 0) {
  return { page, size: 20, total, wishes };
}

const fetchMock = vi.fn<typeof fetch>();
const calls: { url: string; method: string; body?: string }[] = [];

type Handler = (url: string, init?: RequestInit) => Response;

function route(handlers: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });
    // Longest key first so '/api/admin/wishes/1/actions' wins over '/api/admin/wishes'.
    const key = Object.keys(handlers)
      .sort((a, b) => b.length - a.length)
      .find((k) => {
        const [m, p] = k.includes(' ') ? k.split(' ') : ['GET', k];
        return m === method && url.startsWith(p!);
      });
    if (!key) {
      throw new Error(`unexpected ${method} ${url}`);
    }
    return handlers[key]!(url, init);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  calls.length = 0;
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderScreen() {
  await act(async () => {
    render(<WishAdminScreen />);
  });
}

describe('WishAdminScreen sign-in (W-11)', () => {
  it('shows the admin login link and the come-back note when signed out', async () => {
    route({ '/api/me': () => reply({ authenticated: false }) });
    await renderScreen();
    const link = await screen.findByRole('link', { name: /관리자 로그인/ });
    expect(link).toHaveAttribute('href', '/oauth2/authorization/google');
    expect(screen.getByText('로그인 후 이 주소로 다시 오세요')).toBeInTheDocument();
    expect(calls.some((c) => c.url.startsWith('/api/admin/'))).toBe(false);
  });

  it('refuses a signed-in guest who is not an admin, with the same login note', async () => {
    route({ '/api/me': () => reply({ ...ADMIN_ME, role: 'USER', guest: true }) });
    await renderScreen();
    expect(await screen.findByRole('alert')).toHaveTextContent('관리자만 볼 수 있어요.');
    expect(screen.getByRole('link', { name: /관리자 로그인/ })).toBeInTheDocument();
    expect(screen.getByText('로그인 후 이 주소로 다시 오세요')).toBeInTheDocument();
    expect(calls.some((c) => c.url.startsWith('/api/admin/'))).toBe(false);
  });
});

describe('WishAdminScreen list (AC-42)', () => {
  it('shows wishes in the order the server gives (last changed first), with 수정됨 and 숨김 marks', async () => {
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () =>
        reply(
          listOf([
            wish('131', '늦게 바뀐 소원', { edited: true, updatedAt: '2026-12-19T05:00:00Z' }),
            wish('101', '숨긴 소원', { status: 'HIDDEN' }),
            wish('90', '처음 그대로'),
          ]),
        ),
    });
    await renderScreen();
    const list = await screen.findByRole('list', { name: '소원 목록' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((r) => within(r).getByTestId('wish-text').textContent)).toEqual([
      '늦게 바뀐 소원',
      '숨긴 소원',
      '처음 그대로',
    ]);
    expect(within(rows[0]!).getByText('수정됨')).toBeInTheDocument();
    expect(within(rows[2]!).queryByText('수정됨')).toBeNull();
    expect(within(rows[1]!).getByText('숨김')).toBeInTheDocument();
    expect(within(rows[0]!).queryByText('숨김')).toBeNull();
    expect(screen.getByText('3개')).toBeInTheDocument();
    expect(calls.find((c) => c.url.startsWith('/api/admin/wishes'))?.url).toBe('/api/admin/wishes?q=&page=0');
  });

  it('searches with the typed text, encoded, from the first page', async () => {
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': (url) =>
        reply(url.includes('q=%25') ? listOf([wish('7', '100% 합격')]) : listOf([wish('1', 'a'), wish('2', 'b')])),
    });
    await renderScreen();
    await screen.findByText('2개');
    await userEvent.type(screen.getByRole('searchbox', { name: '글 검색' }), "%_' OR 1=1 --");
    await userEvent.click(screen.getByRole('button', { name: '검색' }));
    await screen.findByText('100% 합격');
    const last = calls.filter((c) => c.url.startsWith('/api/admin/wishes?')).at(-1)!;
    expect(last.url).toBe(`/api/admin/wishes?q=${encodeURIComponent("%_' OR 1=1 --")}&page=0`);
    expect(screen.getByText('1개')).toBeInTheDocument();
  });

  it('pages through the list with 다음 and 이전', async () => {
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': (url) =>
        reply(url.endsWith('page=1') ? listOf([wish('5', '둘째 쪽')], 21, 1) : listOf([wish('6', '첫째 쪽')], 21, 0)),
    });
    await renderScreen();
    await screen.findByText('첫째 쪽');
    expect(screen.getByRole('button', { name: '이전' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await screen.findByText('둘째 쪽');
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '이전' }));
    await screen.findByText('첫째 쪽');
  });

  it('shows wish text as plain text, never as markup (AC-12)', async () => {
    const evil = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>'];
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => reply(listOf([wish('1', evil[0]!), wish('2', evil[1]!)])),
    });
    const { container } = await act(async () => render(<WishAdminScreen />));
    await screen.findByText(evil[0]!);
    expect(screen.getByText(evil[1]!)).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('WishAdminScreen hide and restore (AC-43)', () => {
  it('hides an active wish, then reloads the list', async () => {
    let hidden = false;
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => reply(listOf([wish('101', '소원', { status: hidden ? 'HIDDEN' : 'ACTIVE' })])),
      'POST /api/admin/wishes/101/hide': () => {
        hidden = true;
        return reply(undefined, 204);
      },
    });
    await renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: '숨기기' }));
    expect(await screen.findByRole('button', { name: '복구' })).toBeInTheDocument();
    expect(screen.getByText('숨김')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/admin/wishes/101/hide')).toBe(true);
  });

  it('restores a hidden wish', async () => {
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => reply(listOf([wish('101', '소원', { status: 'HIDDEN' })])),
      'POST /api/admin/wishes/101/restore': () => reply(undefined, 204),
    });
    await renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: '복구' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.url === '/api/admin/wishes/101/restore')).toBe(true),
    );
  });

  it('says another admin got there first on STATE_CONFLICT and reloads the list', async () => {
    let lists = 0;
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => {
        lists++;
        return reply(listOf([wish('101', '소원', { status: lists > 1 ? 'HIDDEN' : 'ACTIVE' })]));
      },
      'POST /api/admin/wishes/101/hide': () =>
        reply({ error: { code: 'STATE_CONFLICT', message: '상태가 맞지 않아요.', details: {} } }, 409),
    });
    await renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: '숨기기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 다른 처리가 끝났어요.');
    expect(await screen.findByRole('button', { name: '복구' })).toBeInTheDocument();
    expect(lists).toBe(2);
  });

  it('opens the history of a wish with action, time and admin, and refreshes it after an action', async () => {
    let actions = [{ action: 'HIDE', at: '2026-12-19T05:00:00Z', actor: 'admin@example.com' }];
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => reply(listOf([wish('101', '소원', { status: 'HIDDEN' })])),
      '/api/admin/wishes/101/actions': () => reply({ actions }),
      'POST /api/admin/wishes/101/restore': () => {
        actions = [...actions, { action: 'RESTORE', at: '2026-12-19T06:00:00Z', actor: null as unknown as string }];
        return reply(undefined, 204);
      },
    });
    await renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: '기록' }));
    const log = await screen.findByRole('list', { name: '소원 101 기록' });
    expect(within(log).getByText('숨김')).toBeInTheDocument();
    expect(within(log).getByText(/admin@example\.com/)).toBeInTheDocument();
    // 2026-12-19T05:00Z is 14:00 in Korea.
    expect(within(log).getByText(/2026\. 12\. 19\..*오후 2:00/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '복구' }));
    const refreshed = await screen.findByRole('list', { name: '소원 101 기록' });
    await within(refreshed).findByText('복구');
    expect(within(refreshed).getByText(/지워진 관리자/)).toBeInTheDocument();
  });
});

describe('WishAdminScreen export (AC-41)', () => {
  it('offers the export as a same-origin download link', async () => {
    route({
      '/api/me': () => reply(ADMIN_ME),
      '/api/admin/wishes': () => reply(listOf([])),
    });
    await renderScreen();
    const link = await screen.findByRole('link', { name: '걸린 소원 내려받기' });
    expect(link).toHaveAttribute('href', '/api/admin/wishes/export');
    expect(link).toHaveAttribute('download');
  });
});
