import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  prefixText?: string;
  suffixText?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, prefixText, suffixText, helperText, className = '', id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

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
            ref={ref}
            className={`w-full rounded-lg border bg-surface-raised text-content placeholder:text-content-muted/70 text-sm h-9.5 px-3 transition-colors focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent disabled:opacity-60 disabled:bg-surface-subtle ${
              prefixText ? 'pl-8' : ''
            } ${suffixText ? 'pr-8' : ''} ${
              error
                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-border-strong'
            } ${className}`}
            {...props}
          />
          {suffixText && (
            <span className="absolute right-3 text-content-muted text-xs select-none pointer-events-none font-medium">
              {suffixText}
            </span>
          )}
        </div>
        {error && <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-1">{error}</p>}
        {helperText && !error && (
          <p className="text-[11px] text-content-muted mt-1">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
