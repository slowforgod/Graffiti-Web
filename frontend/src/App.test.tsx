import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

// The canvas has its own tests; here it would only add requests to the mocked fetch.
// It only offers a button that asks to start, as a pen or ❤️ does (D-68).
vi.mock('./canvas/CanvasScreen', () => ({
  default: ({ onStart }: { onStart?: () => void }) => (
    <button type="button" onClick={onStart}>
      펜
    </button>
  ),
}));

const signedIn = {
  authenticated: true,
  id: '42',
  nickname: '익명의 펭귄 #3842',
  cursorColor: '#1E88E5',
  role: 'USER',
  banned: false,
  cooldownEndsAt: null,
};

function reply(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

describe('App', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    window.history.replaceState(null, '', '/');
  });

  it('renders the Korean service title', async () => {
    fetchMock.mockResolvedValue(reply({ authenticated: false }));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('경희대 낙서장');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.anything()));
    expect(screen.queryByRole('link', { name: '구글 계정으로 로그인' })).not.toBeInTheDocument();
  });

  it('shows the settings button to admins only and opens the admin tools from it', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/me') return reply({ ...signedIn, role: 'ADMIN', consentRequired: false });
      if (url.startsWith('/api/admin/doodles')) return reply({ items: [], page: 0, size: 20, total: 0 });
      return reply({ error: { code: 'NOT_FOUND', message: '' } }, 404);
    });
    render(<App />);

    const settings = await screen.findByRole('button', { name: '관리자 설정' });
    expect(screen.queryByRole('link', { name: '관리자 검토' })).not.toBeInTheDocument();
    await userEvent.click(settings);
    const drawer = screen.getByRole('dialog', { name: '관리자 설정' });
    expect(drawer).toHaveTextContent('보류');
    expect(drawer).toHaveTextContent('조치 기록');
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '관리자 설정' })).not.toBeInTheDocument();
  });

  it('hides the settings button from other users', async () => {
    fetchMock.mockResolvedValue(reply({ ...signedIn, consentRequired: false }));
    render(<App />);
    await screen.findByRole('button', { name: '내 정보' });
    // The nickname is not shown in the header (D-50).
    expect(screen.queryByText('익명의 펭귄 #3842')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '관리자 설정' })).not.toBeInTheDocument();
  });

  it('offers no login to visitors; trying to draw opens the start dialog and makes a guest (D-68)', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ authenticated: false, turnstileSiteKey: null }))
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false, guest: true }));
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '내 정보' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '펜' }));
    const dialog = screen.getByRole('dialog', { name: '낙서 시작하기' });
    expect(dialog).toHaveTextContent('로그인 없이');
    expect(dialog).toHaveTextContent('이 기기 기록 모두 지우기');
    expect(within(dialog).getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy.html');
    await userEvent.click(within(dialog).getByRole('button', { name: '시작하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/guest',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ turnstileToken: null }) }),
    );
    await userEvent.click(screen.getByRole('button', { name: '내 정보' }));
    const menu = screen.getByRole('navigation', { name: '계정' });
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['이 기기 기록 모두 지우기']);
  });

  it('keeps the start dialog open and says why when the server refuses', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ authenticated: false, turnstileSiteKey: null }))
      .mockResolvedValueOnce(reply({ error: { code: 'GUEST_PAUSED', message: '' } }, 503));
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByRole('button', { name: '펜' }));
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }));

    expect(await screen.findByText('지금은 새로 시작할 수 없어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets a guest clear this browser\'s records after confirming', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false, guest: true }))
      .mockResolvedValueOnce(reply(undefined, 204))
      .mockResolvedValueOnce(reply({ authenticated: false, turnstileSiteKey: null }));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: '내 정보' }));
    await userEvent.click(screen.getByRole('button', { name: '이 기기 기록 모두 지우기' }));
    expect(screen.getByRole('alertdialog', { name: '이 기기 기록을 모두 지울까요?' })).toHaveTextContent(
      '이 브라우저에서 그린 낙서, 누른 좋아요, 건 소원이 모두 지워지고 되돌릴 수 없어요.',
    );
    await userEvent.click(screen.getByRole('button', { name: '예' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: '내 정보' })).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.objectContaining({ method: 'DELETE' }));
  });

  it('shows the consent screen until the user agrees', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: true }))
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false }));
    render(<App />);

    const dialog = await screen.findByRole('dialog', { name: '개인정보 수집·이용 동의' });
    expect(dialog).toHaveTextContent('부적절한 낙서 검사와 삭제');
    expect(dialog).toHaveTextContent('탈퇴할 때까지');
    expect(dialog).toHaveTextContent('해시값만 남겨요');
    expect(within(dialog).getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy.html');
    expect(dialog).not.toHaveTextContent('모델');
    await userEvent.click(screen.getByRole('button', { name: '동의하고 시작하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenLastCalledWith('/api/me/consent', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByRole('button', { name: '내 정보' })).toBeInTheDocument();
  });

  it('keeps the consent screen and shows an error when saving fails', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: true }))
      .mockResolvedValueOnce(reply({ error: { code: 'INTERNAL', message: '오류' } }, 500));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: '동의하고 시작하기' }));

    expect(await screen.findByText('동의를 저장하지 못했어요. 다시 시도해 주세요.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('gathers logout and withdrawal under the profile picture, top to bottom (D-64)', async () => {
    fetchMock.mockResolvedValue(reply({ ...signedIn, consentRequired: false }));
    render(<App />);

    const profile = await screen.findByRole('button', { name: '내 정보' });
    expect(screen.queryByRole('button', { name: '로그아웃' })).not.toBeInTheDocument();
    await userEvent.click(profile);

    const menu = screen.getByRole('navigation', { name: '계정' });
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['로그아웃', '탈퇴']);
    await userEvent.click(profile);
    expect(screen.queryByRole('navigation', { name: '계정' })).not.toBeInTheDocument();
  });

  it('logs out and returns to the signed-out bar', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false }))
      .mockResolvedValueOnce(reply(undefined, 204))
      .mockResolvedValueOnce(reply({ authenticated: false }));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: '내 정보' }));
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: '내 정보' })).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
  });

  it('withdraws after "예" and returns to the signed-out bar', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false }))
      .mockResolvedValueOnce(reply(undefined, 204))
      .mockResolvedValueOnce(reply({ authenticated: false }));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: '내 정보' }));
    await userEvent.click(screen.getByRole('button', { name: '탈퇴' }));
    expect(screen.getByRole('alertdialog', { name: '탈퇴하시겠어요?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '예' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: '내 정보' })).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.objectContaining({ method: 'DELETE' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('keeps the account when "아니요" is chosen, and says so when withdrawing fails', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ...signedIn, consentRequired: false }))
      .mockResolvedValueOnce(reply({ error: { code: 'INTERNAL', message: '오류' } }, 500));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: '내 정보' }));
    await userEvent.click(screen.getByRole('button', { name: '탈퇴' }));
    await userEvent.click(screen.getByRole('button', { name: '아니요' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: '탈퇴' }));
    await userEvent.click(screen.getByRole('button', { name: '예' }));

    expect(await screen.findByText('탈퇴하지 못했어요. 다시 시도해 주세요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
  });

  it('explains a refused admin login on the admin screen and clears the query (D-68)', async () => {
    window.history.replaceState(null, '', '/admin?loginError=ADMIN_ONLY');
    fetchMock.mockResolvedValue(reply({ authenticated: false }));
    render(<App />);

    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('관리자 계정만 로그인할 수 있어요.');
    expect(window.location.search).toBe('');
    const link = await screen.findByRole('link', { name: '관리자 로그인 (구글 계정)' });
    expect(link).toHaveAttribute('href', '/oauth2/authorization/google');
  });
});
