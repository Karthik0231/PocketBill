import { useId } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { DomainFieldConfig } from '@/types/domain-pack';
import { Input } from './Input';

type Values = Record<string, string | boolean | number>;

interface Props {
  fields: DomainFieldConfig[];
  values?: Values;
  onChange: (values: Values) => void;
}

export function DomainFields({ fields, values = {}, onChange }: Props) {
  const id = useId();
  const { t } = useTranslation();
  const hasStylist = fields.some((field) => field.key === 'preferredStylist');
  const stylists = useLiveQuery(async () => {
    if (!hasStylist) return [];
    const list = await db.salonStylists.orderBy('name').toArray();
    return list.filter((entry) => entry.isActive).map((entry) => entry.name);
  }, [hasStylist]) ?? [];

  if (!fields.length) return null;
  return (
    <fieldset className="domain-fields grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
      <legend className="pr-3 text-sm font-semibold">{t('common.details')}</legend>
      {fields.map((field) => {
        const { key, required, label, helperText } = field;
        const value = values[key] ?? '';
        const update = (next: Values[string]) => onChange({ ...values, [key]: next });
        const fieldId = id + key;
        if (field.type === 'boolean') {
          return (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={value === true || value === 'true' || value === 1}
                onChange={(event) => update(event.target.checked)} />
              <span>{label}{helperText && <small className="block text-content-muted">{helperText}</small>}</span>
            </label>
          );
        }
        const options = key === 'preferredStylist' ? stylists : field.options;
        if ((field.type === 'select' || key === 'preferredStylist') && options?.length) {
          return (
            <label key={key} className="grid gap-1.5 text-xs font-semibold">
              {label}{required && ' *'}
              <select className="form-control" required={required} value={String(value)} onChange={(event) => update(event.target.value)}>
                <option value="">{field.placeholder || '—'}</option>
                {value && !options.includes(String(value)) && <option value={String(value)}>{String(value)}</option>}
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              {helperText && <small>{helperText}</small>}
            </label>
          );
        }
        const type = key === 'expiryDate' ? 'month' : key === 'anniversary' ? 'date' : field.type === 'select' ? 'text' : field.type;
        const numeric = type === 'number';
        const integer = ['durationMinutes', 'warrantyMonths'].includes(key);
        const display = type === 'month' ? String(value).slice(0, 7) : String(value);
        return (
          <Input key={key} id={fieldId} type={type} label={label + (required ? ' *' : '')}
            placeholder={field.placeholder} value={display} required={required} helperText={helperText}
            inputMode={key === 'imei' ? 'numeric' : undefined} pattern={key === 'imei' ? '[0-9]{15}' : undefined}
            min={key === 'durationMinutes' ? 1 : integer || key === 'defaultCommissionPercent' ? 0 : undefined}
            max={key === 'defaultCommissionPercent' ? 100 : undefined} step={numeric ? (integer ? 1 : 'any') : undefined}
            onChange={(event) => update(numeric && event.target.value ? event.target.valueAsNumber : event.target.value)} />
        );
      })}
    </fieldset>
  );
}
