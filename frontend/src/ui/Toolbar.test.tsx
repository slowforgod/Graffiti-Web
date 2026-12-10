import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TEST_CONFIG } from '../canvas/testConfig';
import type { Tool } from '../tools/useDraft';
import type { DrawAccess } from './Toolbar';
import Toolbar from './Toolbar';

function show(
  access: DrawAccess,
  draftKind: 'DRAWING' | 'TEXT' | null = null,
  tool: Tool = 'move',
  history: { onUndo?: () => void; onRedo?: () => void } = {},
  color: number | string = 0,
) {
  const onTool = vi.fn();
  const onStart = vi.fn();
  const onFont = vi.fn();
  const onWidth = vi.fn();
  const onColor = vi.fn();
  render(
    <Toolbar
      config={TEST_CONFIG}
      access={access}
      tool={tool}
      onTool={onTool}
      onStart={onStart}
      draftKind={draftKind}
      color={color}
      onColor={onColor}
      width={4}
      onWidth={onWidth}
      fontSize={24}
      onFontSize={vi.fn()}
      font="pretendard"
      onFont={onFont}
      onUndo={history.onUndo}
      onRedo={history.onRedo}
    />,
  );
  return { onTool, onStart, onFont, onWidth, onColor };
}

describe('Toolbar', () => {
  it('asks a visitor to become a guest when a drawing tool is picked, naming the tool (D-68)', async () => {
    const { onTool, onStart } = show('anonymous');
    await userEvent.click(screen.getByRole('button', { name: '펜' }));
    expect(onStart).toHaveBeenCalledWith('pen');
    expect(onTool).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: '이동' }));
    expect(onTool).toHaveBeenCalledWith('move');
  });

  it('turns the drawing tools off for banned users and while connecting', () => {
    show('banned');
    expect(screen.getByRole('button', { name: '펜' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '텍스트' })).toBeDisabled();
    expect(screen.getByText('이용이 제한된 계정이에요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '이동' })).toBeEnabled();
  });

  it('keeps the other kind of tool off while a draft is open (D-10)', () => {
    show('ok', 'DRAWING', 'pen');
    expect(screen.getByRole('button', { name: '텍스트' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '펜' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '지우개' })).toBeEnabled();
  });

  it('keeps the eraser off while a text is open (D-10)', () => {
    show('ok', 'TEXT', 'text');
    expect(screen.getByRole('button', { name: '지우개' })).toBeDisabled();
  });

  it('shows the tools as pictures, the eraser among them', async () => {
    const { onTool } = show('ok');
    for (const name of ['이동', '펜', '지우개', '텍스트']) {
      expect(screen.getByRole('button', { name }).querySelector('img')).not.toBeNull();
    }
    await userEvent.click(screen.getByRole('button', { name: '지우개' }));
    expect(onTool).toHaveBeenCalledWith('eraser');
  });

  it('sets the pen width with a slider over the configured range', () => {
    const { onWidth } = show('ok', null, 'pen');
    const slider = screen.getByRole('slider', { name: /굵기/ });
    expect(slider).toHaveAttribute('min', String(TEST_CONFIG.strokeWidthMin));
    expect(slider).toHaveAttribute('max', String(TEST_CONFIG.strokeWidthMax));
    expect(slider).toHaveValue('4');
    expect(screen.getByText('4px')).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '11' } });
    expect(onWidth).toHaveBeenCalledWith(11);
  });

  it('shows no width slider for moving or text', () => {
    show('ok', null, 'text');
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('gives the eraser a width slider of its own (D-56)', () => {
    const { onWidth } = show('ok', 'DRAWING', 'eraser');
    const slider = screen.getByRole('slider');
    expect(slider).toHaveValue('4');
    fireEvent.change(slider, { target: { value: '6' } });
    expect(onWidth).toHaveBeenCalledWith(6);
  });

  it.each<Tool>(['pen', 'eraser'])('puts undo and redo next to the width with the %s (D-51)', async (tool) => {
    const onUndo = vi.fn();
    show('ok', 'DRAWING', tool, { onUndo });
    await userEvent.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(onUndo).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '다시 하기' })).toBeDisabled();
  });

  it('draws undo pointing left and redo as its mirror, not text arrows that curl down', () => {
    show('ok', 'DRAWING', 'pen');
    const undo = screen.getByRole('button', { name: '되돌리기' });
    const redo = screen.getByRole('button', { name: '다시 하기' });
    expect(undo).toHaveTextContent(/^$/);
    expect(undo.querySelector('svg')).not.toHaveClass('redo');
    expect(redo.querySelector('svg')).toHaveClass('redo');
  });

  it('shows no undo or redo for moving or text', () => {
    show('ok', null, 'text');
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();
  });

  it('puts the zoom buttons last and turns one off at its limit', async () => {
    const onIn = vi.fn();
    render(
      <Toolbar
        config={TEST_CONFIG}
        access="ok"
        tool="move"
        onTool={vi.fn()}
        onStart={vi.fn()}
        draftKind={null}
        color={0}
        onColor={vi.fn()}
        width={4}
        onWidth={vi.fn()}
        fontSize={24}
        onFontSize={vi.fn()}
        font="pretendard"
        onFont={vi.fn()}
        zoom={{ percent: 400, onIn: undefined, onOut: onIn }}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName('확대');
    expect(buttons.at(-2)).toHaveAccessibleName('축소');
    expect(screen.getByRole('button', { name: '확대' })).toBeDisabled();
    expect(screen.getByText('400%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '축소' }));
    expect(onIn).toHaveBeenCalled();
  });

  it('offers the configured palette (INV-10)', () => {
    show('ok', null, 'pen');
    // The twelve palette colours, then the free colour button (D-58).
    const swatches = screen.getAllByRole('radio', { name: /./ }).filter((r) => r.classList.contains('swatch'));
    expect(swatches).toHaveLength(13);
    expect(swatches[12]).toHaveAccessibleName('다른 색 고르기');
  });

  it('offers left, centre and right alignment for text with the picked one checked (D-60)', async () => {
    const onAlign = vi.fn();
    render(
      <Toolbar
        config={TEST_CONFIG}
        access="ok"
        tool="text"
        onTool={vi.fn()}
        onStart={vi.fn()}
        draftKind={null}
        color={0}
        onColor={vi.fn()}
        width={4}
        onWidth={vi.fn()}
        fontSize={24}
        onFontSize={vi.fn()}
        font="pretendard"
        onFont={vi.fn()}
        align="center"
        onAlign={onAlign}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: '글자 정렬' });
    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['왼쪽 정렬', '가운데 정렬', '오른쪽 정렬']);
    expect(screen.getByRole('radio', { name: '가운데 정렬' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: '오른쪽 정렬' }));
    expect(onAlign).toHaveBeenCalledWith('right');
  });

  it('lets the text size be typed, applying only whole sizes in range (D-59)', async () => {
    const onFontSize = vi.fn();
    render(
      <Toolbar
        config={TEST_CONFIG}
        access="ok"
        tool="text"
        onTool={vi.fn()}
        onStart={vi.fn()}
        draftKind={null}
        color={0}
        onColor={vi.fn()}
        width={4}
        onWidth={vi.fn()}
        fontSize={24}
        onFontSize={onFontSize}
        font="pretendard"
        onFont={vi.fn()}
      />,
    );
    const input = screen.getByRole('spinbutton', { name: '글자 크기' });
    expect(input).toHaveValue(24);
    await userEvent.clear(input);
    await userEvent.type(input, '137');
    // "1" is below the least size 10 and waits; "13" and "137" apply as they are typed.
    expect(onFontSize.mock.calls.map((c) => c[0])).toEqual([13, 137]);
    await userEvent.clear(input);
    await userEvent.type(input, '9999');
    expect(onFontSize).not.toHaveBeenCalledWith(9999);
    fireEvent.blur(input);
    // The size in use comes back when the box is left.
    expect(input).toHaveValue(24);
  });

  it('shows each font as a picture next to the size and picks one (13)', async () => {
    const { onFont } = show('ok', null, 'text');
    const button = screen.getByRole('button', { name: '글꼴: Pretendard' });
    expect(button.querySelector('img')).not.toBeNull();
    await userEvent.click(button);
    const options = screen.getAllByRole('option', { name: /./ }).filter((o) => o.tagName === 'LI');
    expect(options.map((o) => o.textContent)).toEqual(['Pretendard', '고운돋움', '갈무리', '잘난체', '교보 손글씨', '카페24 써라운드']);
    for (const o of options) {
      expect(o.querySelector('img')).not.toBeNull();
    }
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('option', { name: '잘난체' }));
    expect(onFont).toHaveBeenCalledWith('jalnan');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('moves through the fonts with the keyboard and closes on Escape', async () => {
    const { onFont } = show('ok', null, 'text');
    await userEvent.click(screen.getByRole('button', { name: '글꼴: Pretendard' }));
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onFont).toHaveBeenCalledWith('galmuri');
    await userEvent.click(screen.getByRole('button', { name: '글꼴: Pretendard' }));
    await userEvent.keyboard('{ArrowUp}{Escape}');
    expect(onFont).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('leaves out fonts the server lists but this build has no files for', async () => {
    render(
      <Toolbar
        config={{ ...TEST_CONFIG, fonts: ['comic-sans', 'jalnan'] }}
        access="ok"
        tool="text"
        onTool={vi.fn()}
        onStart={vi.fn()}
        draftKind={null}
        color={0}
        onColor={vi.fn()}
        width={4}
        onWidth={vi.fn()}
        fontSize={24}
        onFontSize={vi.fn()}
        font="jalnan"
        onFont={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '글꼴: 잘난체' }));
    expect(screen.getAllByRole('option').filter((o) => o.tagName === 'LI')).toHaveLength(1);
  });

  it('marks the free colour as the one in use and keeps palette picks as indices (D-58)', async () => {
    const { onColor } = show('ok', null, 'pen', {}, '#12AB9F80');
    expect(screen.getByRole('radio', { name: '다른 색 고르기' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '검정' })).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(screen.getByRole('radio', { name: '빨강' }));
    expect(onColor).toHaveBeenCalledWith(2);
  });
});
