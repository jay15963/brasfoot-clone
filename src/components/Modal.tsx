import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { playClick } from '../lib/sound';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
};

export function Modal({ open, onClose, title, children, size = 'md' }: Props) {
  useEffect(() => {
    playClick();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const maxWidth = { sm: 420, md: 720, lg: 960, xl: 1140 }[size];

  return createPortal(
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ maxWidth }} onClick={(e) => e.stopPropagation()}>
        {title && (
          <div className="flex between" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: 0 }}>{title}</h2>
            <button className="ghost" onClick={onClose}>✕</button>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}

