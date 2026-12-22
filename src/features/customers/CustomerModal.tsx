import { DomainFields } from '@/components/ui/DomainFields';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useSettings } from '@/context/SettingsContext';
import React, { useState, useEffect } from 'react';
import { Customer } from '@/types/models';
import { INDIAN_STATES } from '@/lib/calculations/gst';
import { parseRupeesToPaise, toRupees } from '@/lib/calculations/money';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ChevronDown, ChevronUp, FileText } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';

interface CustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (customer: Partial<Customer>) => Promise<void | boolean>;
  customerToEdit?: Customer | null;
}

export const CustomerModal: React.FC<CustomerModalProps> = ({
  isOpen,
  onClose,
  onSave,
  customerToEdit,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain, activePack, overrides } = useDomain();
  const { settings } = useSettings();
  const fields = (activePack.customerFields ?? []).filter((field) =>
    field.visible !== false && !overrides.hiddenCustomerFields.includes(field.key)
  );
  const required = (key: string) => fields.some((field) => field.key === key && field.required);
  const extraFields = fields.filter((field) => !['phone', 'gstin', 'address', 'email', 'city'].includes(field.key));
  const [formData, setFormData] = useState<Partial<Customer>>({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: settings.tax.sellerState || settings.business.state,
    gstin: '',
    notes: '',
  });

  const cities = useLiveQuery(async () => {
    if (!isOpen || !formData.state) return [];
    const matches = await db.customers.filter((customer) => customer.state === formData.state && Boolean(customer.city)).toArray();
    return Array.from(new Set(matches.map((customer) => customer.city))).sort();
  }, [formData.state, isOpen]) ?? [];
  const [showBillingDetails, setShowBillingDetails] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (customerToEdit) {
      setShowBillingDetails(false);
      setFormData(customerToEdit);
      if (customerToEdit.gstin || customerToEdit.address || customerToEdit.email || customerToEdit.city || customerToEdit.creditLimitPaise) {
        setShowBillingDetails(true);
      }
    } else {
      setFormData({
        name: '',
        phone: '',
        email: '',
        address: '',
        city: '',
        state: settings.tax.sellerState || settings.business.state,
        gstin: '',
        notes: '',
      });
      setShowBillingDetails(false);
    }
    setDirty(false);
    setErrors({});
  }, [customerToEdit, isOpen]);

  const dismiss = () => {
    if (!isSaving && (!dirty || window.confirm(tLang('form.discard')))) onClose();
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.name?.trim()) errs.name = 'Customer name is required';
    if (formData.gstin && formData.gstin.length !== 15) {
      errs.gstin = 'Indian GSTIN must be exactly 15 characters (e.g. 27AABCU9603R1ZM)';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSaving(true);
    try {
      const saved = await onSave(formData);
      if (saved !== false) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={dismiss}
      title={customerToEdit ? `${tLang('btn.edit')} ${tDomain('customer')}` : `${tLang('btn.add')} ${tDomain('customer')}`}
      maxWidth="md"
    >
      <form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="record-form space-y-4 text-xs">
        {/* Essential Primary Fields */}
        <div className="space-y-3.5">
          <Input
            label={`${tLang('customer.name')} *`}
            placeholder={tLang('ui.e_g_rajesh_sharma')}
            value={formData.name || ''}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
            required
            autoComplete="name"
            autoFocus
          />

          <Input
            label={tLang('customer.phone')}
            type="tel"
            required={required('phone')}
            pattern={String.raw`[+]?[0-9 \(\)\-]{7,20}`}
            autoComplete="tel"
            placeholder="e.g. 9822001122"
            value={formData.phone || ''}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          />
        </div>

        {/* Optional Collapsible Details */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            type="button"
            aria-expanded={showBillingDetails || required('gstin') || required('address')}
            disabled={required('gstin') || required('address')}
            onClick={() => setShowBillingDetails(!showBillingDetails)}
            className="w-full p-3.5 bg-surface-subtle hover:bg-surface-subtle flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <span className="font-bold text-xs text-content">
                {tLang('customer.gstin')}, {tLang('customer.address')} & {tLang('settings.email')} ({tLang('common.optional')})
              </span>
            </div>
            {showBillingDetails ? (
              <ChevronUp className="w-4 h-4 text-neutral-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-neutral-500" />
            )}
          </button>

          {(showBillingDetails || required('gstin') || required('address')) && (
            <div className="p-4 space-y-3.5 bg-surface-raised border-t border-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={tLang('customer.gstin')}
                  required={required('gstin')}
                  maxLength={15}
                  placeholder={tLang('ui.e_g_27aabcu9603r1zm')}
                  value={formData.gstin || ''}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                  error={errors.gstin}
                />

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    {tLang('settings.state')}
                  </label>
                  <select
                    className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                    aria-label={tLang('settings.state')}
                    value={formData.state || settings.tax.sellerState}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value, city: '' })}
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Input
                label={tLang('settings.email')}
                type="email"
                autoComplete="email"
                placeholder="e.g. rajesh@example.com"
                value={formData.email || ''}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />

              <Input label={tLang('checkout.city')} autoComplete="address-level2"
                list="customer-cities" value={formData.city ?? ''}
                onChange={(event) => setFormData({ ...formData, city: event.target.value })} />
              <datalist id="customer-cities">
                {cities.map((city) => <option key={city} value={city} />)}
              </datalist>
              <Input
                label={tLang('customer.address')}
                required={required('address')}
                placeholder={tLang('ui.e_g_shop_5_market_yard')}
                value={formData.address || ''}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              />

              <Input
                label={tLang('common.notes')}
                placeholder={tLang('ui.e_g_regular_wholesale_customer_weekly_settlem')}
                value={formData.notes || ''}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />

              <Input
                label={tLang('ui.credit_udhar_limit_optional_0_unlimited')}
                type="number"
                min="0"
                step="0.01"
                prefixText="₹"
                placeholder="e.g. 5000"
                value={formData.creditLimitPaise ? toRupees(formData.creditLimitPaise) : ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    creditLimitPaise: e.target.value ? parseRupeesToPaise(e.target.value) : 0,
                  })
                }
              />
            </div>
          )}
        </div>

        <DomainFields fields={extraFields} values={formData.domainFields}
          onChange={(domainFields) => setFormData({ ...formData, domainFields })} />

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={dismiss}>
            {tLang('btn.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
            {isSaving ? tLang('common.loading') : customerToEdit ? tLang('btn.save') : `${tLang('btn.add')} ${tDomain('customer')}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
