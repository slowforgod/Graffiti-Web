import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuestPauseToggle from './GuestPauseToggle';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('GuestPauseToggle', () => {
  it('shows the state and flips it (D-68)', async () => {
    fetchMock.mockResolvedValueOnce(reply({ paused: false })).mockResolvedValueOnce(reply({ paused: true }));
    render(<GuestPauseToggle />);

    await userEvent.click(await screen.findByRole('button', { name: '일시 중지' }));

    expect(await screen.findByText(/새 게스트 멈춤/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 받기' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/admin/guests/pause',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ paused: true }) }),
    );
  });

  it('says so when the change fails and keeps the old state', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ paused: false }))
      .mockResolvedValueOnce(reply({ error: { code: 'INTERNAL', message: '' } }, 500));
    render(<GuestPauseToggle />);

    await userEvent.click(await screen.findByRole('button', { name: '일시 중지' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('바꾸지 못했어요.');
    expect(screen.getByText(/새 게스트 받는 중/)).toBeInTheDocument();
  });
});
