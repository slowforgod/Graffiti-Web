import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FeedbackButton from './FeedbackButton';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'XSRF-TOKEN=t1';
});

afterEach(() => vi.unstubAllGlobals());

function openDialog() {
  render(<FeedbackButton />);
  fireEvent.click(screen.getByRole('button', { name: '피드백 to 기획자' }));
  return screen.getByRole('dialog');
}

describe('FeedbackButton (17-feedback, D-66)', () => {
  it('sends several ticked choices in the order shown, with the CSRF token', async () => {
    fetchMock.mockResolvedValue(json(201, { id: '1' }));
    openDialog();
    const send = screen.getByRole('button', { name: '보내기' });
    expect(send).toBeDisabled();

    fireEvent.click(screen.getByLabelText('익명이라도 너무 많은 사람들이 봐서 부담스러움'));
    fireEvent.click(screen.getByLabelText('딱히 낙서를 할 필요를 못 느낌'));
    expect(send).toBeEnabled();
    await act(async () => {
      fireEvent.click(send);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/feedback');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('X-XSRF-TOKEN')).toBe('t1');
    expect(JSON.parse(String(init?.body))).toEqual({
      question: 'why-no-doodle',
      choices: ['no-need', 'too-many-eyes'],
    });
    expect(await screen.findByText('의견 고마워요!')).toBeInTheDocument();
  });

  it('asks for words when "다른 의견" is ticked and sends them trimmed', async () => {
    fetchMock.mockResolvedValue(json(201, { id: '2' }));
    openDialog();
    expect(screen.queryByLabelText('다른 의견', { selector: 'textarea' })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: '다른 의견' }));
    const box = screen.getByLabelText('다른 의견', { selector: 'textarea' });
    expect(box).toHaveAttribute('maxLength', '500');
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();

    fireEvent.change(box, { target: { value: '  무엇을 그릴지 모르겠어요 ' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({
      question: 'why-no-doodle',
      choices: ['other'],
      other: '무엇을 그릴지 모르겠어요',
    });
  });

  it('keeps the answer and says so when sending fails', async () => {
    fetchMock.mockResolvedValue(json(429, { error: { code: 'RATE_LIMITED', message: 'x' } }));
    openDialog();
    fireEvent.click(screen.getByLabelText('딱히 낙서를 할 필요를 못 느낌'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('잠시 뒤에 다시 보내 주세요.');
    expect(screen.getByLabelText('딱히 낙서를 할 필요를 못 느낌')).toBeChecked();
  });

  it('closes with the close button and with Escape', async () => {
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '피드백 to 기획자' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
