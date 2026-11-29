import { forwardRef, useId, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, hint, error, id, className = '', ...rest },
  ref,
) {
  const resolvedHelper = helperText ?? hint;
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = resolvedHelper ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--ink)]">
          {label}
          {rest.required && (
            <span className="ml-1 text-[var(--danger-text)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[40px] px-3 py-2 text-sm bg-[var(--surface-light)] text-[var(--ink)] placeholder:text-[var(--muted)] border rounded-[var(--radius-md)] transition-colors duration-[var(--duration-fast)] disabled:bg-[#ebe7dc] disabled:text-[var(--ink-secondary)] ${
          error
            ? 'border-[var(--danger)]'
            : 'border-[var(--surface-border-strong)] hover:border-[var(--ink)]'
        } ${className}`}
        {...rest}
      />
      {error && (
        <p id={errorId} role="alert" className="m-0 text-xs font-medium text-[var(--danger-text)]">
          {error}
        </p>
      )}
      {resolvedHelper && !error && (
        <p id={helperId} className="m-0 text-xs text-[var(--ink-secondary)]">
          {resolvedHelper}
        </p>
      )}
    </div>
  );
});
