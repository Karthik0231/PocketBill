import React from 'react';
import { Modal } from '../ui/Modal';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  const shortcuts = [
    { key: 'F2', desc: 'Focus product search in billing' },
    { key: 'F4', desc: 'Open customer selection' },
    { key: 'F8', desc: 'Proceed to payment / checkout' },
    { key: 'Ctrl + Enter', desc: 'Finalize bill after validation' },
    { key: 'Esc', desc: 'Close any modal, bottom-sheet or drawer' },
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Keyboard Shortcuts" maxWidth="sm">
      <div className="space-y-3">
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Supercharge your point-of-sale speed with instant physical keyboard triggers.
        </p>
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {shortcuts.map((s) => (
            <div key={s.key} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
              <span className="text-neutral-700 dark:text-neutral-300">{s.desc}</span>
              <kbd className="px-2 py-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 rounded font-mono font-medium text-xs shadow-xs">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};

