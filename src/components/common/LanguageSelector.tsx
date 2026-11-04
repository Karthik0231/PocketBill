import React, { useState, useRef, useEffect } from 'react';
import { Languages, ChevronDown, Check } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { SupportedLocale } from '@/lib/i18n/types';

interface LanguageSelectorProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'dark',
  compact = false,
}) => {
  const { locale, setLocale, supportedLocales } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const currentDef = supportedLocales.find((l) => l.code === locale) || supportedLocales[0];

  const buttonStyles =
    variant === 'dark'
      ? 'bg-emerald-900/60 hover:bg-emerald-800/80 text-emerald-100 border border-emerald-700/60'
      : 'bg-surface-subtle hover:bg-surface-raised text-content border border-border';

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-semibold transition-all ${buttonStyles}`}
        title="Switch Interface Language"
        aria-label="Language selection"
        aria-expanded={isOpen}
      >
        <Languages className="w-3.5 h-3.5 text-gold-300" />
        <span className="font-medium tracking-tight">
          {compact ? currentDef.name.substring(0, 3) : currentDef.name}
        </span>
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-neutral-950/20 backdrop-blur-2xs"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 top-full mt-1.5 w-56 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl z-50 overflow-hidden text-neutral-800 dark:text-neutral-100 animate-in fade-in zoom-in-95 duration-100 py-1.5">
            <div className="px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Select Language
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/60">
              {/* Primary Complete Locales */}
              <div className="py-1">
                {supportedLocales
                  .filter((l) => l.isComplete)
                  .map((loc) => {
                    const isSelected = loc.code === locale;
                    return (
                      <button
                        key={loc.code}
                        type="button"
                        onClick={() => {
                          setLocale(loc.code as SupportedLocale);
                          setIsOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="text-xs">{loc.name}</span>
                          <span className="text-[10px] text-neutral-400">{loc.englishName}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                      </button>
                    );
                  })}
              </div>

              {/* Indic Language Previews */}
              <div className="py-1">
                <div className="px-3 py-1 text-[9px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase">
                  Other Indic Languages (Preview)
                </div>
                {supportedLocales
                  .filter((l) => !l.isComplete)
                  .map((loc) => {
                    const isSelected = loc.code === locale;
                    return (
                      <button
                        key={loc.code}
                        type="button"
                        onClick={() => {
                          setLocale(loc.code as SupportedLocale);
                          setIsOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 text-xs text-left transition-colors ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span>{loc.name}</span>
                          <span className="text-[10px] text-neutral-400 font-normal">({loc.englishName})</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

