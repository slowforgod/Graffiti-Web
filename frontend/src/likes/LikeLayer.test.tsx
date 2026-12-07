import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Doodle } from '../canvas/doodles';
import LikeLayer from './LikeLayer';

function drawing(id: string, likes?: number): Doodle {
  return { id, kind: 'DRAWING', bbox: { x: 100, y: 100, w: 50, h: 40 }, likes, payload: { v: 1, strokes: [] } };
}

const viewport = { x: 0, y: 0, scale: 1 };
const size = { width: 1920, height: 1080 };

describe('LikeLayer (D-49)', () => {
  it('shows 👍 with its count under each doodle and marks the ones I like', () => {
    const onToggle = vi.fn();
    render(
      <LikeLayer
        doodles={[drawing('1', 3), drawing('2')]}
        viewport={viewport}
        screen={size}
        liked={new Set(['1'])}
        onToggle={onToggle}
      />,
    );

    const mine = screen.getByRole('button', { name: '좋아요 취소' });
    expect(mine).toHaveTextContent('👍3');
    expect(mine).toHaveAttribute('aria-pressed', 'true');
    expect(mine.style.left).toBe('100px');
    expect(mine.style.top).toBe('142px');
    const other = screen.getByRole('button', { name: '좋아요' });
    expect(other).toHaveTextContent(/^👍$/);

    fireEvent.click(other);
    expect(onToggle).toHaveBeenCalledWith('2');
  });

  it('shows only liked doodles, without a button to press, to someone who may not like', () => {
    render(<LikeLayer doodles={[drawing('1', 2), drawing('2', 0)]} viewport={viewport} screen={size} liked={new Set()} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toBeDisabled();
    expect(buttons[0]).toHaveTextContent('2');
  });

  it('hides when zoomed far out and leaves out doodles off the screen', () => {
    const { rerender } = render(
      <LikeLayer doodles={[drawing('1', 1)]} viewport={{ x: 0, y: 0, scale: 0.4 }} screen={size} liked={new Set()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    rerender(
      <LikeLayer doodles={[drawing('1', 1)]} viewport={{ x: -5000, y: 0, scale: 1 }} screen={size} liked={new Set()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
