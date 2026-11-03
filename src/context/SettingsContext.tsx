import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppSettings, DEFAULT_PRINTER_SETTINGS } from '@/types/models';
import { db, DEFAULT_APP_SETTINGS } from '@/lib/database/db';
import { initializeDatabase } from '@/lib/database/seed';

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
  isLoading: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        await initializeDatabase();
        const stored = await db.settings.get('current');
        if (stored) {
          if (!stored.printer) {
            stored.printer = { ...DEFAULT_PRINTER_SETTINGS };
          }
          setSettings(stored);
        } else {
          await db.settings.put(DEFAULT_APP_SETTINGS);
        }
      } catch (err) {
        console.error('Failed to load settings:', err);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  // Sync theme with DOM
  useEffect(() => {
    const root = document.documentElement;
    const theme = settings.ui.theme;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
    } else {
      // System
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) root.classList.add('dark');
      else root.classList.remove('dark');
    }
  }, [settings.ui.theme]);

  const updateSettings = async (partial: Partial<AppSettings>) => {
    const updated: AppSettings = {
      ...settings,
      ...partial,
      business: { ...settings.business, ...(partial.business || {}) },
      invoice: { ...settings.invoice, ...(partial.invoice || {}) },
      tax: { ...settings.tax, ...(partial.tax || {}) },
      billing: { ...settings.billing, ...(partial.billing || {}) },
      ui: { ...settings.ui, ...(partial.ui || {}) },
    };

    setSettings(updated);
    await db.settings.put(updated);
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, isLoading }}>
      {children}
    </SettingsContext.Provider>
  );
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within SettingsProvider');
  }
  return ctx;
}

