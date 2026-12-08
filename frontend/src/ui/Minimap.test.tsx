import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Minimap from './Minimap';

const config = { width: 7680, height: 4320, cellSize: 48 };
const view = { x: 0, y: 0, w: 1920, h: 1080 };

describe('Minimap folding', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('folds into a button and opens again', () => {
    render(<Minimap config={config} cells={null} view={view} />);
    expect(screen.getByRole('img', { name: '미니맵' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '미니맵 접기' }));
    expect(screen.queryByRole('img', { name: '미니맵' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '미니맵 펴기' }));
    expect(screen.getByRole('img', { name: '미니맵' })).toBeInTheDocument();
  });

  it('starts folded on a phone so it does not cover the tools', () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Minimap config={config} cells={null} view={view} />);
    expect(screen.queryByRole('img', { name: '미니맵' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '미니맵 펴기' })).toBeInTheDocument();
  });
});
