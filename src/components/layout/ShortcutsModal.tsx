import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Search } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: { group: string; items: { key: string; desc: string }[] }[] = [
  {
    group: 'POS Billing & Cart',
    items: [
      { key: 'F2', desc: 'Focus product search / barcode scanner box' },
      { key: '5*code / 5*item', desc: 'Quantity multiplier (add 5 units on Enter)' },
      { key: 'Arrow Up / Down', desc: 'Select previous / next cart item' },
      { key: '+ / -', desc: 'Increase or decrease selected cart item quantity' },
      { key: 'Delete', desc: 'Remove selected cart item (with Undo toast)' },
      { key: 'Ctrl + Z', desc: 'Undo last cart change (up to 10 steps)' },
      { key: 'Ctrl + N', desc: 'New Bill (clear cart and draft)' },
      { key: 'F4', desc: 'Select Customer & view Khata / Repeat Last Bill' },
      { key: 'F6 / Ctrl + H', desc: 'Hold / Park active bill' },
      { key: 'Ctrl + B', desc: 'Toggle Quick Bill high-speed mode' },
    ],
  },
  {
    group: 'Payment & Checkout',
    items: [
      { key: 'F8 / Ctrl + P', desc: 'Open Payment & Checkout modal' },
      { key: 'Ctrl + Enter', desc: 'Finalize payment immediately (inside Payment modal)' },
    ],
  },
  {
    group: 'Global & Navigation',
    items: [
      { key: 'F1', desc: 'Jump to POS Billing Terminal from anywhere' },
      { key: 'Ctrl + K', desc: 'Open Command Palette (jump to any screen, item, or action)' },
      { key: 'Ctrl + L', desc: 'Cycle through the available languages' },
      { key: '?', desc: 'Open this searchable shortcuts sheet' },
      { key: 'Esc', desc: 'Close open dialogs, drawers or menus' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('ui.keyboard_shortcuts_speed_keys')} maxWidth="md">
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('ui.search_shortcuts_e_g_payment_undo_language')}
            autoFocus
            className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-border-strong bg-surface-raised text-content focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
          {[{
            group: t('pos.management_hub'),
            items: [
              { key: '/', desc: t('common.search') },
              ...['billing', 'overview', 'products', 'customers', 'invoices', 'reports', 'suppliers', 'settings'].map((view, index) => ({
                key: 'Alt + ' + (index + 1), desc: t('nav.' + view),
              })),
            ],
          }, ...SHORTCUT_GROUPS].map((grp) => {
            const filtered = grp.items.filter(
              (s) => !q || s.key.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q) || grp.group.toLowerCase().includes(q)
            );
            if (filtered.length === 0) return null;
            return (
              <div key={grp.group} className="space-y-1">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                  {grp.group}
                </h4>
                <div className="divide-y divide-border border border-border rounded-lg px-3">
                  {filtered.map((s) => (
                    <div key={s.key} className="py-2 flex items-center justify-between text-xs gap-3">
                      <span className="text-neutral-700 dark:text-neutral-300 font-medium">{s.desc}</span>
                      <kbd className="px-2 py-0.5 bg-surface-subtle text-content border border-border-strong rounded font-semibold text-[11px] shadow-sm shrink-0 whitespace-nowrap">
                        {s.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
