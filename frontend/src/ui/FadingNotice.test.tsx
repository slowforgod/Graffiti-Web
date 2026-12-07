import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FadingNotice, { FADE_MS, SHOW_MS } from './FadingNotice';

describe('FadingNotice', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('stays for 3 seconds, then fades out and goes', () => {
    const onDismiss = vi.fn();
    render(<FadingNotice message="낙서 하나는 가로세로 512px 안에 그려요." onDismiss={onDismiss} />);
    const notice = screen.getByRole('status');

    act(() => vi.advanceTimersByTime(SHOW_MS - 1));
    expect(notice).not.toHaveClass('fading');

    act(() => vi.advanceTimersByTime(1));
    expect(notice).toHaveClass('fading');
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(FADE_MS));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('closes at once when clicked', () => {
    const onDismiss = vi.fn();
    render(<FadingNotice message="안내" onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole('status'));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
