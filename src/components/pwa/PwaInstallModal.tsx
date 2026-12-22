import { useTranslation } from '@/lib/i18n/i18n-context';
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
  const { t: uiText } = useTranslation();
  const { isInstallModalOpen, closeInstallGuide, canDirectInstall, promptInstall, isInstalled, platform } = usePwa();
  const [activeTab, setActiveTab] = useState<'auto' | 'android' | 'ios' | 'desktop'>('auto');

  const selectedPlatform = activeTab === 'auto' ? platform : activeTab;

  return (
    <Modal
      isOpen={isInstallModalOpen}
      onClose={closeInstallGuide}
      title={uiText('ui.install_pocketbill_on_your_device')}
      size="md"
    >
      <div className="space-y-4">
        {/* Banner summary */}
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3.5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 flex items-center justify-center text-white font-bold shrink-0 shadow-sm">
            PB
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-100">
              {isInstalled ? 'PocketBill is already installed!' : 'PocketBill Progressive Web App'}
            </h4>
            <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5 leading-relaxed">
              {uiText('ui.launch_directly_from_home_screen_or_desktop_w')}
            </p>
          </div>
        </div>

        {/* Feature benefits list */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-border/60">
            <WifiOff className="w-4 h-4 mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-[11px] font-bold block text-content">{uiText('pos.offline_status')}</span>
            <span className="text-[10px] text-neutral-500 block">{uiText('ui.zero_internet_needed')}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-border/60">
            <Zap className="w-4 h-4 mx-auto text-amber-500 mb-1" />
            <span className="text-[11px] font-bold block text-content">{uiText('ui.instant_launch')}</span>
            <span className="text-[10px] text-neutral-500 block">{uiText('ui.no_browser_bars')}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-border/60">
            <ShieldCheck className="w-4 h-4 mx-auto text-blue-500 mb-1" />
            <span className="text-[11px] font-bold block text-content">{uiText('ui.data_safe')}</span>
            <span className="text-[10px] text-neutral-500 block">{uiText('ui.stored_locally')}</span>
          </div>
        </div>

        {/* Direct Install CTA if supported by browser */}
        {canDirectInstall && !isInstalled && (
          <div className="p-3 bg-neutral-900 dark:bg-neutral-950 rounded-xl text-white flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-white">{uiText('ui.direct_installation_ready')}</p>
              <p className="text-[11px] text-neutral-300">{uiText('ui.click_below_to_install_in_one_tap')}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={promptInstall}
              className="gap-1.5 shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              <Download className="w-4 h-4" />
              <span>{uiText('ui.install_now')}</span>
            </Button>
          </div>
        )}

        {/* Platform switcher tabs */}
        <div>
          <div className="flex items-center gap-1.5 p-1 bg-surface-subtle rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1 ${
                selectedPlatform === 'android'
                  ? 'bg-surface-raised text-content shadow-sm'
                  : 'text-neutral-500 hover:text-content dark:hover:text-neutral-200'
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
                  ? 'bg-surface-raised text-content shadow-sm'
                  : 'text-neutral-500 hover:text-content dark:hover:text-neutral-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-blue-600" />
              <span>{uiText('ui.iphone_ipad')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('desktop')}
              className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1 ${
                selectedPlatform === 'desktop'
                  ? 'bg-surface-raised text-content shadow-sm'
                  : 'text-neutral-500 hover:text-content dark:hover:text-neutral-200'
              }`}
            >
              <Laptop className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
              <span>{uiText('ui.pc_mac')}</span>
            </button>
          </div>

          {/* Platform specific instructions */}
          <div className="mt-3 p-3.5 bg-surface-subtle rounded-xl border border-border text-xs space-y-2.5">
            {selectedPlatform === 'android' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>
                  {uiText('ui.open')} <span className="font-semibold text-neutral-900 dark:text-white">PocketBill</span> {uiText('ui.in_chrome_or_edge_browser')}
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  {uiText('ui.tap_browser_menu')}
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold">
                    <MoreVertical className="w-3.5 h-3.5" /> {uiText('ui.3_dots')}
                  </span>
                  {uiText('ui.in_top_right_corner')}
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  {uiText('ui.tap')}
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {uiText('ui.quot_install_app_quot')}
                  </span>
                  or
                  <span className="font-bold text-content">
                    {uiText('ui.quot_add_to_home_screen_quot')}
                  </span>.
                </li>
                <li>{uiText('ui.tap')} <span className="font-semibold text-neutral-900 dark:text-white">{uiText('ui.quot_install_quot')}</span> {uiText('ui.to_confirm')}</li>
              </ol>
            )}

            {selectedPlatform === 'ios' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>
                  {uiText('ui.open')} <span className="font-semibold text-neutral-900 dark:text-white">PocketBill</span> {uiText('ui.in_safari_browser')}
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  {uiText('ui.tap_share_button')}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold text-blue-600">
                    <Share className="w-3.5 h-3.5" /> {uiText('common.share')}
                  </span>
                  {uiText('ui.at_bottom_of_screen')}
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  {uiText('ui.scroll_down_and_tap')}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 font-bold text-neutral-900 dark:text-white">
                    <PlusSquare className="w-3.5 h-3.5" /> {uiText('ui.add_to_home_screen')}
                  </span>.
                </li>
                <li>{uiText('ui.tap')} <span className="font-semibold text-neutral-900 dark:text-white">{uiText('ui.quot_add_quot')}</span> {uiText('ui.in_top_right_corner')}</li>
              </ol>
            )}

            {selectedPlatform === 'desktop' && (
              <ol className="space-y-2 text-neutral-700 dark:text-neutral-300 list-decimal pl-4">
                <li>{uiText('ui.open_this_site_in_chrome_edge_or_brave_on_you')}</li>
                <li>
                  {uiText('ui.look_for_the')} <span className="font-bold text-emerald-700 dark:text-emerald-400">{uiText('ui.install_icon')}</span> {uiText('ui.on_the_right_side_of_the_address_bar')}
                </li>
                <li>
                  {uiText('ui.or_click_browser_menu')} <span className="font-bold">{uiText('ui.save_and_share_install_pocketbill')}</span>.
                </li>
                <li>{uiText('ui.pocketbill_opens_in_its_own_window_with_dedic')}</li>
              </ol>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={closeInstallGuide}>
            {uiText('btn.close')}
          </Button>
          {!isInstalled && canDirectInstall && (
            <Button variant="primary" size="sm" onClick={promptInstall} className="gap-1.5 bg-emerald-700 hover:bg-emerald-600">
              <Download className="w-4 h-4" />
              <span>{uiText('pos.install_app')}</span>
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

