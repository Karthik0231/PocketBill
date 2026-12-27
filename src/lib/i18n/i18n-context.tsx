import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { SupportedLocale, SUPPORTED_LOCALES } from './types';
import { en } from './locales/en';

// Synchronous print templates share the dictionary already loaded by the provider.
let activeMessages = en;
export const documentLabel = (key: string) => activeMessages[key] ?? en[key] ?? activeMessages['common.error'];

const loaders = {
  hi: () => import('./locales/hi').then(module => module.hi),
  kn: () => import('./locales/kn').then(module => module.kn),
  ta: () => import('./locales/ta').then(module => module.ta),
  te: () => import('./locales/te').then(module => module.te),
  mr: () => import('./locales/mr').then(module => module.mr),
  ml: () => import('./locales/ml').then(module => module.ml),
  gu: () => import('./locales/gu').then(module => module.gu),
  bn: () => import('./locales/bn').then(module => module.bn),
};

interface I18nContextValue {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  supportedLocales: typeof SUPPORTED_LOCALES;
}

const STORAGE_KEY = 'pocketbill_locale';

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [requested, setLocale] = useState<SupportedLocale>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return SUPPORTED_LOCALES.find(language => language.code === saved)?.code ?? 'en';
    } catch {
      return 'en';
    }
  });
  const [active, setActive] = useState<{ locale: SupportedLocale; messages: typeof en } | null>(
    requested === 'en' ? { locale: 'en', messages: en } : null
  );

  useEffect(() => {
    let stale = false;
    const apply = (locale: SupportedLocale, messages: typeof en) => {
      if (stale) return;
      activeMessages = messages;
      setActive({ locale, messages });
      document.documentElement.lang = locale;
      try {
        localStorage.setItem(STORAGE_KEY, locale);
      } catch {
        // The current session still works when storage is unavailable.
      }
    };
    if (requested === 'en') apply('en', en);
    else loaders[requested]().then(messages => apply(requested, messages))
      .catch(() => { if (!stale) setLocale('en'); });
    return () => { stale = true; };
  }, [requested]);

  const locale = active?.locale ?? 'en';
  const messages = active?.messages ?? en;
  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      const str = messages[key] ?? en[key] ?? messages['common.error'];
      return str.replace(/\{(\w+)\}/g, (token, name) =>
        params?.[name] == null ? token : String(params[name]));
    },
    [messages]
  );

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      supportedLocales: SUPPORTED_LOCALES,
    }),
    [locale, setLocale, t]
  );

  if (!active) return <div role="progressbar" aria-busy="true" className="h-1 animate-pulse bg-accent" />;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useTranslation = (): I18nContextValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }
  return ctx;
};

