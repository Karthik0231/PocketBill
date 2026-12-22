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
  onSave: (customer: Partial<Customer>) => Promise<void>;
  customerToEdit?: Customer | null;
}

export const CustomerModal: React.FC<CustomerModalProps> = ({
  isOpen,
  onClose,
  onSave,
  customerToEdit,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain, activePack } = useDomain();
  const [formData, setFormData] = useState<Partial<Customer>>({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: 'Maharashtra',
    gstin: '',
    notes: '',
  });

  const [showBillingDetails, setShowBillingDetails] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (customerToEdit) {
      setFormData(customerToEdit);
      if (customerToEdit.gstin || customerToEdit.address || customerToEdit.email) {
        setShowBillingDetails(true);
      }
    } else {
      setFormData({
        name: '',
        phone: '',
        email: '',
        address: '',
        city: '',
        state: 'Maharashtra',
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
      await onSave(formData);
      onClose();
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
      <form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Essential Primary Fields */}
        <div className="space-y-3.5">
          <Input
            label={`${tLang('customer.name')} *`}
            placeholder="e.g. Rajesh Sharma"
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

          {showBillingDetails && (
            <div className="p-4 space-y-3.5 bg-surface-raised border-t border-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={tLang('customer.gstin')}
                  placeholder="e.g. 27AABCU9603R1ZM"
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
                    value={formData.state || 'Maharashtra'}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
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

              <Input
                label={tLang('customer.address')}
                placeholder="e.g. Shop 5, Market Yard"
                value={formData.address || ''}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              />

              <Input
                label={tLang('common.notes')}
                placeholder="e.g. Regular wholesale customer / weekly settlement"
                value={formData.notes || ''}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />

              <Input
                label="Credit / Udhar Limit (₹) (optional, 0 = unlimited)"
                type="number"
                min="0"
                step="1"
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

        {/* Pack-Specific Customer Fields */}
        {activePack.customerFields && activePack.customerFields.length > 0 && (
          <div className="border-t border-border pt-3 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              {activePack.name}{tLang('common.details')}</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activePack.customerFields.map((field) => {
                const val = formData.domainFields?.[field.key] ?? '';
                if (field.type === 'select' && field.options) {
                  return (
                    <div key={field.key}>
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                        {field.label}
                      </label>
                      <select
                        value={String(val)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            domainFields: { ...(formData.domainFields || {}), [field.key]: e.target.value },
                          })
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs text-content"
                      >
                        <option value="">Select...</option>
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                  );
                }
                return (
                  <Input
                    key={field.key}
                    label={field.label}
                    type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                    placeholder={field.placeholder || ''}
                    value={String(val)}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        domainFields: { ...(formData.domainFields || {}), [field.key]: e.target.value },
                      })
                    }
                  />
                );
              })}
            </div>
          </div>
        )}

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
