import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isChristmasPath, shouldRedirectRoot } from './rootRedirect';

const fetchMock = vi.fn<typeof fetch>();
const season = (over: Record<string, unknown>) =>
  new Response(JSON.stringify({ phase: 'OPEN', rootRedirect: true, ...over }), { status: 200 });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('shouldRedirectRoot (W-02)', () => {
  it('moves / to the tree after opening when root-redirect is on (AC-1)', async () => {
    fetchMock.mockResolvedValueOnce(season({}));
    await expect(shouldRedirectRoot()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('/api/wishes/season', expect.objectContaining({ method: 'GET' }));
  });

  it('keeps the graffiti board before opening (AC-2)', async () => {
    fetchMock.mockResolvedValueOnce(season({ phase: 'BEFORE', rootRedirect: false }));
    await expect(shouldRedirectRoot()).resolves.toBe(false);
  });

  it('keeps the graffiti board when root-redirect is off (AC-3)', async () => {
    fetchMock.mockResolvedValueOnce(season({ rootRedirect: false }));
    await expect(shouldRedirectRoot()).resolves.toBe(false);
  });

  it('keeps the graffiti board when the lookup fails', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    await expect(shouldRedirectRoot()).resolves.toBe(false);
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(shouldRedirectRoot()).resolves.toBe(false);
  });

  it('gives up after 2 seconds and keeps the graffiti board', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          signal = init?.signal ?? undefined;
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const decided = shouldRedirectRoot();
    await vi.advanceTimersByTimeAsync(1999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(decided).resolves.toBe(false);
  });
});

describe('isChristmasPath', () => {
  it.each([
    ['/christmas', true],
    ['/christmas/', true],
    ['/christmas/admin', true],
    ['/', false],
    ['/graffiti', false],
    ['/admin', false],
    ['/christmasx', false],
  ])('%s → %s', (path, expected) => {
    expect(isChristmasPath(path)).toBe(expected);
  });
});
