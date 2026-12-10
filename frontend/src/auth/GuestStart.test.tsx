import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuestStart from './GuestStart';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.turnstile;
});

describe('GuestStart', () => {
  it('waits for the Turnstile token and sends it; a refusal shows a fresh widget (D-68)', async () => {
    const callbacks: ((token: string) => void)[] = [];
    const remove = vi.fn();
    window.turnstile = {
      render: vi.fn((_box: HTMLElement, options: Record<string, unknown>) => {
        callbacks.push(options.callback as (token: string) => void);
        return `w${callbacks.length}`;
      }),
      remove,
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'TURNSTILE_FAILED', message: '' } }), { status: 403 }),
    );
    const onStarted = vi.fn();
    render(<GuestStart siteKey="site-key" onStarted={onStarted} onCancel={vi.fn()} />);

    const start = screen.getByRole('button', { name: '시작하기' });
    expect(start).toBeDisabled();
    await waitFor(() => expect(callbacks).toHaveLength(1));
    expect(window.turnstile.render).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({
      sitekey: 'site-key',
    }));
    callbacks[0]!('token-1');
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);

    expect(await screen.findByRole('alert')).toHaveTextContent('확인에 실패했어요. 다시 시도해 주세요.');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/guest',
      expect.objectContaining({ body: JSON.stringify({ turnstileToken: 'token-1' }) }),
    );
    await waitFor(() => expect(callbacks).toHaveLength(2));
    expect(remove).toHaveBeenCalledWith('w1');
    expect(screen.getByRole('button', { name: '시작하기' })).toBeDisabled();
    expect(onStarted).not.toHaveBeenCalled();
  });
});
