import { INDIAN_STATES, validSeller } from '@/lib/calculations/gst';
import { Modal } from '@/components/ui/Modal';
import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState, useEffect } from 'react';
import { db } from '@/lib/database/db';
import { useSettings } from '@/context/SettingsContext';
import { useDomain } from '@/context/DomainContext';
import { BUILTIN_PACKS } from '@/lib/domain-packs/registry';
import { DomainPackId } from '@/types/domain-pack';
import { isValidVpa } from '@/lib/utils/qr';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pill } from '@/components/ui/Pill';
import {
  ShoppingBag,
  Pill as Medicine,
  ShoppingCart,
  Shirt,
  Smartphone,
  Wrench,
  Utensils,
  Scissors,
  Landmark,
  Sliders,
  Check,
  ChevronRight,
  ChevronLeft,
  Store,
  Printer,
  QrCode,
  ShieldCheck,
  FileText,
} from 'lucide-react';

interface FirstRunWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFinish?: () => void;
}

const packIcons: Record<string, typeof ShoppingBag> = {
  'pharmacy-retail': Medicine, 'supermarket-mart': ShoppingCart,
  'garments-apparel': Shirt, 'electronics-mobile': Smartphone,
  'hardware-electrical': Wrench, 'restaurant-qsr': Utensils,
  'salon-spa': Scissors, 'temple-trust': Landmark, 'blank-custom': Sliders,
};

const PACK_OPTIONS: { id: DomainPackId; name: string; desc: string; icon: typeof ShoppingBag }[] = Object.values(BUILTIN_PACKS).map((pack) => ({
  id: pack.id,
  name: pack.name,
  desc: pack.description || `${pack.name} billing, inventory & receipts`,
  icon: packIcons[pack.id] ?? ShoppingBag,
}));

