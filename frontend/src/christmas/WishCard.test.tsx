import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WishCard from './WishCard';

describe('WishCard (W-07, AC-12)', () => {
  it.each(['<script>alert(1)</script>', '<img src=x onerror=alert(1)>'])('shows %s as plain text', (text) => {
    const { container } = render(<WishCard text={text} mine={false} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(container.querySelector('script, img[onerror]')).toBeNull();
    expect(container.querySelectorAll('*').length).toBe(2);
  });

  it('marks my own card (AC-17)', () => {
    render(<WishCard text="가족 모두 건강하기" mine />);
    expect(screen.getByRole('article', { name: '내 소원' })).toHaveTextContent('가족 모두 건강하기');
  });

  it('does not mark another person\'s card', () => {
    render(<WishCard text="취직하기" mine={false} />);
    expect(screen.queryByRole('article', { name: '내 소원' })).not.toBeInTheDocument();
  });
});

// jsdom has no layout, so the card's size and how tall the text grows with the font are stubbed: 50 letters that
// need 130px at 18px in a 110px frame, like the case QA found clipped on a 390px phone (AC-20).
describe('WishCard fits its text in the card (AC-20)', () => {
  afterEach(() => vi.restoreAllMocks());

  function layout(textPxAt18: number) {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(110);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
      const p = this.querySelector('p');
      const px = p === null ? 18 : parseFloat(p.style.fontSize || '18');
      return 20 + textPxAt18 * (px / 18) * (px / 18);
    });
  }

  it('makes long text smaller until the whole wish shows', () => {
    layout(130);
    render(<WishCard text={'🎄'.repeat(50)} mine={false} />);
    const p = screen.getByText('🎄'.repeat(50));
    const px = parseFloat(p.style.fontSize);
    expect(px).toBeLessThan(18);
    expect(20 + 130 * (px / 18) ** 2).toBeLessThanOrEqual(110);
  });

  it('keeps short text at the normal size', () => {
    layout(40);
    render(<WishCard text="취직하기" mine={false} />);
    expect(parseFloat(screen.getByText('취직하기').style.fontSize || '18')).toBe(18);
  });
});
