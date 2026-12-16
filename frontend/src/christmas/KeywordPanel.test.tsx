import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KeywordPanel from './KeywordPanel';

const fetchMock = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const LOCKED = '소원을 걸면 모두의 소원 키워드를 볼 수 있어요';

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('KeywordPanel (W-10)', () => {
  it('is locked without asking the server when I have no wish on the tree (AC-38)', () => {
    render(<KeywordPanel unlocked={false} />);
    expect(screen.getByText(LOCKED)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the keywords with the Korean date of asOf (AC-39)', async () => {
    fetchMock.mockResolvedValueOnce(
      reply({
        report: {
          asOf: '2026-12-19T15:00:00Z',
          total: 120,
          keywords: [
            { keyword: '취업', count: 31 },
            { keyword: '건강', count: 24 },
          ],
        },
      }),
    );
    render(<KeywordPanel unlocked />);
    expect(await screen.findByText('12월 20일 기준')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual(['취업31', '건강24']);
    expect(fetchMock).toHaveBeenCalledWith('/api/wishes/keywords', expect.anything());
  });

  it('says so when no result has been uploaded yet', async () => {
    fetchMock.mockResolvedValueOnce(reply({ report: null }));
    render(<KeywordPanel unlocked />);
    expect(await screen.findByText('아직 모인 키워드가 없어요.')).toBeInTheDocument();
  });

  it('shows the lock when the server refuses (AC-38)', async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: { code: 'WISH_KEYWORDS_LOCKED', message: LOCKED } }, 403));
    render(<KeywordPanel unlocked />);
    expect(await screen.findByText(LOCKED)).toBeInTheDocument();
  });
});