export const FirstRunWizardModal: React.FC<FirstRunWizardModalProps> = ({
  isOpen,
  onClose,
  onFinish,
}) => {
  const { t: uiText } = useTranslation();
  const { settings, updateSettings } = useSettings();
  const { setActivePackId } = useDomain();

  const [step, setStep] = useState<number>(1);
  const [selectedPackId, setSelectedPackId] = useState<DomainPackId>(
    settings.activeDomainPackId || 'kirana-general'
  );
  const [shopName, setShopName] = useState<string>(
    settings.business.name === 'My Shop' ? '' : settings.business.name
  );
  const [sellerState, setSellerState] = useState(settings.business.state || '');
  const [hasGst, setHasGst] = useState<boolean>(settings.tax.gstEnabled);
  const [gstin, setGstin] = useState<string>(settings.business.gstin || '');
  const [upiId, setUpiId] = useState<string>(settings.business.bankDetails?.upiId || '');
  const [printerWidth, setPrinterWidth] = useState<'58mm' | '80mm' | 'a4'>(
    settings.printer?.paperWidth || '80mm'
  );
  const [loadStarterItems, setLoadStarterItems] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Restore draft state if user exited previously
  useEffect(() => {
    if (isOpen && settings.wizardDraft) {
      const d = settings.wizardDraft;
      if (d.step) setStep(d.step);
      if (d.selectedPackId) setSelectedPackId(d.selectedPackId);
      if (d.shopName) setShopName(d.shopName);
      if (d.sellerState) setSellerState(d.sellerState);
      if (d.hasGst !== undefined) setHasGst(d.hasGst);
      if (d.gstin) setGstin(d.gstin);
      if (d.upiId) setUpiId(d.upiId);
      if (d.printerWidth) setPrinterWidth(d.printerWidth);
      if (d.loadStarterItems !== undefined) setLoadStarterItems(d.loadStarterItems);
    }
  }, [isOpen]);

  // Persist draft on changes
  const saveDraft = (patch: Record<string, any>) => {
    updateSettings({
      ...settings,
      wizardDraft: {
        ...(settings.wizardDraft || {}),
        ...patch,
      },
    });
  };

  if (!isOpen) return null;

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!shopName.trim()) {
      errs.shopName = 'Please enter your business or shop name';
    }
    if (!sellerState) errs.state = uiText('settings.state');
    if (hasGst && !validSeller(sellerState, gstin.trim().toUpperCase())) errs.gstin = uiText('ui.gstin_state_code');
    if (upiId.trim()) {
      if (!isValidVpa(upiId.trim())) {
        errs.upiId = 'Invalid UPI VPA format (e.g. shopname@okhdfcbank or 9822001122@upi)';
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (step === 2) {
      if (!validateStep2()) return;
    }
    const nextStep = step + 1;
    setStep(nextStep);
    saveDraft({
      step: nextStep,
      selectedPackId,
      shopName,
      sellerState, hasGst,
      gstin,
      upiId,
      printerWidth,
      loadStarterItems,
    });
  };

  const handleBack = () => {
    const prevStep = Math.max(1, step - 1);
    setStep(prevStep);
    saveDraft({ step: prevStep });
  };

  const handleFinish = async () => {
    setIsApplying(true);
    try {
      const chosenPack = BUILTIN_PACKS[selectedPackId] || BUILTIN_PACKS['kirana-general'];

      // Perform atomic configuration and product seeding in single Dexie transaction
      await db.transaction('rw', [db.settings, db.products], async () => {
        const currentSettings = (await db.settings.get('current')) || settings;

        const updatedSettings = {
          ...currentSettings,
          activeDomainPackId: selectedPackId,
          onboardingCompleted: true,
          wizardDraft: undefined, // Clear draft on completion
          billing: {
            ...currentSettings.billing,
            industry: selectedPackId as any,
          },
          business: {
            ...currentSettings.business,
            name: shopName.trim() || 'My Shop',
            state: sellerState, gstin: hasGst ? gstin.trim().toUpperCase() : '',
            bankDetails: {
              ...(currentSettings.business.bankDetails || {
                bankName: '',
                accountNumber: '',
                ifsc: '',
              }),
              upiId: upiId.trim(),
            },
          },
          tax: {
            ...currentSettings.tax,
            sellerState, gstEnabled: hasGst,
            defaultGstRate: (hasGst ? 5 : 0) as any,
          },
          printer: {
            ...(currentSettings.printer || {
              printerName: 'Default Printer',
              connectionType: 'system' as const,
              paperWidth: '80mm' as const,
              layout: 'standard' as const,
              showLogo: true,
              showBusinessName: true,
              showContactDetails: true,
              showGstin: true,
              showTaxBreakdown: true,
              showInvoiceNumber: true,
              showCustomerDetails: true,
              showQrCode: true,
              footerMessage: 'Thank you for your business!',
              fontSize: 'medium' as const,
              lineSpacing: 'normal' as const,
              autoCut: true,
              autoPrintOnFinalize: false,
            }),
            paperWidth: printerWidth,
          },
        };

        await updateSettings(updatedSettings);

        // Optionally seed sample items if requested
        if (loadStarterItems && chosenPack.sampleProducts && chosenPack.sampleProducts.length > 0) {
          const productRows = chosenPack.sampleProducts.map((p) => ({
            name: p.name,
            category: p.category,
            unit: p.unit,
            sellingPrice: p.sellingPricePaise / 100,
            sellingPricePaise: p.sellingPricePaise,
            gstRate: p.gstRate as any,
            pricingType: 'inclusive' as const,
            stockQuantity: 0,
            lowStockThreshold: 0,
            isActive: true,
            trackInventory: !['salon-spa', 'temple-trust'].includes(selectedPackId),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));
          await db.products.bulkAdd(productRows);
        }
      });

      if (onFinish) onFinish();
      onClose();
    } catch (err: any) {
      console.error('Failed to complete onboarding wizard:', err);
    } finally {
      setIsApplying(false);
    }
  };

  const chosenPack = BUILTIN_PACKS[selectedPackId] || BUILTIN_PACKS['kirana-general'];

  return (
    <Modal isOpen={isOpen} onClose={onClose} framedBody size="xl" title={uiText('ui.welcome_to_pocketbill_2_0')} subtitle={<> {uiText('ui.step')} {step} / 3 </>}>
        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* STEP 1: BUSINESS TYPE CARDS */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-xs text-content-muted">
                {uiText('ui.select_your_business_type_pocketbill_will_con')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PACK_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = selectedPackId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      aria-pressed={isSelected}
                      type="button"
                      onClick={() => {
                        setSelectedPackId(opt.id);
                        saveDraft({ selectedPackId: opt.id });
                      }}
                      className={`p-4 rounded-xl border text-left flex items-start gap-3.5 transition-all ${
                        isSelected
                          ? 'border-accent bg-accent/5 ring-1 ring-accent'
                          : 'border-border bg-surface hover:bg-surface-subtle'
                      }`}
                    >
                      <div
                        className={`p-2.5 rounded-lg shrink-0 ${
                          isSelected
                            ? 'bg-accent text-accent-text'
                            : 'bg-surface-subtle text-content-muted'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-content">{opt.name}</span>
                          {isSelected && <Check className="w-4 h-4 text-accent" />}
                        </div>
                        <p className="text-xs text-content-muted mt-1 leading-relaxed">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: SHOP NAME, GST, UPI, PRINTER */}
          {step === 2 && (
            <div className="space-y-4">
              <Input
                label={uiText('ui.shop_business_name')}
                placeholder={uiText('ui.e_g_laxmi_provision_stores')}
                value={shopName}
                onChange={(e) => {
                  setShopName(e.target.value);
                  if (errors.shopName) setErrors({ ...errors, shopName: '' });
                }}
                error={errors.shopName}
                autoFocus
              />

              <label className="block text-sm">{uiText('settings.state')} *
              <select required className="mt-1 block w-full rounded-lg border border-border bg-surface p-3"
                value={sellerState} onChange={e => setSellerState(e.target.value)}>
                <option value="">—</option>
                {INDIAN_STATES.map(state => <option key={state.code} value={state.name}>{state.name} ({state.code})</option>)}
              </select>
              {errors.state && !sellerState && <span role="alert" className="text-rose-600">{errors.state} *</span>}
            </label>
            <div className="p-3.5 rounded-xl border border-border bg-surface-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-xs text-content">{uiText('ui.registered_for_gst')}</span>
                    <p className="text-[11px] text-content-muted">
                      {uiText('ui.enables_cgst_sgst_igst_tax_breakdown_on_invoi')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={hasGst}
                    onChange={(e) => setHasGst(e.target.checked)}
                    className="w-4 h-4 accent-brand-600 rounded"
                  />
                </div>

                {hasGst && (
                  <Input
                    label={uiText('ui.gstin_15_digits')}
                    placeholder={uiText('ui.e_g_27aabcu9603r1zm')}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    error={errors.gstin}
                  />
                )}
              </div>

              <Input
                label={uiText('ui.upi_id_vpa_for_dynamic_qr_payment')}
                placeholder="e.g. 9822001122@upi or shop@okhdfcbank"
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  if (errors.upiId) setErrors({ ...errors, upiId: '' });
                }}
                error={errors.upiId}
                helperText={uiText('ui.generates_instant_upi_qr_code_on_billing_scre')}
              />

              <div>
                <label className="block text-xs font-semibold text-content mb-1.5">
                  {uiText('ui.receipt_printer_paper_size')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['58mm', '80mm', 'a4'] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPrinterWidth(size)}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium text-center transition-all ${
                        printerWidth === size
                          ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 font-bold'
                          : 'border-border bg-surface text-content hover:bg-surface-subtle'
                      }`}
                    >
                      {size === '58mm' ? '2" Thermal (58mm)' : size === '80mm' ? '3" Thermal (80mm)' : 'Standard A4'}
                    </button>
                  ))}
                </div>
              </div>

              {chosenPack.sampleProducts && chosenPack.sampleProducts.length > 0 && (
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={loadStarterItems}
                    onChange={(e) => setLoadStarterItems(e.target.checked)}
                    className="w-4 h-4 accent-brand-600 rounded"
                  />
                  <span className="text-xs text-content">
                    {uiText('ui.load')} {chosenPack.sampleProducts.length} {uiText('ui.starter')} {chosenPack.terminology.itemPlural.toLowerCase()} {uiText('ui.for')} {chosenPack.name} · {uiText('product.stock')}: 0
                  </span>
                </label>
              )}
            </div>
          )}

          {/* STEP 3: PRE-CONFIRMATION PREVIEW */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-border">
                  <ShieldCheck className="w-5 h-5 text-accent" />
                  <span className="font-bold text-sm text-content">{uiText('ui.ready_to_start_billing')}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-content-muted block">{uiText('ui.business_type')}</span>
                    <strong className="text-content">{chosenPack.name}</strong>
                  </div>
                  <div>
                    <span className="text-content-muted block">{uiText('ui.shop_name')}</span>
                    <strong className="text-content">{shopName || 'My Shop'}</strong>
                  </div>
                  <div>
                    <span className="text-content-muted block">{uiText('ui.terminology')}</span>
                    <strong className="text-content">
                      {chosenPack.terminology.item} {uiText('ui.bull')} {chosenPack.terminology.customer} {uiText('ui.bull')} {chosenPack.terminology.bill}
                    </strong>
                  </div>
                  <div>
                    <span className="text-content-muted block">{uiText('ui.gst_status')}</span>
                    <strong className="text-content">
                      {hasGst ? `Registered (${gstin || 'No GSTIN'})` : 'Non-GST Billing'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-content-muted block">{uiText('ui.upi_payments')}</span>
                    <strong className="text-content">{upiId || 'Not configured'}</strong>
                  </div>
                  <div>
                    <span className="text-content-muted block">{uiText('ui.printer_format')}</span>
                    <strong className="text-content">{printerWidth.toUpperCase()}</strong>
                  </div>
                </div>

                {loadStarterItems && chosenPack.sampleProducts && (
                  <p className="text-[11px] text-content-muted pt-2 border-t border-border">
                    {uiText('ui.will_seed')} {chosenPack.sampleProducts.length} {uiText('ui.starter_products_atomically_into_indexeddb')}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-t border-border bg-surface-subtle">
          {step > 1 ? (
            <Button variant="outline" size="sm" onClick={handleBack} disabled={isApplying}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              <span>{uiText('btn.back')}</span>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onClose}>
              {uiText('ui.skip_setup')}
            </Button>
          )}

          {step < 3 ? (
            <Button variant="primary" size="sm" onClick={handleNext}>
              <span>{uiText('btn.continue')}</span>
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={handleFinish}
              disabled={isApplying}
              className="bg-brand-700 hover:bg-brand-800"
            >
              <Check className="w-4 h-4 mr-1" />
              <span>{isApplying ? 'Applying...' : 'Confirm & Launch'}</span>
            </Button>
          )}
        </div>
    </Modal>
  );
};
