import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  className?: string;
  labelledBy: string;
  children: ReactNode;
}

/** Nativni modalni <dialog>: Esc i klik mimo okno ho zavrou. */
export function Dialog({ open, onClose, className = 'sheet', labelledBy, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      // 'close' chodi az po chvili - kdyz dialog zavrela aplikace (open=false), uz je to vyrizene
      // a nesmi to zavrit dialog, ktery se mezitim otevrel
      onClose={() => { if (open) onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      {children}
    </dialog>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return <button className="icon-btn" type="button" aria-label="Zavřít" onClick={onClose}>✕</button>;
}
