import React from 'react';
import { Modal } from '../ui/Modal';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  const shortcuts = [
    { key: 'Ctrl + K', desc: 'Open Command Palette (search actions & catalogue)' },
    { key: 'F2', desc: 'Focus product search in billing' },
    { key: '5*code / 5*item', desc: 'Fast multiplier: add 5 units of matching item' },
    { key: 'Ctrl + N', desc: 'New Bill (clear cart and draft)' },
    { key: 'F4', desc: 'Open customer selection & Khata balance' },
    { key: 'F6 / Ctrl + H', desc: 'Hold current active bill' },
    { key: 'F8 / Ctrl + P', desc: 'Proceed to payment & checkout' },
    { key: 'Ctrl + Shift + Z', desc: 'Undo last removed item from cart' },
    { key: 'Ctrl + B', desc: 'Toggle Quick Bill high-speed mode' },
    { key: 'Ctrl + L', desc: 'Cycle interface language (EN, HI, KN)' },
    { key: '?', desc: 'Open this shortcuts manual' },
    { key: 'Esc', desc: 'Close open dialogs, drawers or menus' },
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Keyboard Shortcuts & Speed Keys" maxWidth="md">
      <div className="space-y-3">
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Supercharge counter billing throughput with instant physical keyboard triggers.
        </p>
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-96 overflow-y-auto pr-1">
          {shortcuts.map((s) => (
            <div key={s.key} className="py-2.5 flex items-center justify-between text-xs sm:text-sm gap-3">
              <span className="text-neutral-700 dark:text-neutral-300 font-medium">{s.desc}</span>
              <kbd className="px-2 py-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 rounded font-semibold text-xs shadow-xs shrink-0 whitespace-nowrap">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
