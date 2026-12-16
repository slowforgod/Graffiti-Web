import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MyWishes from './MyWishes';
import type { MyWishes as Mine } from './wishApi';

const mine: Mine = {
  limit: 3,
  used: 2,
  wishes: [
    { id: '101', text: '가족 모두 건강하기', status: 'ACTIVE' },
    { id: '130', text: '<b>숨김</b>', status: 'HIDDEN' },
  ],
};

function setup(phase: 'BEFORE' | 'OPEN' | 'CLOSED' = 'OPEN') {
  const props = {
    mine,
    phase,
    guest: true,
    onEdit: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(undefined),
    onWipe: vi.fn().mockResolvedValue(undefined),
  };
  render(<MyWishes {...props} />);
  return props;
}

describe('MyWishes', () => {
  it('lists my wishes, the hidden one marked and without buttons (W-05)', () => {
    setup();
    expect(screen.getByText('2/3')).toBeInTheDocument();
    const [active, hidden] = screen.getAllByRole('listitem');
    expect(within(active!).getByRole('button', { name: '고치기' })).toBeInTheDocument();
    expect(within(active!).getByRole('button', { name: '지우기' })).toBeInTheDocument();
    expect(hidden).toHaveTextContent('숨겨진 소원');
    expect(hidden).toHaveTextContent('<b>숨김</b>');
    expect(within(hidden!).queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks before deleting and then deletes', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '지우기' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: '이 소원을 지울까요?' })).getByRole('button', { name: '예' }));
    expect(props.onDelete).toHaveBeenCalledWith('101');
  });

  it('hands the wish to edit', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    expect(props.onEdit).toHaveBeenCalledWith(mine.wishes[0]);
  });

  it('allows deleting but not editing after closing (W-12, AC-29)', () => {
    setup('CLOSED');
    expect(screen.queryByRole('button', { name: '고치기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지우기' })).toBeInTheDocument();
  });

  it('clears this browser\'s records after a confirmation naming wishes too (W-13)', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '이 기기 기록 모두 지우기' }));
    const dialog = screen.getByRole('alertdialog', { name: '이 기기 기록을 모두 지울까요?' });
    expect(dialog).toHaveTextContent('이 브라우저에서 그린 낙서, 누른 좋아요, 건 소원이 모두 지워지고 되돌릴 수 없어요.');
    await userEvent.click(within(dialog).getByRole('button', { name: '예' }));
    expect(props.onWipe).toHaveBeenCalled();
  });
});
