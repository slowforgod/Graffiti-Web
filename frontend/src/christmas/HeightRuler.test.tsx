import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HeightRuler from './HeightRuler';

describe('HeightRuler (W-08, AC-18)', () => {
  it('matches the tree height: a tick every 10 cm, a number every metre, placed by pixels per cm', () => {
    const { container } = render(<HeightRuler heightCm={300} pxPerCm={2} />);
    const ruler = screen.getByRole('img', { name: '트리 높이 3.0m' });
    expect(ruler).toHaveStyle({ height: '600px' });
    const ticks = container.querySelectorAll('.ruler-tick');
    expect(ticks).toHaveLength(31);
    expect([...container.querySelectorAll('.ruler-label')].map((l) => l.textContent)).toEqual(['0m', '1m', '2m', '3m']);
    expect(ticks[10]).toHaveStyle({ bottom: '200px' });
  });
});
