import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  tone?: 'paper' | 'light';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export function Card({
  children,
  interactive = false,
  tone = 'light',
  padding = 'none',
  className = '',
  ...rest
}: CardProps) {
  const surface =
    tone === 'paper'
      ? 'bg-[var(--surface-card)] border-[var(--surface-border-subtle)]'
      : 'bg-white border-[var(--surface-border-subtle)]';

  const hover = interactive
    ? 'transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-card-hover)] hover:border-[var(--accent)]'
    : '';

  return (
    <div
      className={`border rounded-[var(--radius-md)] ${surface} ${PADDING_CLASSES[padding]} ${hover} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
