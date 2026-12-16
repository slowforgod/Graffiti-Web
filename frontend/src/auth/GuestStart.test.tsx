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

  it('keeps the board wording when no copy is given', () => {
    render(<GuestStart siteKey={null} onStarted={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: '낙서 시작하기' });
    expect(dialog).toHaveTextContent('그린 낙서, 누른 좋아요, 이 브라우저의 접속 쿠키');
    expect(dialog).toHaveTextContent('낙서장 운영, 부적절한 낙서 검사와 삭제');
  });

  it('shows the copy it is given, keeping the policy link and the start button (W-13)', () => {
    render(
      <GuestStart
        siteKey={null}
        onStarted={vi.fn()}
        onCancel={vi.fn()}
        copy={{
          title: '소원 걸기 시작하기',
          intro: '로그인 없이 소원을 걸 수 있어요.',
          kept: '건 소원 글',
          purpose: '소원 트리 운영',
          retention: '지울 때까지',
          note: '실명과 연락처를 쓰지 마세요.',
        }}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: '소원 걸기 시작하기' });
    expect(dialog).toHaveTextContent('로그인 없이 소원을 걸 수 있어요.');
    expect(dialog).toHaveTextContent('건 소원 글');
    expect(dialog).toHaveTextContent('소원 트리 운영');
    expect(dialog).toHaveTextContent('지울 때까지');
    expect(dialog).toHaveTextContent('실명과 연락처를 쓰지 마세요.');
    expect(dialog).not.toHaveTextContent('낙서장 운영');
    expect(screen.getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy.html');
    expect(screen.getByRole('button', { name: '시작하기' })).toBeEnabled();
  });
});
