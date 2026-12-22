import { useAuth } from '@/context/AuthContext';
import React, { useEffect, useId, useRef } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  framedBody?: boolean;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  framedBody,
  children,
  maxWidth,
  size,
}) => {
  const effectiveMaxWidth = size || maxWidth || 'md';
  const { isLocked } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const { t } = useTranslation();

  useEffect(() => {
    const element = dialog.current;
    if (isLocked || !isOpen || !element) return;
    element.showModal();
    return () => element.close();
  }, [isOpen, isLocked]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md sm:max-w-lg',
    lg: 'max-w-lg sm:max-w-xl md:max-w-2xl',
    xl: 'max-w-xl sm:max-w-2xl md:max-w-3xl',
    '2xl': 'max-w-2xl sm:max-w-3xl md:max-w-4xl',
    '3xl': 'max-w-3xl sm:max-w-4xl md:max-w-5xl',
    '4xl': 'max-w-4xl sm:max-w-5xl md:max-w-6xl',
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}
      className={`workspace-dialog w-full ${maxWidthClasses[effectiveMaxWidth]} border border-border bg-surface-raised text-content shadow-2xl`}
    >
      <div className="flex max-h-[92dvh] flex-col">
        {/* Header */}
        <div className="dialog-heading flex shrink-0 items-center gap-3 justify-between px-5 sm:px-6 py-3.5 border-b border-border bg-surface-subtle/70">
          <div className="min-w-0"><h3 id={heading} className="text-sm sm:text-base font-bold text-content tracking-tight">
            {title}
          </h3>
          {subtitle && <div className="mt-1 text-xs text-content-muted">{subtitle}</div>}</div>
          <button
            type="button" onClick={onClose}
            className="shrink-0 p-2.5 rounded-lg text-content-muted hover:text-content hover:bg-surface-raised border border-transparent hover:border-border transition-colors"
            aria-label={t('btn.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {framedBody ? children : <div className="dialog-body p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 overflow-y-auto overscroll-contain flex-1 text-content">
          {children}
        </div>}
      </div>
    </dialog>
  );
};
