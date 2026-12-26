import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState, useEffect } from 'react';
import { Lock, Delete, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export const PinLockScreenModal: React.FC = () => {
  const { t: uiText } = useTranslation();
  const { isLocked, unlockWithPin, currentUser } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isLocked) {
      setPin('');
      setError('');
    }
  }, [isLocked]);

  // Support physical keyboard
  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (pin.length < 8) {
          setPin((prev) => prev + e.key);
          setError('');
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPin((prev) => prev.slice(0, -1));
        setError('');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleUnlock();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setPin('');
        setError('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, pin]);

  const handleDigitClick = (digit: string) => {
    if (pin.length < 8) {
      setPin((prev) => prev + digit);
      setError('');
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleUnlock = async () => {
    if (!pin) return;
    setIsSubmitting(true);
    setError('');
    const result = await unlockWithPin(pin);
    setIsSubmitting(false);
    if (!result.success) {
      setError(result.error || 'Incorrect PIN');
      setPin('');
    }
  };

  if (!isLocked) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="terminal-lock-title" className="fixed inset-0 z-50 flex items-start overflow-y-auto justify-center p-4 bg-[#121614]/95 backdrop-blur-md select-none animate-in fade-in duration-200">
      <div className="my-auto w-full max-w-sm flex flex-col items-center bg-surface-raised border border-border rounded-3xl p-6 sm:p-8 shadow-2xl">
        {/* Terminal Lock Icon */}
        <div className="w-16 h-16 rounded-2xl bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-700/30 flex items-center justify-center mb-4 shadow-inner">
          <Lock className="w-8 h-8" />
        </div>

        <h2 id="terminal-lock-title" className="text-xl font-bold text-content tracking-tight">
          {uiText('ui.terminal_locked')}
        </h2>
        <p className="text-xs text-content-muted mt-1 mb-6 text-center">
          {uiText('ui.enter_cashier_manager_or_owner_pin_to_resume')}
        </p>

        {/* PIN Dots Display */}
        <div className="flex items-center gap-3 mb-6">
          {[0, 1, 2, 3].map((idx) => {
            const hasDigit = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border transition-all ${
                  hasDigit
                    ? 'bg-emerald-600 border-emerald-600 scale-110 shadow-sm'
                    : 'border-border-strong bg-surface-subtle'
                }`}
              />
            );
          })}
        </div>

        {/* Error message */}
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-rose-500 font-semibold mb-4 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Numeric Keypad Grid */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[260px] mb-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigitClick(digit)}
              className="h-14 rounded-2xl bg-surface-subtle hover:bg-border/60 hover:text-content active:scale-95 text-lg font-bold text-content transition-all flex items-center justify-center shadow-sm"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError('');
            }}
            className="h-14 rounded-2xl bg-surface-subtle hover:bg-border/60 hover:text-content active:scale-95 text-xs font-bold uppercase tracking-wider text-content-muted transition-all flex items-center justify-center"
          >
            {uiText('btn.clear')}
          </button>
          <button
            type="button"
            onClick={() => handleDigitClick('0')}
            className="h-14 rounded-2xl bg-surface-subtle hover:bg-border/60 hover:text-content active:scale-95 text-lg font-bold text-content transition-all flex items-center justify-center shadow-sm"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-surface-subtle hover:bg-border/60 hover:text-content active:scale-95 text-neutral-600 dark:text-neutral-300 transition-all flex items-center justify-center"
            title={uiText('ui.delete_last_digit')}
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Submit Button */}
        <button
          type="button"
          onClick={handleUnlock}
          disabled={pin.length < 4 || isSubmitting}
          className="w-full max-w-[260px] h-12 rounded-2xl bg-emerald-700 hover:bg-emerald-600 active:scale-[0.98] disabled:opacity-40 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>{isSubmitting ? 'Verifying...' : 'Unlock Terminal'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        {/* Footer info */}
        <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 mt-6">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>{uiText('ui.local_pin_authentication_secure_offline_stora')}</span>
        </div>
      </div>
    </div>
  );
};

