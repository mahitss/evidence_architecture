import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

export function Drawer({ open, onClose, title, description, children }: DrawerProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className="w-full max-w-lg h-full overflow-y-auto bg-[var(--surface-light)] text-[var(--ink)] border-l border-[var(--border)] p-6 shadow-2xl flex flex-col gap-5"
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[var(--surface-border-subtle)]">
          <div>
            <h2 id={titleId} className="m-0 text-xl font-semibold text-[var(--ink)]">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-1 mb-0 font-mono text-xs text-[var(--ink-secondary)]">
                {description}
              </p>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close drawer">
            &times;
          </Button>
        </div>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
