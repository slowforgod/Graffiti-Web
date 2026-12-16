import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MiniTree from './MiniTree';

describe('MiniTree (W-08, AC-18)', () => {
  it('jumps to the height that was pressed', () => {
    const onJump = vi.fn();
    render(<MiniTree heightCm={300} onJump={onJump} />);
    const button = screen.getByRole('button', { name: '작은 트리 3.0m, 누른 높이로 이동' });
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ top: 100, height: 200 } as DOMRect);

    fireEvent.click(button, { clientY: 150 });
    expect(onJump).toHaveBeenLastCalledWith(225);
    fireEvent.click(button, { clientY: 300 });
    expect(onJump).toHaveBeenLastCalledWith(0);
    fireEvent.click(button, { clientY: 90 });
    expect(onJump).toHaveBeenLastCalledWith(300);
  });
});
