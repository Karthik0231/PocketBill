import React, { useState } from 'react';
import { db } from '@/lib/database/db';
import { IndustryType } from '@/types/models';
import { INDUSTRY_PRESETS, IndustryPresetDefinition } from '@/lib/data/industry-presets';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  Store,
  CheckCircle2,
  Sparkles,
  ShoppingBag,
  Layers,
  ArrowRight,
  Package,
} from 'lucide-react';

interface OnboardingWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [selectedIndustry, setSelectedIndustry] = useState<IndustryType>(
    (settings.billing.industry as IndustryType) || 'kirana'
  );
  const [seedProducts, setSeedProducts] = useState(true);
  const [isApplying, setIsApplying] = useState(false);

  const presetList = Object.values(INDUSTRY_PRESETS);
  const activePreset: IndustryPresetDefinition =
    INDUSTRY_PRESETS[selectedIndustry] ||
    INDUSTRY_PRESETS[String(selectedIndustry).split('-')[0] as IndustryType] ||
    INDUSTRY_PRESETS.kirana;

  if (!isOpen) return null;

  const handleApplyPreset = async () => {
    try {
      setIsApplying(true);

      const now = new Date().toISOString();
      const items = (seedProducts && activePreset.starterProducts.length > 0)
        ? activePreset.starterProducts.map((p) => ({
            name: p.name,
            category: p.category,
            unit: p.unit as any,
            sellingPrice: p.sellingPrice,
            mrp: p.mrp,
            gstRate: p.gstRate as any,
            pricingType: p.pricingType,
            stockQuantity: 50,
            isActive: true,
            trackInventory: true,
            createdAt: now,
            updatedAt: now,
          }))
        : [];

      // Single atomic Dexie transaction for settings update AND starter products seeding
      await db.transaction('rw', [db.settings, db.products], async () => {
        const currentSettings = await db.settings.get('current');
        if (currentSettings) {
          await db.settings.put({
            ...currentSettings,
            billing: {
              ...currentSettings.billing,
              defaultUnit: activePreset.defaultUnit,
              quantityDecimals: activePreset.quantityDecimals,
              experienceMode: activePreset.experienceMode,
              industry: selectedIndustry,
            },
            tax: {
              ...currentSettings.tax,
              defaultPricingType: activePreset.defaultPricingType,
              defaultGstRate: activePreset.defaultGstRate,
            },
          });
        }

        if (items.length > 0) {
          await db.products.bulkAdd(items);
        }
      });

      // Update in-memory context to match persisted DB state
      await updateSettings({
        billing: {
          ...settings.billing,
          defaultUnit: activePreset.defaultUnit,
          quantityDecimals: activePreset.quantityDecimals,
          experienceMode: activePreset.experienceMode,
          industry: selectedIndustry,
        },
        tax: {
          ...settings.tax,
          defaultPricingType: activePreset.defaultPricingType,
          defaultGstRate: activePreset.defaultGstRate,
        },
      });

      showToast(`Configured for ${activePreset.name}!`, 'success');
      onClose();
    } catch (err: any) {
      console.error('Failed to apply preset:', err);
      showToast('Could not apply preset: ' + (err?.message || 'Database transaction error'), 'error');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Indian Retail Industry Setup Wizard" size="xl">
      <div className="space-y-5">
        <div>
          <p className="text-xs text-neutral-500">
            Select your business type to instantly optimize default units, GST tax rates, decimal precision, and billing layout for your counter.
          </p>
        </div>

        {/* 12 Presets Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {presetList.map((preset) => {
            const isSelected = selectedIndustry === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedIndustry(preset.id)}
                className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-2 ring-brand-500/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="p-1 rounded bg-neutral-100 dark:bg-neutral-800 text-brand-700 dark:text-brand-400">
                      <Store className="w-4 h-4" />
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    )}
                  </div>
                  <h4 className="font-bold text-xs text-neutral-800 dark:text-neutral-100 leading-snug">
                    {preset.name}
                  </h4>
                  <p className="text-[10px] text-neutral-500 line-clamp-2 mt-1">
                    {preset.tagline}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex justify-between text-[10px] text-neutral-500">
                  <span>Unit: {preset.defaultUnit}</span>
                  <span>GST: {preset.defaultGstRate}%</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Configuration Summary for selected preset */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Applied Configuration: {activePreset.name}</span>
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300">
              Mode: {activePreset.experienceMode.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2 bg-white dark:bg-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-700">
              <p className="text-[11px] text-neutral-500">Default Unit</p>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">{activePreset.defaultUnit}</p>
            </div>
            <div className="p-2 bg-white dark:bg-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-700">
              <p className="text-[11px] text-neutral-500">Pricing Mode</p>
              <p className="font-bold text-neutral-800 dark:text-neutral-200 capitalize">{activePreset.defaultPricingType} GST</p>
            </div>
            <div className="p-2 bg-white dark:bg-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-700">
              <p className="text-[11px] text-neutral-500">Default GST Rate</p>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">{activePreset.defaultGstRate}%</p>
            </div>
            <div className="p-2 bg-white dark:bg-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-700">
              <p className="text-[11px] text-neutral-500">Decimals</p>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">{activePreset.quantityDecimals} Places</p>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={seedProducts}
              onChange={(e) => setSeedProducts(e.target.checked)}
              className="rounded text-brand-700 focus:ring-brand-500"
            />
            <span>
              Add {activePreset.starterProducts.length} starter sample products to catalog ({activePreset.starterProducts.map((p) => p.name.split(' ')[0]).join(', ')}...)
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleApplyPreset}
            disabled={isApplying}
            className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
          >
            <span>Apply {activePreset.name} Settings</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Modal>
  );
};

