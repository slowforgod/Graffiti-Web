import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KeywordUpload from './KeywordUpload';

const REPORT = {
  asOf: '2026-12-19T15:00:00Z',
  total: 3,
  keywords: [
    { keyword: '취업', count: 2 },
    { keyword: '건강', count: 1 },
  ],
};

const FILE_TEXT = JSON.stringify({ format: 'wish-keywords/1', ...REPORT });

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

async function pick(text: string) {
  const file = new File([text], 'keywords.json', { type: 'application/json' });
  await userEvent.upload(screen.getByLabelText('키워드 결과 파일'), file);
}

describe('KeywordUpload (AC-39, AC-40)', () => {
  it('previews the chosen file, sending it as is, and shows the KST date, keywords and counts', async () => {
    fetchMock.mockResolvedValue(reply({ report: REPORT }));
    render(<KeywordUpload />);
    await pick(FILE_TEXT);

    const preview = await screen.findByRole('region', { name: '미리보기' });
    // 2026-12-19T15:00Z is 12월 20일 in Korea.
    expect(within(preview).getByText('12월 20일 기준')).toBeInTheDocument();
    expect(within(preview).getByText('취업')).toBeInTheDocument();
    expect(within(preview).getByText('2')).toBeInTheDocument();
    expect(within(preview).getByText('건강')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/admin/wishes/keywords/preview');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(FILE_TEXT);
    // Nothing is saved by the preview.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uploads only after the preview passes, then says it is on the tree', async () => {
    fetchMock.mockResolvedValueOnce(reply({ report: REPORT })).mockResolvedValueOnce(reply({ report: REPORT }, 201));
    render(<KeywordUpload />);
    await pick(FILE_TEXT);
    await userEvent.click(await screen.findByRole('button', { name: '올리기' }));

    expect(await screen.findByRole('status')).toHaveTextContent('올렸어요. 이제 트리에 보여요.');
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe('/api/admin/wishes/keywords');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(FILE_TEXT);
  });

  it('shows where the file is wrong and offers no upload', async () => {
    fetchMock.mockResolvedValue(
      reply(
        {
          error: {
            code: 'WISH_KEYWORDS_INVALID',
            message: '키워드 결과 파일 형식이 올바르지 않아요.',
            details: { field: 'keywords[2].count', reason: 'GREATER_THAN_TOTAL' },
          },
        },
        400,
      ),
    );
    render(<KeywordUpload />);
    await pick(FILE_TEXT);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('키워드 결과 파일 형식이 올바르지 않아요.');
    expect(alert).toHaveTextContent('keywords[2].count');
    expect(screen.queryByRole('button', { name: '올리기' })).toBeNull();
  });

  it('says the file is too big on 413', async () => {
    fetchMock.mockResolvedValue(
      reply({ error: { code: 'PAYLOAD_TOO_LARGE', message: '', details: {} } }, 413),
    );
    render(<KeywordUpload />);
    await pick(FILE_TEXT);
    expect(await screen.findByRole('alert')).toHaveTextContent('파일이 너무 커요.');
  });

  it('shows an upload refusal without claiming success', async () => {
    fetchMock.mockResolvedValueOnce(reply({ report: REPORT })).mockResolvedValueOnce(
      reply(
        {
          error: {
            code: 'WISH_KEYWORDS_INVALID',
            message: '키워드 결과 파일 형식이 올바르지 않아요.',
            details: { field: 'asOf', reason: 'FUTURE' },
          },
        },
        400,
      ),
    );
    render(<KeywordUpload />);
    await pick(FILE_TEXT);
    await userEvent.click(await screen.findByRole('button', { name: '올리기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('asOf');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
