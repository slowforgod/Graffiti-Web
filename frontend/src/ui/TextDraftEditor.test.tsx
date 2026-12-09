import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TextDraftEditor from './TextDraftEditor';

const draft = { id: 't', kind: 'TEXT' as const, a: 'left' as const, ax: 100, raw: '너가 뭘 원하는지', text: '너가 뭘 원하는지', c: 0, f: 'jalnan', size: 40, x: 100, y: 200, w: 300, h: 40 };

describe('TextDraftEditor', () => {
  it('leaves room above and below the line so tall letters are not cut off', () => {
    render(<TextDraftEditor draft={draft} color="#000000" viewport={{ x: 10, y: 20, scale: 2 }} wrapWidth={512} onChange={vi.fn()} />);
    const box = screen.getByRole('textbox', { name: '낙서 글자' });
    // 40px letters at 200% are 80px; a quarter of that above and below.
    expect(box.style.paddingTop).toBe('20px');
    expect(box.style.paddingBottom).toBe('20px');
    // The line itself stays where the canvas will draw it: its top at y × scale + view offset.
    expect(box.style.top).toBe(`${200 * 2 + 20 - 20}px`);
    expect(box.style.height).toBe('80px');
  });

  it('shows what the author typed and is as wide as the wrap width, so it wraps where the sent text does (D-59)', () => {
    const wrapped = { ...draft, raw: '가나다라마', text: '가나다라\n마', w: 480, h: 80 };
    render(
      <TextDraftEditor draft={wrapped} color="#000000" viewport={{ x: 0, y: 0, scale: 0.5 }} wrapWidth={512} onChange={vi.fn()} />,
    );
    const box = screen.getByRole('textbox', { name: '낙서 글자' });
    expect(box).toHaveValue('가나다라마');
    expect(box.style.width).toBe('256px');
  });

  it('spans the wrap width around the centre or up to the right edge the text grows from (D-60)', () => {
    const centred = { ...draft, a: 'center' as const, ax: 400, x: 350, w: 100 };
    const { unmount } = render(
      <TextDraftEditor draft={centred} color="#000000" viewport={{ x: 0, y: 0, scale: 1 }} wrapWidth={512} onChange={vi.fn()} />,
    );
    let box = screen.getByRole('textbox', { name: '낙서 글자' });
    expect(box.style.left).toBe(`${400 - 256}px`);
    expect(box.style.textAlign).toBe('center');
    unmount();
    const right = { ...draft, a: 'right' as const, ax: 600, x: 500, w: 100 };
    render(<TextDraftEditor draft={right} color="#000000" viewport={{ x: 0, y: 0, scale: 1 }} wrapWidth={512} onChange={vi.fn()} />);
    box = screen.getByRole('textbox', { name: '낙서 글자' });
    expect(box.style.left).toBe(`${600 - 512}px`);
    expect(box.style.textAlign).toBe('right');
  });

  it('frames only the letters, not the wider area where the lines wrap', () => {
    const centred = { ...draft, a: 'center' as const, ax: 400, x: 380, w: 40, h: 40 };
    const { container } = render(
      <TextDraftEditor draft={centred} color="#000000" viewport={{ x: 0, y: 0, scale: 2 }} wrapWidth={512} onChange={vi.fn()} />,
    );
    const frame = container.querySelector<HTMLElement>('.text-draft-frame')!;
    expect(frame.style.left).toBe('760px');
    expect(frame.style.width).toBe('80px');
    // 40px letters at 200% with a quarter of that above and below.
    expect(frame.style.height).toBe(`${80 + 2 * 20}px`);
    expect(screen.getByRole('textbox', { name: '낙서 글자' }).style.width).toBe('1024px');
  });
});
