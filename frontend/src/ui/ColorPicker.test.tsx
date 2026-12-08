import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ColorPicker from './ColorPicker';

function show(value = '#E53935', selected = false) {
  const onChange = vi.fn();
  render(<ColorPicker value={value} selected={selected} minAlpha={26} onChange={onChange} />);
  return { onChange };
}

// jsdom lays nothing out: give an element a box so pointer positions mean something.
function box(el: Element, width: number, height: number) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: width, bottom: height, width, height, x: 0, y: 0, toJSON: () => ({}),
  });
}

beforeEach(() => {
  // jsdom has no PointerEvent; a MouseEvent carries the coordinates the picker reads.
  vi.stubGlobal('PointerEvent', MouseEvent);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as unknown as { EyeDropper?: unknown }).EyeDropper;
});

describe('ColorPicker (D-58)', () => {
  it('opens on the colour in use and closes with Escape', async () => {
    show();
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    expect(screen.getByRole('textbox', { name: '색 코드' })).toHaveValue('E53935');
    expect(screen.getByRole('slider', { name: '불투명도' })).toHaveAttribute('aria-valuenow', '100');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('picks saturation and brightness from the square', async () => {
    const { onChange } = show('#FF0000');
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    const square = screen.getByRole('slider', { name: '채도와 밝기' });
    box(square, 200, 200);
    // Left edge: no saturation; half way down: half brightness.
    fireEvent.pointerDown(square, { clientX: 0, clientY: 100, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('#808080');
    fireEvent.pointerDown(square, { clientX: 200, clientY: 0, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('#FF0000');
  });

  it('turns the hue and keeps opacity at or above the least alpha', async () => {
    const { onChange } = show('#FF0000');
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    const hue = screen.getByRole('slider', { name: '색조' });
    box(hue, 120, 14);
    fireEvent.pointerDown(hue, { clientX: 40, clientY: 7, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('#00FF00');

    const alpha = screen.getByRole('slider', { name: '불투명도' });
    box(alpha, 120, 14);
    fireEvent.pointerDown(alpha, { clientX: 60, clientY: 7, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('#00FF0080');
    fireEvent.pointerDown(alpha, { clientX: 0, clientY: 7, pointerId: 1 });
    // The least whole percent at or above alpha 26 is 11%, alpha 28.
    expect(onChange).toHaveBeenLastCalledWith('#00FF001C');
  });

  it('takes a typed hex code', async () => {
    const { onChange } = show();
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    const hex = screen.getByRole('textbox', { name: '색 코드' });
    await userEvent.clear(hex);
    await userEvent.type(hex, '12ab9f{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('#12AB9F');
  });

  it('offers the eyedropper only where the browser has one', async () => {
    show();
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    expect(screen.queryByRole('button', { name: '화면에서 색 따오기' })).toBeNull();
  });

  it('takes the colour the eyedropper picks', async () => {
    (window as unknown as { EyeDropper: unknown }).EyeDropper = class {
      open() {
        return Promise.resolve({ sRGBHex: '#1e88e5' });
      }
    };
    const { onChange } = show();
    await userEvent.click(screen.getByRole('radio', { name: '다른 색 고르기' }));
    await userEvent.click(screen.getByRole('button', { name: '화면에서 색 따오기' }));
    expect(onChange).toHaveBeenLastCalledWith('#1E88E5');
  });
});
