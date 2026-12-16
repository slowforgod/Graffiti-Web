import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChristmasRoot from './ChristmasRoot';

vi.mock('./TreeScreen', () => ({ default: () => <p>tree screen</p> }));
vi.mock('./admin/WishAdminScreen', () => ({ default: () => <p>wish admin screen</p> }));

describe('ChristmasRoot (W-02)', () => {
  it('shows the tree at /christmas', async () => {
    render(<ChristmasRoot path="/christmas" />);
    expect(await screen.findByText('tree screen')).toBeInTheDocument();
  });

  it('shows the wish admin screen at /christmas/admin', async () => {
    render(<ChristmasRoot path="/christmas/admin" />);
    expect(await screen.findByText('wish admin screen')).toBeInTheDocument();
    expect(screen.queryByText('tree screen')).not.toBeInTheDocument();
  });
});
