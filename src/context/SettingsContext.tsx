import { liveQuery } from 'dexie';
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
    const subscription = liveQuery(() => db.settings.get('current')).subscribe((current) => {
      if (current) setSettings({ ...current, printer: current.printer ?? DEFAULT_PRINTER_SETTINGS });
    });
    load();
    return () => subscription.unsubscribe();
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
    await db.transaction('rw', db.settings, async () => {
      const current = await db.settings.get('current') ?? settings;
      const invoice = { ...current.invoice, ...partial.invoice };
      // A form loaded before another checkout must not rewind the receipt counter.
      if (invoice.prefix === current.invoice.prefix && partial.invoice?.nextNumber === settings.invoice.nextNumber) {
        invoice.nextNumber = current.invoice.nextNumber;
      }
      await db.settings.put({
        ...current,
        ...partial,
        business: { ...current.business, ...partial.business },
        invoice,
        tax: { ...current.tax, ...partial.tax },
        billing: { ...current.billing, ...partial.billing },
        ui: { ...current.ui, ...partial.ui },
      });
    });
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

