import React from 'react';
import { usePwa } from '@/context/PwaContext';
import { Download, X, ShieldCheck, Zap } from 'lucide-react';

export const PwaInstallBanner: React.FC = () => {
  const { isInstallBannerVisible, promptInstall, dismissBanner } = usePwa();

  if (!isInstallBannerVisible) return null;

  return (
    <aside
      aria-label="App Installation Prompt"
      className="fixed bottom-32 lg:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-30 animate-in fade-in slide-in-from-bottom-4 duration-300 pointer-events-auto"
    >
      <div className="bg-neutral-900/95 dark:bg-neutral-950/95 text-white p-3.5 sm:p-4 rounded-2xl shadow-2xl border border-emerald-500/30 backdrop-blur-md flex items-center justify-between gap-3">
        {/* App Icon & Details */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 border border-emerald-500/50 flex items-center justify-center font-bold text-white shadow-sm shrink-0">
            <span className="text-sm">PB</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs sm:text-sm tracking-tight text-white truncate">
                Install PocketBill POS
              </span>
              <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                <ShieldCheck className="w-2.5 h-2.5" />
                Offline
              </span>
            </div>
            <p className="text-[11px] text-neutral-300 line-clamp-1 leading-normal">
              Fast retail checkout from your home screen.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={promptInstall}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all active:scale-[0.98]"
            title="Install PocketBill onto device"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install</span>
          </button>

          <button
            type="button"
            onClick={dismissBanner}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            title="Don't show again"
            aria-label="Close and do not show again"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};

