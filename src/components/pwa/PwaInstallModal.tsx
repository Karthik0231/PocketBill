import React, { useState } from 'react';
import { usePwa } from '@/context/PwaContext';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  Download,
  Share,
  PlusSquare,
  MoreVertical,
  CheckCircle2,
  Laptop,
  Smartphone,
  ShieldCheck,
  Zap,
  WifiOff,
} from 'lucide-react';

export const PwaInstallModal: React.FC = () => {
  const { isInstallModalOpen, closeInstallGuide, canDirectInstall, promptInstall, isInstalled, platform } = usePwa();
  const [activeTab, setActiveTab] = useState<'auto' | 'android' | 'ios' | 'desktop'>('auto');

  const selectedPlatform = activeTab === 'auto' ? platform : activeTab;

  return (
    <Modal
      isOpen={isInstallModalOpen}
      onClose={closeInstallGuide}
      title="Install PocketBill on Your Device"
      size="md"
    >
      <div className="space-y-4">
        {/* Banner summary */}
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3.5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 flex items-center justify-center text-white font-bold shrink-0 shadow-xs">
            PB
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-100">
              {isInstalled ? 'PocketBill is already installed!' : 'PocketBill Progressive Web App'}
            </h4>
            <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5 leading-relaxed">
              Launch directly from home screen or desktop. Works completely offline without internet.
            </p>
          </div>
        </div>

        {/* Feature benefits list */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60">
            <WifiOff className="w-4 h-4 mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-[11px] font-bold block text-neutral-800 dark:text-neutral-200">100% Offline</span>
            <span className="text-[10px] text-neutral-500 block">Zero internet needed</span>
          </div>
          <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60">
            <Zap className="w-4 h-4 mx-auto text-amber-500 mb-1" />
            <span className="text-[11px] font-bold block text-neutral-800 dark:text-neutral-200">Instant Launch</span>
            <span className="text-[10px] text-neutral-500 block">No browser bars</span>
          </div>
          <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60">
            <ShieldCheck className="w-4 h-4 mx-auto text-blue-500 mb-1" />
            <span className="text-[11px] font-bold block text-neutral-800 dark:text-neutral-200">Data Safe</span>
            <span className="text-[10px] text-neutral-500 block">Stored locally</span>
          </div>
        </div>

        {/* Direct Install CTA if supported by browser */}
        {canDirectInstall && !isInstalled && (
          <div className="p-3 bg-neutral-900 dark:bg-neutral-950 rounded-xl text-white flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-white">Direct Installation Ready</p>
              <p className="text-[11px] text-neutral-300">Click below to install in one tap</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={promptInstall}
              className="gap-1.5 shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              <Download className="w-4 h-4" />
              <span>Install Now</span>
            </Button>
          </div>
        )}

        {/* Platform switcher tabs */}
        <div>
          <div className="flex items-center gap-1.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1 ${
                selectedPlatform === 'android'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              <span>Android</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ios')}
              className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1 ${
                selectedPlatform === 'ios'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-blue-600" />
              <span>iPhone / iPad</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('desktop')}
              className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1 ${
                selectedPlatform === 'desktop'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Laptop className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
              <span>PC / Mac</span>
            </button>
          </div>

          {/* Platform specific instructions */}
          <div className="mt-3 p-3.5 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs space-y-2.5">
            {selectedPlatform === 'android' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>
                  Open <span className="font-semibold text-neutral-900 dark:text-white">PocketBill</span> in Chrome or Edge browser.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  Tap browser menu
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold">
                    <MoreVertical className="w-3.5 h-3.5" /> 3 dots
                  </span>
                  in top-right corner.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  Tap
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    &quot;Install app&quot;
                  </span>
                  or
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    &quot;Add to Home screen&quot;
                  </span>.
                </li>
                <li>Tap <span className="font-semibold text-neutral-900 dark:text-white">&quot;Install&quot;</span> to confirm.</li>
              </ol>
            )}

            {selectedPlatform === 'ios' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>
                  Open <span className="font-semibold text-neutral-900 dark:text-white">PocketBill</span> in Safari browser.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  Tap Share button
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold text-blue-600">
                    <Share className="w-3.5 h-3.5" /> Share
                  </span>
                  at bottom of screen.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  Scroll down and tap
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold text-neutral-900 dark:text-white">
                    <PlusSquare className="w-3.5 h-3.5" /> Add to Home Screen
                  </span>.
                </li>
                <li>Tap <span className="font-semibold text-neutral-900 dark:text-white">&quot;Add&quot;</span> in top-right corner.</li>
              </ol>
            )}

            {selectedPlatform === 'desktop' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>Open this site in Chrome, Edge, or Brave on your PC or Mac.</li>
                <li>
                  Look for the <span className="font-bold text-emerald-700 dark:text-emerald-400">Install icon (⊕ or 💻)</span> on the right side of the address bar.
                </li>
                <li>
                  Or click browser menu <span className="font-bold">⋮ &gt; Save and share &gt; Install PocketBill</span>.
                </li>
                <li>PocketBill opens in its own window with dedicated cash-counter shortcuts!</li>
              </ol>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={closeInstallGuide}>
            Close
          </Button>
          {!isInstalled && canDirectInstall && (
            <Button variant="primary" size="sm" onClick={promptInstall} className="gap-1.5 bg-emerald-700 hover:bg-emerald-600">
              <Download className="w-4 h-4" />
              <span>Install App</span>
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

