import type { ReactNode } from 'react';

interface Props {
  open: boolean;
  // Off while a draft is open, as the toolbar button was (D-13).
  disabled: boolean;
  onToggle: () => void;
  children: ReactNode;
}

// "내 낙서" in the profile menu (D-64): a tab that unfolds downward with the panel acting on doodles picked on the
// canvas.
export default function MineTab({ open, disabled, onToggle, children }: Props) {
  return (
    <div className="mine-tab">
      <button
        type="button"
        className="profile-menu-item"
        aria-expanded={open}
        disabled={disabled}
        onClick={onToggle}
      >
        내 낙서 <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && children}
    </div>
  );
}
