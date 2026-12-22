import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  HelpCircle,
  ShoppingCart,
  Zap,
  Sliders,
  BookOpen,
  Printer,
  HardDrive,
  CheckCircle2,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({ isOpen, onClose }) => {
  const { t: uiText } = useTranslation();
  const [selectedTopic, setSelectedTopic] = useState<string>('billing');

  const topics = [
    { id: 'billing', label: uiText('ui.1_billing_without_a_scanner'), icon: ShoppingCart },
    { id: 'quick_bill', label: uiText('ui.2_quick_bill_mode'), icon: Zap },
    { id: 'modes', label: uiText('ui.3_simple_standard_advanced'), icon: Sliders },
    { id: 'khata', label: uiText('ui.4_khata_customer_udhar'), icon: BookOpen },
    { id: 'printers', label: uiText('ui.5_connecting_thermal_printers'), icon: Printer },
    { id: 'backup', label: uiText('ui.6_backing_up_your_data'), icon: HardDrive },
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.pocketbill_shopkeeper_user_guide')} maxWidth="lg">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
        {/* Navigation Sidebar */}
        <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-border pr-0 md:pr-3 space-y-1">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-2 px-1">
            {uiText('ui.guides_help_topics')}
          </span>
          {topics.map((t) => {
            const Icon = t.icon;
            const isSelected = selectedTopic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTopic(t.id)}
                className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left transition-colors ${
                  isSelected
                    ? 'bg-accent text-accent-text font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-surface-subtle'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-gold-300' : 'text-neutral-500'}`} />
                  <span className="truncate">{t.label}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            );
          })}
        </div>

        {/* Topic Content Body */}
        <div className="md:col-span-8 pl-0 md:pl-2 space-y-4">
          {selectedTopic === 'billing' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <ShoppingCart className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">{uiText('ui.how_to_bill_products_without_any_hardware_sca')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.barcode_scanners_are_100_optional_in_pocketbi')}
              </p>
              <div className="space-y-2 bg-surface-subtle p-3.5 rounded-xl border border-border">
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">1</span>
                  <p><strong className="text-content">{uiText('ui.tap_product_tiles')}</strong> {uiText('ui.open')} <em>{uiText('ui.new_bill_pos')}</em>{uiText('ui.your_catalogue_appears_immediately_on_the_le')}</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">2</span>
                  <p><strong className="text-content">{uiText('ui.instant_search')}</strong> {uiText('ui.type_2_letters_of_any_product_name_or_sku_in')} <kbd className="px-1.5 py-0.5 rounded bg-surface-raised border text-[10px]">Enter</kbd> {uiText('ui.to_add_the_top_match')}</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">3</span>
                  <p><strong className="text-content">{uiText('ui.camera_scanner')}</strong> {uiText('ui.tap_the')} <em>{uiText('ui.scan')}</em> {uiText('ui.button_to_use_your_phone_s_camera_as_a_built')}</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">4</span>
                  <p><strong className="text-content">{uiText('ui.fast_checkout')}</strong> {uiText('ui.tap')} <em>{uiText('pos.proceed_payment')}</em>{uiText('ui.choose_cash_or_upi_collect_payment_and_print')}</p>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'quick_bill' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Zap className="w-5 h-5" />
                <h4 className="font-bold text-sm">{uiText('ui.quick_bill_mode_counter_speed_billing')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.when_you_have_a_long_queue_of_customers_durin')} <strong>{uiText('pos.quick_bill_short')}</strong> {uiText('ui.on')}
              </p>
              <div className="space-y-2 bg-amber-50/60 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200 dark:border-amber-900">
                <p>• <strong>{uiText('ui.auto_focus')}</strong> {uiText('ui.search_and_barcode_reader_input_stays_automat')}</p>
                <p>• <strong>{uiText('ui.keyboard_fast_keys')}</strong> {uiText('ui.press')} <kbd className="px-1.5 py-0.5 rounded bg-surface-raised border text-[10px]">Enter</kbd> {uiText('ui.to_add_items')} <kbd className="px-1.5 py-0.5 rounded bg-surface-raised border text-[10px]">F8</kbd> {uiText('ui.to_open_checkout_and')} <kbd className="px-1.5 py-0.5 rounded bg-surface-raised border text-[10px]">F6</kbd> {uiText('ui.to_hold_a_bill')}</p>
                <p>• <strong>{uiText('ui.100_financial_accuracy')}</strong> {uiText('ui.quick_bill_uses_the_exact_same_indian_gst_eng')}</p>
                <p>• <strong>{uiText('ui.safe_switching')}</strong> {uiText('ui.you_can_toggle_quick_bill_on_or_off_at_any_ti')}</p>
              </div>
            </div>
          )}

          {selectedTopic === 'modes' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <Sliders className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">{uiText('ui.understanding_simple_standard_advanced_modes')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.experience_modes_change_the_complexity_of_the')}
              </p>
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg border border-border bg-surface-subtle">
                  <span className="font-bold text-content block">{uiText('ui.simple_mode')}</span>
                  <span className="text-content-muted">{uiText('ui.essential_controls_only_large_touch_tiles_fas')}</span>
                </div>
                <div className="p-3 rounded-lg border border-border bg-surface-subtle">
                  <span className="font-bold text-content block">{uiText('ui.standard_mode_recommended')}</span>
                  <span className="text-content-muted">{uiText('ui.the_everyday_retail_setup_for_indian_kiranas')}</span>
                </div>
                <div className="p-3 rounded-lg border border-border bg-surface-subtle">
                  <span className="font-bold text-content block">{uiText('ui.advanced_mode')}</span>
                  <span className="text-content-muted">{uiText('ui.for_distributors_wholesalers_and_b2b_traders')}</span>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'khata' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <BookOpen className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">{uiText('ui.managing_khata_customer_udhar_credit')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.allow_trusted_customers_to_take_items_on_cred')}
              </p>
              <div className="space-y-2 bg-surface-subtle p-3.5 rounded-xl border border-border">
                <p>• <strong>{uiText('ui.select_customer')}</strong> {uiText('ui.in_new_bill_choose_the_customer_from_your_dir')}</p>
                <p>• <strong>{uiText('ui.partial_or_zero_payment')}</strong> {uiText('ui.in_payment_modal_enter_the_amount_paid_e_g_0')} <em>{uiText('ui.udhar')}</em> {uiText('ui.in_the_customer_s_khata_ledger')}</p>
                <p>• <strong>{uiText('ui.collecting_repayments')}</strong> {uiText('ui.go_to')} <em>{uiText('ui.customers_khata')}</em>{uiText('ui.click')} <em>{uiText('ui.khata_book')}</em>{uiText('ui.and_tap')} <em>{uiText('ui.record_repayment')}</em> {uiText('ui.when_the_customer_pays_back')}</p>
                <p>• <strong>{uiText('ui.whatsapp_reminders')}</strong> {uiText('ui.send_one_tap_whatsapp_payment_reminders_conta')}</p>
              </div>
            </div>
          )}

          {selectedTopic === 'printers' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <Printer className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">{uiText('ui.thermal_receipt_a4_printers')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.pocketbill_works_with_standard_58mm_2_inch_ha')}
              </p>
              <div className="space-y-2 bg-surface-subtle p-3.5 rounded-xl border border-border">
                <p>• <strong>{uiText('ui.bluetooth_wireless_ble')}</strong> {uiText('ui.supported_on_android_chrome_and_pc_chrome_pai')}</p>
                <p>• <strong>{uiText('ui.usb_thermal_printers')}</strong> {uiText('ui.connect_via_usb_otg_or_pc_cable_on_chromium_b')}</p>
                <p>• <strong>{uiText('ui.standard_system_print_100_universal')}</strong> {uiText('ui.works_on_all_devices_iphone_ipad_windows_mac')}</p>
                <p>• <strong>{uiText('ui.paper_cut_formatting')}</strong> {uiText('ui.indian_rupee_rs_and_character_column_widths_3')}</p>
              </div>
            </div>
          )}

          {selectedTopic === 'backup' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <HardDrive className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">{uiText('ui.protecting_your_business_data_offline_first')}</h4>
              </div>
              <p className="text-content-muted leading-relaxed">
                {uiText('ui.pocketbill_runs_100_locally_on_your_device_wi')}
              </p>
              <div className="space-y-2 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  {uiText('ui.best_practice_for_every_store')}
                </p>
                <p>{uiText('ui.1_at_the_end_of_every_business_day_go_to')} <em>{uiText('ui.settings_data_management')}</em> {uiText('ui.or_click')} <em>{uiText('ui.backup_now')}</em> {uiText('ui.in_the_sidebar')}</p>
                <p>{uiText('ui.2_download_the_encrypted_json_backup_file_and')}</p>
                <p>{uiText('ui.3_if_you_ever_switch_to_a_new_phone_computer')} <em>{uiText('btn.restore')}</em> {uiText('ui.to_restore_all_products_customers_and_invoice')}</p>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button size="sm" variant="primary" onClick={onClose}>
              {uiText('ui.got_it_thanks')}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

