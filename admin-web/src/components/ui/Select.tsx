import { forwardRef, useId, type SelectHTMLAttributes } from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, helperText, hint, error, id, options, placeholder, className = '', ...rest },
  ref,
) {
  const resolvedHelper = helperText ?? hint;
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const helperId = resolvedHelper ? `${selectId}-helper` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-[var(--ink)]">
          {label}
          {rest.required && (
            <span className="ml-1 text-[var(--danger-text)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[40px] px-3 py-2 text-sm bg-[var(--surface-light)] text-[var(--ink)] border rounded-[var(--radius-md)] transition-colors duration-[var(--duration-fast)] disabled:bg-[#ebe7dc] disabled:text-[var(--ink-secondary)] ${
          error
            ? 'border-[var(--danger)]'
            : 'border-[var(--surface-border-strong)] hover:border-[var(--ink)]'
        } ${className}`}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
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
