import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
