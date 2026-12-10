import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Doodle } from '../canvas/doodles';
import LikeLayer from './LikeLayer';

function drawing(id: string, likes?: number): Doodle {
  return { id, kind: 'DRAWING', bbox: { x: 100, y: 100, w: 50, h: 40 }, likes, payload: { v: 1, strokes: [] } };
}

const viewport = { x: 0, y: 0, scale: 1 };
const size = { width: 1920, height: 1080 };

describe('LikeLayer (D-49, D-50)', () => {
  it('shows the count left of ❤️ under each liked doodle and marks the ones I like', () => {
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
    expect(mine).toHaveTextContent(/^3❤️$/);
    expect(mine).toHaveAttribute('aria-pressed', 'true');
    expect(mine.style.left).toBe('100px');
    expect(mine.style.top).toBe('142px');
    // Nobody liked 2 and it is not picked: no button.
    expect(screen.getAllByRole('button')).toHaveLength(1);

    fireEvent.click(mine);
    expect(onToggle).toHaveBeenCalledWith('1');
  });

  it('shows a button on the picked doodle even with no likes', () => {
    const onToggle = vi.fn();
    render(
      <LikeLayer doodles={[drawing('2')]} viewport={viewport} screen={size} liked={new Set()} pickedId="2" onToggle={onToggle} />,
    );
    const button = screen.getByRole('button', { name: '좋아요' });
    expect(button).toHaveTextContent(/^❤️$/);
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith('2');
  });

  it('asks a visitor to become a guest (D-68), and shows only the count to someone who may not like', () => {
    const onStart = vi.fn();
    const { rerender } = render(
      <LikeLayer doodles={[drawing('1', 2)]} viewport={viewport} screen={size} liked={new Set()} onStart={onStart} />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onStart).toHaveBeenCalled();

    rerender(<LikeLayer doodles={[drawing('1', 2)]} viewport={viewport} screen={size} liked={new Set()} />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('shows only the picked doodle when zoomed far out and leaves out doodles off the screen', () => {
    const { rerender } = render(
      <LikeLayer doodles={[drawing('1', 1)]} viewport={{ x: 0, y: 0, scale: 0.4 }} screen={size} liked={new Set()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    rerender(
      <LikeLayer
        doodles={[drawing('1', 1), drawing('2', 4)]}
        viewport={{ x: 0, y: 0, scale: 0.25 }}
        screen={size}
        liked={new Set()}
        pickedId="1"
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button')).toHaveTextContent(/^1❤️$/);

    rerender(
      <LikeLayer doodles={[drawing('1', 1)]} viewport={{ x: -5000, y: 0, scale: 1 }} screen={size} liked={new Set()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
