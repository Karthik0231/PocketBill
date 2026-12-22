import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'gold';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'pb-button inline-flex items-center justify-center font-semibold transition-colors duration-150 select-none rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.985] cursor-pointer';

  const sizeClasses = {
    xs: 'px-2.5 py-1 text-xs h-7 min-w-[28px] gap-1',
    sm: 'px-3 py-1.5 text-xs h-8 min-w-[32px] gap-1.5',
    md: 'px-4 py-2 text-sm h-10 min-w-[40px] gap-2',
    lg: 'px-5 py-2.5 text-sm h-11 min-w-[48px] gap-2',
  };

  const variantClasses = {
    primary:
      'bg-accent hover:bg-accent-hover text-accent-text border border-accent shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
    secondary:
      'bg-surface-subtle hover:bg-border/60 text-content border border-border',
    outline:
      'bg-surface-raised border border-border-strong hover:bg-surface-subtle text-content',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white border border-rose-700/40 shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
    ghost:
      'bg-transparent hover:bg-surface-subtle text-content-muted hover:text-content border border-transparent',
    gold:
      'bg-gold-500 hover:bg-gold-600 text-neutral-950 font-semibold border border-gold-600/30 shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
  };

  return (
    <button
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      data-variant={variant}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};
