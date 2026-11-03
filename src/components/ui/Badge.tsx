import React from 'react';

export type PillVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'brand';
export type PillSize = 'sm' | 'md' | 'lg';

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  variant?: PillVariant;
  size?: PillSize;
  isInteractive?: boolean;
  tabular?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLSpanElement>) => void;
}

export const Pill: React.FC<PillProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  isInteractive = false,
  tabular = false,
  className = '',
  onClick,
  ...rest
}) => {
  // WCAG compliant typography & dimensions:
  // - sm: min-height 28px, text-xs (12px), py-1 px-2.5 (10px)
  // - md: min-height 32px, text-xs (12px), py-1.5 px-3 (12px)
  // - lg: min-height 36px, text-sm (14px), py-2 px-3.5 (14px)
  // - If interactive: min-h-[44px] touch target wrapper or flex centered
  const sizeClasses = {
    sm: 'text-xs min-h-[28px] py-1 px-2.5',
    md: 'text-xs min-h-[30px] py-1.5 px-3',
    lg: 'text-sm min-h-[36px] py-2 px-3.5',
  };

  const interactiveClasses = isInteractive || Boolean(onClick)
    ? 'cursor-pointer select-none active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent min-h-[44px] flex items-center justify-center'
    : 'inline-flex items-center justify-center';

  // High contrast and dark-mode safe variant classes
  const variantClasses = {
    neutral: 'bg-surface-subtle text-content border border-border dark:bg-surface-raised dark:border-border-strong',
    brand: 'bg-accent/15 text-content dark:bg-accent/25 border border-accent/30 font-semibold',
    accent: 'bg-accent text-accent-text border border-accent font-semibold shadow-2xs',
    success: 'bg-emerald-100 text-emerald-950 border border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700 font-semibold',
    warning: 'bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700 font-semibold',
    danger: 'bg-rose-100 text-rose-950 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700 font-semibold',
    info: 'bg-sky-100 text-sky-950 border border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700 font-semibold',
  };

  const tabularClass = tabular ? 'tabular-nums tracking-tight font-medium' : '';

  return (
    <span
      role={isInteractive || onClick ? 'button' : undefined}
      tabIndex={isInteractive || onClick ? 0 : undefined}
      onClick={onClick}
      className={`rounded-full font-medium transition-colors ${interactiveClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${tabularClass} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
};

// Backward-compatible alias for existing Badge consumers
export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';
  size?: 'xs' | 'sm';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'sm',
  className = '',
}) => {
  return (
    <Pill
      variant={variant}
      size={size === 'xs' ? 'sm' : 'md'}
      className={className}
    >
      {children}
    </Pill>
  );
};
