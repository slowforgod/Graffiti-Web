import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DraftActions from './DraftActions';
import DraftMoveHandle from './DraftMoveHandle';

const viewport = { x: 0, y: 0, scale: 1 };
const screenSize = { width: 1920, height: 1080 };
const box = { x: 400, y: 400, w: 512, h: 512 };

describe('draft buttons (D-48)', () => {
  it('shows ✓ for post and ✗ for cancel at full size', () => {
    render(<DraftActions bounds={box} viewport={viewport} screen={screenSize} onPublish={vi.fn()} onCancel={vi.fn()} />);
    const post = screen.getByRole('button', { name: '게시' });
    const cancel = screen.getByRole('button', { name: '취소' });
    expect(post).toHaveTextContent('✓');
    expect(cancel).toHaveTextContent('✗');
    expect(post.style.width).toBe('32px');
    expect(cancel.style.height).toBe('32px');
  });

  it('draws ✓, ✗ and the move handle smaller by the given scale', () => {
    render(
      <>
        <DraftActions bounds={box} viewport={viewport} screen={screenSize} scale={0.5} onCancel={vi.fn()} />
        <DraftMoveHandle bounds={box} viewport={viewport} screen={screenSize} scale={0.5} onMove={vi.fn()} onMoveEnd={vi.fn()} />
      </>,
    );
    expect(screen.getByRole('button', { name: '게시' }).style.width).toBe('16px');
    expect(screen.getByRole('button', { name: '취소' }).style.height).toBe('16px');
    expect(screen.getByRole('button', { name: '낙서 옮기기' }).style.width).toBe('16px');
  });
});
