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
          <label htmlFor={inputId} className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {prefixText && (
            <span className="absolute left-3 text-neutral-400 dark:text-neutral-500 text-xs sm:text-sm select-none pointer-events-none">
              {prefixText}
            </span>
          )}
          <input
            id={inputId}
            ref={ref}
            className={`w-full rounded-lg border bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 text-sm h-9 px-3 transition-colors focus:outline-none focus:ring-1 focus:ring-brand-500 focus:border-brand-500 disabled:opacity-60 disabled:bg-neutral-50 dark:disabled:bg-neutral-800 ${
              prefixText ? 'pl-8' : ''
            } ${suffixText ? 'pr-8' : ''} ${
              error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500' : 'border-neutral-300 dark:border-neutral-700'
            } ${className}`}
            {...props}
          />
          {suffixText && (
            <span className="absolute right-3 text-neutral-400 dark:text-neutral-500 text-xs select-none pointer-events-none">
              {suffixText}
            </span>
          )}
        </div>
        {error && <p className="text-[11px] text-rose-500 mt-0.5">{error}</p>}
        {helperText && !error && <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

