import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  prefixText?: React.ReactNode;
  suffixText?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, prefixText, suffixText, helperText, className = '', id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hintId = error || helperText ? `${inputId}-hint` : undefined;

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-content mb-1.5"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {prefixText && (
            <span className="absolute left-3 text-content-muted text-xs sm:text-sm select-none pointer-events-none font-medium">
              {prefixText}
            </span>
          )}
          <input
            id={inputId}
            inputMode={props.type === 'number' ? (props.step === '1' ? 'numeric' : 'decimal') : undefined}
            ref={ref}
            className={`w-full rounded-lg border bg-surface-raised text-content placeholder:text-content-muted/70 text-sm h-10 px-3 transition-colors focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent disabled:opacity-60 disabled:bg-surface-subtle ${
              prefixText ? 'pl-8' : ''
            } ${suffixText ? 'pr-8' : ''} ${
              error
                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-border-strong'
            } ${className}`}
            {...props}
            aria-invalid={error ? true : props['aria-invalid']}
            aria-describedby={[props['aria-describedby'], hintId].filter(Boolean).join(' ') || undefined}
          />
          {suffixText && (
            <span className="absolute right-3 text-content-muted text-xs select-none pointer-events-none font-medium">
              {suffixText}
            </span>
          )}
        </div>
        {error && <p id={hintId} className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-1">{error}</p>}
        {helperText && !error && (
          <p id={hintId} className="text-[11px] text-content-muted mt-1">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
