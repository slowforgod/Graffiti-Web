import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import WishComposer from './WishComposer';

const field = () => screen.getByRole('textbox', { name: '소원' });

describe('WishComposer', () => {
  it('counts what is left and stops at the limit (W-04)', async () => {
    render(<WishComposer mode="create" maxLength={5} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const send = screen.getByRole('button', { name: '소원 걸기' });
    expect(send).toBeDisabled();
    await userEvent.type(field(), '  건강🎄 ');
    expect(screen.getByText('3/5')).toBeInTheDocument();
    expect(send).toBeEnabled();
    await userEvent.type(field(), '하세요');
    expect(screen.getByText('7/5')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('5자까지 쓸 수 있어요.');
    expect(send).toBeDisabled();
  });

  it('sends the wish and closes on success', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<WishComposer mode="create" maxLength={50} onSubmit={onSubmit} onCancel={vi.fn()} />);
    await userEvent.type(field(), '가족 모두 건강하기{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('가족 모두 건강하기');
  });

  it('turns the button back on and asks to try again when the answer never came', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    render(<WishComposer mode="create" maxLength={50} onSubmit={onSubmit} onCancel={vi.fn()} />);
    await userEvent.type(field(), '취직하기');
    await userEvent.click(screen.getByRole('button', { name: '소원 걸기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('걸지 못했어요. 다시 시도해 주세요.');
    expect(screen.getByRole('button', { name: '소원 걸기' })).toBeEnabled();
  });

  it('shows the server\'s words for a refusal (AC-25)', async () => {
    const busy = new ApiError(429, 'WISH_BUSY', '지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요', { retryAfterSec: 12 });
    const onSubmit = vi.fn().mockRejectedValue(busy);
    render(<WishComposer mode="create" maxLength={50} onSubmit={onSubmit} onCancel={vi.fn()} />);
    await userEvent.type(field(), '취직하기');
    await userEvent.click(screen.getByRole('button', { name: '소원 걸기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요');
  });

  it('starts from the old text when editing and asks for one line', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WishComposer mode="edit" initialText="건강하기" maxLength={50} onSubmit={onSubmit} onCancel={vi.fn()} />,
    );
    expect(field()).toHaveValue('건강하기');
    await userEvent.type(field(), '{Shift>}{Enter}{/Shift}x');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('줄바꿈 없이 한 줄로 써 주세요.'));
    expect(screen.getByRole('button', { name: '고치기' })).toBeDisabled();
  });
});
