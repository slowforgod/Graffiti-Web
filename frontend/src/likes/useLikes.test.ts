import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLikes } from './useLikes';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('useLikes (D-49)', () => {
  it('loads my likes, then likes with PUT and takes the like back with DELETE', async () => {
    const calls: string[] = [];
    let liked = false;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.startsWith('/api/me/likes')) {
        return json(200, { pageId: '3', doodleIds: ['9'] });
      }
      liked = init?.method === 'PUT';
      return json(200, { id: '5', likes: liked ? 1 : 0, liked });
    });
    const onCount = vi.fn();
    const { result } = renderHook(() =>
      useLikes({ pageId: '3', canLike: true, onCount, onPageEnded: vi.fn(), onError: vi.fn() }),
    );
    await waitFor(() => expect(result.current.liked.has('9')).toBe(true));

    await act(() => result.current.toggle('5'));
    expect(result.current.liked.has('5')).toBe(true);
    expect(onCount).toHaveBeenLastCalledWith('5', 1);

    await act(() => result.current.toggle('5'));
    expect(result.current.liked.has('5')).toBe(false);
    expect(onCount).toHaveBeenLastCalledWith('5', 0);
    expect(calls).toEqual(['GET /api/me/likes?pageId=3', 'PUT /api/doodles/5/like', 'DELETE /api/doodles/5/like']);
  });

  it('does nothing for someone who may not like', async () => {
    const { result } = renderHook(() =>
      useLikes({ pageId: '3', canLike: false, onCount: vi.fn(), onPageEnded: vi.fn(), onError: vi.fn() }),
    );
    await act(() => result.current.toggle('5'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turns the page on PAGE_ENDED and reports other failures', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).startsWith('/api/me/likes')
        ? json(200, { pageId: '3', doodleIds: [] })
        : json(409, { error: { code: 'STATE_CONFLICT', message: '' } }),
    );
    const onPageEnded = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useLikes({ pageId: '3', canLike: true, onCount: vi.fn(), onPageEnded, onError }),
    );
    await act(() => result.current.toggle('5'));
    expect(onError).toHaveBeenCalledWith('좋아요를 누르지 못했어요. 잠시 후 다시 시도해 주세요.');

    fetchMock.mockImplementation(async () => json(409, { error: { code: 'PAGE_ENDED', message: '' } }));
    await act(() => result.current.toggle('5'));
    expect(onPageEnded).toHaveBeenCalled();
  });
});
