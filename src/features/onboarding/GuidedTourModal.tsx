import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Package, ShoppingCart, Printer, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';

interface GuidedTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (view: string) => void;
}

const TOUR_STEPS = [
  {
    step: 1,
    title: '1. Add Products or Pick Starters',
    icon: Package,
    summary: 'Populate your catalog with items, barcodes, prices, and stock.',
    details: [
      'Choose from built-in Indian retail presets (Kirana, Pharmacy, Restaurant, Garments, Electronics, Temple, Supermarket, Hardware, Salon, General).',
      'Or tap "Add Product" to create items with MRP, selling price, GST rates, and barcode scans.',
      'Bulk import existing inventory from CSV anytime in the Products screen.',
    ],
    actionLabel: 'Go to Products',
    view: 'products',
  },
  {
    step: 2,
    title: '2. Create Fast POS Bills',
    icon: ShoppingCart,
    summary: 'Speed through checkout with barcode scan, search, or multiplier keys.',
    details: [
      'Type multiplier syntax like "5*sugar" or scan EAN barcodes for instantaneous 1-click cart addition.',
      'Assign regular customers for instant Khata balance tracking and WhatsApp payment reminders.',
      'Draft recovery automatically protects your active bill if the browser reloads or battery dies.',
    ],
    actionLabel: 'Go to Billing',
    view: 'billing',
  },
  {
    step: 3,
    title: '3. Print Thermal Receipts & Share UPI',
    icon: Printer,
    summary: 'Generate compliant bills, dynamic Bharat UPI QR codes, and thermal printouts.',
    details: [
      'Dynamic UPI QR code allows customers to pay with any UPI app (GPay, PhonePe, Paytm, BHIM) with exact paise amount.',
      'Direct ESC/POS printing on 58mm Bluetooth and 80mm USB thermal printers with auto-cut.',
      'Share digital PDF receipts on WhatsApp with 1 tap.',
    ],
    actionLabel: 'Start Billing Now',
    view: 'billing',
  },
];

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
}) => {
  const { t: uiText } = useTranslation();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  if (!isOpen) return null;

  const current = TOUR_STEPS[currentStepIndex];
  const StepIcon = current.icon;
  const isLast = currentStepIndex === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      if (onNavigate) onNavigate(current.view);
      onClose();
    } else {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handleActionClick = () => {
    if (onNavigate) onNavigate(current.view);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={uiText('ui.getting_started_with_pocketbill')}
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Step indicator pills */}
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setCurrentStepIndex(idx)}
                className={`w-7 h-7 rounded-full text-xs font-bold transition-all flex items-center justify-center ${
                  idx === currentStepIndex
                    ? 'bg-brand-700 text-white shadow-sm'
                    : idx < currentStepIndex
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    : 'bg-surface-subtle text-neutral-500'
                }`}
              >
                {s.step}
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-neutral-500">
            {uiText('ui.step')} {currentStepIndex + 1} of {TOUR_STEPS.length}
          </span>
        </div>

        {/* Card Body */}
        <div className="p-4 rounded-xl border border-border bg-neutral-50/60 dark:bg-neutral-850/40 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
              <StepIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-content">
                {current.title}
              </h3>
              <p className="text-xs text-neutral-500">{current.summary}</p>
            </div>
          </div>

          <ul className="space-y-2 pt-2 text-xs text-neutral-700 dark:text-neutral-300">
            {current.details.map((point, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentStepIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentStepIndex === 0}
            className="gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{uiText('ui.previous')}</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleActionClick}
              className="text-xs font-medium"
            >
              {current.actionLabel}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleNext}
              className="gap-1 bg-brand-700 hover:bg-brand-600 font-semibold"
            >
              <span>{isLast ? 'Finish' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

