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
  const [selectedTopic, setSelectedTopic] = useState<string>('billing');

  const topics = [
    { id: 'billing', label: '1. Billing Without a Scanner', icon: ShoppingCart },
    { id: 'quick_bill', label: '2. Quick Bill Mode', icon: Zap },
    { id: 'modes', label: '3. Simple / Standard / Advanced', icon: Sliders },
    { id: 'khata', label: '4. Khata (Customer Udhar)', icon: BookOpen },
    { id: 'printers', label: '5. Connecting Thermal Printers', icon: Printer },
    { id: 'backup', label: '6. Backing Up Your Data', icon: HardDrive },
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="PocketBill Shopkeeper User Guide" maxWidth="lg">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
        {/* Navigation Sidebar */}
        <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-neutral-200 dark:border-neutral-800 pr-0 md:pr-3 space-y-1">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-2 px-1">
            Guides & Help Topics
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
                    ? 'bg-[#162d24] text-white font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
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
                <h4 className="font-bold text-sm">How to Bill Products Without Any Hardware Scanner</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Barcode scanners are 100% optional in PocketBill. Any shopkeeper with a smartphone, tablet, or laptop can bill effortlessly:
              </p>
              <div className="space-y-2 bg-neutral-50 dark:bg-neutral-850 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">1</span>
                  <p><strong className="text-neutral-800 dark:text-neutral-200">Tap Product Tiles:</strong> Open <em>New Bill (POS)</em>. Your catalogue appears immediately on the left. Tap any product tile to instantly add 1 item to the cart.</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">2</span>
                  <p><strong className="text-neutral-800 dark:text-neutral-200">Instant Search:</strong> Type 2 letters of any product name or SKU in the search box. Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border text-[10px]">Enter</kbd> to add the top match.</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">3</span>
                  <p><strong className="text-neutral-800 dark:text-neutral-200">Camera Scanner:</strong> Tap the <em>Scan</em> button to use your phone's camera as a built-in barcode reader without buying any hardware.</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold shrink-0 text-[11px]">4</span>
                  <p><strong className="text-neutral-800 dark:text-neutral-200">Fast Checkout:</strong> Tap <em>Proceed to Payment [F8]</em>. Choose Cash or UPI, collect payment, and print or share the bill on WhatsApp.</p>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'quick_bill' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Zap className="w-5 h-5" />
                <h4 className="font-bold text-sm">Quick Bill Mode — Counter Speed Billing</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                When you have a long queue of customers during peak hours, toggle <strong>⚡ Quick Bill</strong> on.
              </p>
              <div className="space-y-2 bg-amber-50/60 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200 dark:border-amber-900">
                <p>• <strong>Auto-Focus:</strong> Search and barcode reader input stays automatically focused so you never have to click with a mouse.</p>
                <p>• <strong>Keyboard Fast-Keys:</strong> Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border text-[10px]">Enter</kbd> to add items, <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border text-[10px]">F8</kbd> to open checkout, and <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border text-[10px]">F6</kbd> to hold a bill.</p>
                <p>• <strong>100% Financial Accuracy:</strong> Quick Bill uses the exact same Indian GST engine, inventory stock deduction, and immutable invoice snapshots as normal POS.</p>
                <p>• <strong>Safe Switching:</strong> You can toggle Quick Bill ON or OFF at any time without losing items already in your cart.</p>
              </div>
            </div>
          )}

          {selectedTopic === 'modes' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <Sliders className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">Understanding Simple, Standard & Advanced Modes</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Experience modes change the complexity of the interface without altering tax or financial rules:
              </p>
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-850">
                  <span className="font-bold text-neutral-900 dark:text-neutral-100 block">🟢 Simple Mode:</span>
                  <span className="text-neutral-600 dark:text-neutral-400">Essential controls only. Large touch tiles, fast quantity adjustments, and single-tap checkout. Perfect for food stalls, tea shops, and small kiosks.</span>
                </div>
                <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-850">
                  <span className="font-bold text-neutral-900 dark:text-neutral-100 block">🔵 Standard Mode (Recommended):</span>
                  <span className="text-neutral-600 dark:text-neutral-400">The everyday retail setup for Indian kiranas, grocery stores, pharmacies, and apparel shops. Includes customer selection, bill discounts, round-off, and GST summary.</span>
                </div>
                <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-850">
                  <span className="font-bold text-neutral-900 dark:text-neutral-100 block">🟣 Advanced Mode:</span>
                  <span className="text-neutral-600 dark:text-neutral-400">For distributors, wholesalers, and B2B traders. Exposes item-level price edits, Interstate IGST overrides, packaging/delivery charges, and HSN/SAC codes.</span>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'khata' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <BookOpen className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">Managing Khata (Customer Udhar & Credit)</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Allow trusted customers to take items on credit without losing track of your balance:
              </p>
              <div className="space-y-2 bg-neutral-50 dark:bg-neutral-850 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <p>• <strong>Select Customer:</strong> In New Bill, choose the customer from your directory before billing.</p>
                <p>• <strong>Partial or Zero Payment:</strong> In payment modal, enter the amount paid (e.g. ₹0 or partial payment). Any unpaid balance automatically records as <em>Udhar</em> in the customer's Khata ledger.</p>
                <p>• <strong>Collecting Repayments:</strong> Go to <em>Customers & Khata</em>, click <em>Khata Book</em>, and tap <em>Record Repayment</em> when the customer pays back.</p>
                <p>• <strong>WhatsApp Reminders:</strong> Send one-tap WhatsApp payment reminders containing the exact outstanding balance and invoice references.</p>
              </div>
            </div>
          )}

          {selectedTopic === 'printers' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <Printer className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">Thermal Receipt & A4 Printers</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                PocketBill works with standard 58mm (2-inch) handheld thermal printers, 80mm (3-inch) counter printers, and A4 desktop printers:
              </p>
              <div className="space-y-2 bg-neutral-50 dark:bg-neutral-850 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <p>• <strong>Bluetooth Wireless (BLE):</strong> Supported on Android Chrome and PC Chrome. Pair in Settings &gt; Printer Setup.</p>
                <p>• <strong>USB Thermal Printers:</strong> Connect via USB-OTG or PC cable on Chromium browsers.</p>
                <p>• <strong>Standard System Print (100% Universal):</strong> Works on all devices (iPhone, iPad, Windows, Mac, Android). Opens your phone or PC's native print preview dialog.</p>
                <p>• <strong>Paper Cut & Formatting:</strong> Indian Rupee (Rs.) and character column widths (32 chars for 58mm, 48 chars for 80mm) format automatically without text cutoff.</p>
              </div>
            </div>
          )}

          {selectedTopic === 'backup' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand-800 dark:text-brand-300">
                <HardDrive className="w-5 h-5 text-brand-600" />
                <h4 className="font-bold text-sm">Protecting Your Business Data (Offline-First)</h4>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                PocketBill runs 100% locally on your device without an external cloud database. That means your data is completely private, but you must keep regular backups:
              </p>
              <div className="space-y-2 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  Best Practice for Every Store:
                </p>
                <p>1. At the end of every business day, go to <em>Settings &gt; Data Management</em> or click <em>Backup Now</em> in the sidebar.</p>
                <p>2. Download the encrypted JSON backup file and save it to your phone/PC downloads, or send it to your store email / Google Drive / WhatsApp.</p>
                <p>3. If you ever switch to a new phone, computer, or tablet, simply open PocketBill and click <em>Restore Backup</em> to restore all products, customers, and invoice history in 2 seconds.</p>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button size="sm" variant="primary" onClick={onClose}>
              Got It, Thanks!
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

