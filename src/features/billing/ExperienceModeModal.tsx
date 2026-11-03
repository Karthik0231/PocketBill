import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ExperienceMode } from '@/types/models';
import { CheckCircle2, Sliders, Sparkles } from 'lucide-react';

interface ExperienceModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMode: ExperienceMode;
  onSelectMode: (mode: ExperienceMode) => void;
}

export const ExperienceModeModal: React.FC<ExperienceModeModalProps> = ({
  isOpen,
  onClose,
  currentMode,
  onSelectMode,
}) => {
  const modes: {
    id: ExperienceMode;
    title: string;
    badge: string;
    desc: string;
    features: string[];
  }[] = [
    {
      id: 'simple',
      title: 'Simple Mode',
      badge: 'Speed / Kiosk',
      desc: 'Minimal interface designed for maximum speed. Streamlined controls without distractions.',
      features: [
        'Essential billing and item selection only',
        'Large touch-friendly touch counter',
        'Direct cash / UPI payment',
        'Hides bill-level discounts and delivery charges',
      ],
    },
    {
      id: 'standard',
      title: 'Standard Mode (Recommended)',
      badge: 'Everyday Retail',
      desc: 'The ideal balance for Indian Kirana, Supermarkets, Pharmacies, and Retail Stores.',
      features: [
        'Full product catalogue browsing & category filters',
        'Customer selection and credit (Khata udhar) tracking',
        'Overall bill discounts and auto round-off',
        'Full GST tax breakdown and split payments',
      ],
    },
    {
      id: 'advanced',
      title: 'Advanced Mode',
      badge: 'Wholesale / B2B',
      desc: 'Expanded controls for distributors, traders, and high-volume billing counters.',
      features: [
        'Direct inline unit price overrides on bill items',
        'Interstate IGST vs Intrastate CGST/SGST toggles',
        'Delivery, packaging, and service charges',
        'HSN/SAC codes, item discounts, and batch details',
      ],
    },
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Select POS Experience Level" maxWidth="md">
      <div className="space-y-4 text-xs">
        <p className="text-neutral-500">
          Experience levels adjust the visible controls on your billing screen. All modes maintain 100% accurate Indian GST calculations and local data safety.
        </p>

        <div className="space-y-3">
          {modes.map((m) => {
            const isSelected = currentMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMode(m.id);
                  onClose();
                }}
                className={`w-full p-4 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-brand-600 bg-brand-50/60 dark:bg-brand-950/40 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                      {m.title}
                    </span>
                    <Badge variant={isSelected ? 'brand' : 'neutral'} size="xs">
                      {m.badge}
                    </Badge>
                  </div>
                  {isSelected && <CheckCircle2 className="w-5 h-5 text-brand-600 dark:text-brand-400" />}
                </div>

                <p className="text-neutral-600 dark:text-neutral-400 mb-2.5">
                  {m.desc}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  {m.features.map((f, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};

