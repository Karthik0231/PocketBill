import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { db } from '@/lib/database/db';
import { recipeCost } from '@/lib/calculations/recipe';
import { formatCurrency } from '@/lib/calculations/money';
import { canViewCostPrice } from '@/lib/security/permissions';
import type { RecipeLine } from '@/types/models';

interface Props {
  dishId?: number;
  lines: RecipeLine[];
  onChange: (lines: RecipeLine[]) => void;
}

export function RecipeEditor({ dishId, lines, onChange }: Props) {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const [query, setQuery] = useState('');
  const term = query.trim();
  const ids = lines.map(line => line.productId);
  const key = ids.join(',');
  const ingredients = useLiveQuery(() => db.products.bulkGet(ids), [key]);
  const results = useLiveQuery(async () => {
    if (!term) return { term, rows: [] };
    const rows = await db.products.where('name').startsWithIgnoreCase(term)
      .or('sku').startsWithIgnoreCase(term).or('barcode').startsWith(term)
      .filter(p => p.id !== dishId && p.isActive && p.trackInventory && !p.recipe?.length && !ids.includes(p.id!))
      .distinct().limit(8).toArray();
    return { term, rows };
  }, [term, key, dishId]);
  const cost = ingredients && recipeCost(lines, ingredients);
  return <fieldset className="min-w-0 space-y-3 rounded-xl border border-border p-4">
    <legend className="px-1 text-sm font-semibold">{t('recipe.title')}</legend>
    <p className="text-content-muted">{t('recipe.help')}</p>
    <input className="w-full rounded-md border border-border bg-surface-raised p-2.5 text-sm"
      type="search" value={query} placeholder={t('products.search_placeholder')} aria-label={t('recipe.title')}
      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
      onChange={event => setQuery(event.target.value)} />
    {term && results?.term === term && <div className="max-h-40 overflow-auto divide-y divide-border">
      {!results.rows.length && <p className="py-2">{t('table.empty')}</p>}
      {results.rows.map(row => <button key={row.id} type="button" className="flex w-full items-center gap-2 py-2 text-left"
        onClick={() => {
          onChange([...lines, { productId: row.id!, quantity: 1, unit: row.unit }]);
          setQuery('');
        }}>
        <Plus size={15} /> {row.name} · {row.sku || row.barcode} · {row.stockQuantity} {row.unit}
      </button>)}
    </div>}
    {lines.map((line, index) => {
      const product = ingredients?.find(p => p?.id === line.productId);
      return <div className="flex items-center gap-2" key={line.productId}>
        <label className="flex flex-1 min-w-0 items-center gap-2">
          <span className="flex-1 break-words min-w-0">{product?.name ?? '#' + line.productId}</span>
          <input required type="number" min="0.0001" step="0.0001" value={line.quantity || ''}
            className="w-24 rounded-md border border-border bg-surface-raised p-2"
            onChange={e => onChange(lines.map((row, i) => i === index ? { ...row, quantity: Number(e.target.value) } : row))} />
          {line.unit}
        </label>
        <button type="button" aria-label={t('btn.delete') + ' ' + (product?.name ?? line.productId)}
          className="p-2" onClick={() => onChange(lines.filter((_, i) => i !== index))}><X size={16} /></button>
      </div>;
    })}
    {!!lines.length && canViewCostPrice(currentUser?.role) &&
      <p className="font-semibold">{t('product.cost_price')} · {cost == null ? '—' : formatCurrency(cost)}</p>}
  </fieldset>;
}
