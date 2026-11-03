import React, { createContext, useContext, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type PwaPlatform = 'ios' | 'android' | 'desktop' | 'other';

interface PwaContextType {
  isInstalled: boolean;
  canDirectInstall: boolean;
  isInstallBannerVisible: boolean;
  isInstallModalOpen: boolean;
  platform: PwaPlatform;
  promptInstall: () => Promise<void>;
  dismissBanner: () => void;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
}

const PwaContext = createContext<PwaContextType | undefined>(undefined);

const DISMISSED_KEY = 'pocketbill_pwa_dismissed';

export const PwaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const isNavigatorStandalone = (window.navigator as any).standalone === true;
    return Boolean(isStandalone || isNavigatorStandalone);
  });
  const [isBannerDismissed, setIsBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(DISMISSED_KEY) === 'true';
  });
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatform>('desktop');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Detect platform
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /android/.test(userAgent);

    if (isIos) {
      setPlatform('ios');
    } else if (isAndroid) {
      setPlatform('android');
    } else {
      setPlatform('desktop');
    }

    // Check display mode changes (e.g. user installs from browser UI)
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsInstalled(e.matches);
    };
    mediaQuery.addEventListener('change', handleDisplayModeChange);

    // Capture Chrome/Edge/Android beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIsBannerDismissed(true);
      localStorage.setItem(DISMISSED_KEY, 'true');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismissBanner = () => {
    setIsBannerDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const promptInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
          dismissBanner();
        }
      } catch {
        setIsInstallModalOpen(true);
      }
    } else {
      // If direct native prompt is not available (iOS Safari, or already installed/blocked), show clear guide
      setIsInstallModalOpen(true);
    }
  };

  const openInstallGuide = () => setIsInstallModalOpen(true);
  const closeInstallGuide = () => setIsInstallModalOpen(false);

  // Show banner only if app is NOT installed and user has NOT dismissed it
  const isInstallBannerVisible = !isInstalled && !isBannerDismissed;

  return (
    <PwaContext.Provider
      value={{
        isInstalled,
        canDirectInstall: Boolean(deferredPrompt),
        isInstallBannerVisible,
        isInstallModalOpen,
        platform,
        promptInstall,
        dismissBanner,
        openInstallGuide,
        closeInstallGuide,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
};

export const usePwa = () => {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error('usePwa must be used within a PwaProvider');
  }
  return context;
};

