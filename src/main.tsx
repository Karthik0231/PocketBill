import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { SettingsProvider } from './context/SettingsContext';
import { DomainProvider } from './context/DomainContext';
import { I18nProvider } from './lib/i18n/i18n-context';
import { ToastProvider } from './context/ToastContext';
import { PwaProvider } from './context/PwaContext';
import { AuthProvider } from './context/AuthContext';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/dm-sans/index.css';
import './index.css';

// Auto-register service worker for offline PWA functionality
registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <SettingsProvider>
      <DomainProvider>
        <I18nProvider>
          <AuthProvider>
            <ToastProvider>
              <PwaProvider>
                <App />
              </PwaProvider>
            </ToastProvider>
          </AuthProvider>
        </I18nProvider>
      </DomainProvider>
    </SettingsProvider>
  </React.StrictMode>
);

