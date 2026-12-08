import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Doodle } from '../canvas/doodles';
import TopLiked from './TopLiked';

// Konva needs a real canvas; the list itself is what is checked here.
vi.mock('../admin/DoodlePreview', () => ({ default: () => <span>그림</span> }));

const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function drawing(id: string, likes: number): Doodle {
  return { id, kind: 'DRAWING', bbox: { x: 10, y: 10, w: 20, h: 20 }, likes, payload: { v: 1, strokes: [] } };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('TopLiked (D-50)', () => {
  it('opens a tab of the most liked doodles, takes the view to one, and closes again', async () => {
    fetchMock.mockResolvedValue(json({ pageId: '6', doodles: [drawing('9', 4), drawing('3', 2)] }));
    const onPick = vi.fn();
    render(<TopLiked pageId="6" palette={['#000000']} onPick={onPick} />);
    const open = screen.getByRole('button', { name: /공감 많이 받은 낙서/ });
    expect(open).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(open);
    expect(fetchMock).toHaveBeenCalledWith('/api/pages/6/doodles/top', expect.anything());
    const first = await screen.findByRole('button', { name: '1위, 좋아요 4개' });
    expect(first).toHaveTextContent('4 ❤️');
    expect(screen.getByRole('button', { name: '2위, 좋아요 2개' })).toBeInTheDocument();

    await userEvent.click(first);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: '9' }));

    await userEvent.click(open);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('says so when nothing is liked yet', async () => {
    fetchMock.mockResolvedValue(json({ pageId: '6', doodles: [] }));
    render(<TopLiked pageId="6" palette={['#000000']} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /공감 많이 받은 낙서/ }));
    expect(await screen.findByText('아직 공감 받은 낙서가 없어요.')).toBeInTheDocument();
  });
});
