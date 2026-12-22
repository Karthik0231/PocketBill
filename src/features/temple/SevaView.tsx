import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, CheckCircle, XCircle, Search } from 'lucide-react';
import { db } from '@/lib/database/db';
import { SevaItem } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';
import { useToast } from '@/context/ToastContext';

const SCHEDULE_TYPES = ['daily', 'weekly', 'festival', 'specific_dates'] as const;
const CATEGORIES = ['Daily Pooja', 'Abhisheka & Homa', 'Special Seva', 'Anna Daana', 'Festival Seva', 'Other'];

interface SevaFormState {
  name: string;
  nameKn: string;
  nameHi: string;
  category: string;
  pricePaise: string; // rupees string for input
  isVariableAmount: boolean;
  scheduleType: SevaItem['scheduleType'];
  scheduleDetails: string;
  maxCapacityDaily: string;
  deityOrShrine: string;
  description: string;
  isActive: boolean;
}

const EMPTY_FORM: SevaFormState = {
  name: '',
  nameKn: '',
  nameHi: '',
  category: 'Daily Pooja',
  pricePaise: '',
  isVariableAmount: false,
  scheduleType: 'daily',
  scheduleDetails: '',
  maxCapacityDaily: '50',
  deityOrShrine: '',
  description: '',
  isActive: true,
};

interface SevaModalProps {
  initial?: SevaItem;
  onSave: (data: Omit<SevaItem, 'id'>) => Promise<void>;
  onClose: () => void;
}

const SevaModal: React.FC<SevaModalProps> = ({ initial, onSave, onClose }) => {
  const { t: tLang } = useTranslation();
  const [form, setForm] = useState<SevaFormState>(() =>
    initial
      ? {
          name: initial.name,
          nameKn: initial.nameKn || '',
          nameHi: initial.nameHi || '',
          category: initial.category,
          pricePaise: initial.isVariableAmount ? '' : String(initial.pricePaise / 100),
          isVariableAmount: initial.isVariableAmount || false,
          scheduleType: initial.scheduleType,
          scheduleDetails: initial.scheduleDetails || '',
          maxCapacityDaily: String(initial.maxCapacityDaily),
          deityOrShrine: initial.deityOrShrine || '',
          description: initial.description || '',
          isActive: initial.isActive,
        }
      : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const field = (key: keyof SevaFormState, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) { setError('English name is required.'); return; }
    if (!form.isVariableAmount && (!form.pricePaise || isNaN(parseFloat(form.pricePaise)))) {
      setError('Enter a valid amount.'); return;
    }
    const cap = parseInt(form.maxCapacityDaily, 10);
    if (isNaN(cap) || cap < 1) { setError('Capacity must be at least 1.'); return; }

    const data: Omit<SevaItem, 'id'> = {
      name: form.name.trim(),
      nameKn: form.nameKn.trim() || undefined,
      nameHi: form.nameHi.trim() || undefined,
      category: form.category,
      pricePaise: form.isVariableAmount ? 0 : Math.round(parseFloat(form.pricePaise) * 100),
      isVariableAmount: form.isVariableAmount,
      scheduleType: form.scheduleType,
      scheduleDetails: form.scheduleDetails.trim() || undefined,
      maxCapacityDaily: cap,
      deityOrShrine: form.deityOrShrine.trim() || undefined,
      description: form.description.trim() || undefined,
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      await onSave(data);
    } catch (err: any) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="font-bold text-base text-content">
            {initial ? 'Edit Seva' : tLang('temple.seva_master')}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-subtle text-content-muted">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {error && <p className="text-xs text-red-600 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">{error}</p>}

          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.name_english')}</label>
            <input
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={form.name}
              onChange={(e) => field('name', e.target.value)}
              placeholder={tLang('ui.e_g_abhisheka')}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.name_kannada')}</label>
              <input
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.nameKn}
                onChange={(e) => field('nameKn', e.target.value)}
                placeholder="ಅಭಿಷೇಕ"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.name_hindi')}</label>
              <input
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.nameHi}
                onChange={(e) => field('nameHi', e.target.value)}
                placeholder="अभिषेक"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('product.category')}</label>
              <select
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.category}
                onChange={(e) => field('category', e.target.value)}
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('temple.deity')}</label>
              <input
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.deityOrShrine}
                onChange={(e) => field('deityOrShrine', e.target.value)}
                placeholder={tLang('ui.e_g_main_sanctum')}
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isVariableAmount}
                onChange={(e) => field('isVariableAmount', e.target.checked)}
                className="rounded border-border"
              />
              <span className="text-sm text-content">{tLang('temple.variable_amount')}</span>
            </label>
          </div>

          {!form.isVariableAmount && (
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.amount_rs')}</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.pricePaise}
                onChange={(e) => field('pricePaise', e.target.value)}
                placeholder="0.00"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('temple.slot')} {tLang('ui.schedule')}</label>
              <select
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.scheduleType}
                onChange={(e) => field('scheduleType', e.target.value as SevaItem['scheduleType'])}
              >
                {SCHEDULE_TYPES.map((s) => (
                  <option key={s} value={s}>{tLang(`temple.schedule_${s === 'specific_dates' ? 'specific' : s}` as any)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('temple.capacity_per_day')}</label>
              <input
                type="number"
                min="1"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.maxCapacityDaily}
                onChange={(e) => field('maxCapacityDaily', e.target.value)}
              />
            </div>
          </div>

          {(form.scheduleType === 'weekly' || form.scheduleType === 'specific_dates' || form.scheduleType === 'festival') && (
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.schedule_details')}</label>
              <input
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.scheduleDetails}
                onChange={(e) => field('scheduleDetails', e.target.value)}
                placeholder={
                  form.scheduleType === 'weekly'
                    ? 'e.g. Every Monday, Saturday'
                    : form.scheduleType === 'festival'
                    ? 'e.g. Ugadi, Shivaratri'
                    : 'e.g. 2026-01-26, 2026-08-15'
                }
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.available_slots_one_per_line')}</label>
            <textarea
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent resize-none"
              rows={2}
              value={form.description}
              onChange={(e) => field('description', e.target.value)}
              placeholder={'Morning 06:00 AM\nEvening 06:00 PM'}
            />
          </div>

          <div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => field('isActive', e.target.checked)}
                className="rounded border-border"
              />
              <span className="text-sm text-content">{tLang('ui.active_visible_for_booking')}</span>
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-accent text-accent-text text-sm font-bold transition-all hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : initial ? 'Update Seva' : 'Add Seva'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-border text-content text-sm font-medium hover:bg-surface-subtle"
            >{tLang('btn.cancel')}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SevaView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const [sevas, setSevas] = useState<SevaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'inactive'>('active');
  const [search, setSearch] = useState('');
  const [modalSeva, setModalSeva] = useState<SevaItem | null | 'new'>('new' as any);
  const [showModal, setShowModal] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await db.sevas.toArray();
      setSevas(all);
    } catch (e: any) {
      showToast('Failed to load sevas: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const filtered = sevas.filter((s) => {
    const isActive = tab === 'active' ? s.isActive : !s.isActive;
    const q = search.toLowerCase();
    return isActive && (!q || s.name.toLowerCase().includes(q) || (s.nameKn || '').includes(q) || s.category.toLowerCase().includes(q));
  });

  const handleSave = async (data: Omit<SevaItem, 'id'>) => {
    if (modalSeva && modalSeva !== 'new' && (modalSeva as SevaItem).id !== undefined) {
      await db.sevas.update((modalSeva as SevaItem).id!, data);
      showToast(tLang('ui.seva_updated'), 'success');
    } else {
      await db.sevas.add(data as SevaItem);
      showToast(tLang('ui.seva_added'), 'success');
    }
    setShowModal(false);
    await load();
  };

  const toggleActive = async (seva: SevaItem) => {
    await db.sevas.update(seva.id!, { isActive: !seva.isActive });
    showToast(seva.isActive ? 'Seva deactivated' : 'Seva activated', 'success');
    await load();
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-content">{tLang('temple.seva_master')}</h1>
          <p className="text-xs text-content-muted mt-0.5">{tLang('ui.manage_temple_sevas_and_pooja_schedules')}</p>
        </div>
        <button
          onClick={() => { setModalSeva('new' as any); setShowModal(true); }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-accent-text text-xs font-bold hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5" />
          {tLang('ui.add_seva')}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 bg-surface-subtle rounded-lg p-1 w-fit">
        {(['active', 'inactive'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              tab === t ? 'bg-surface shadow-sm text-content' : 'text-content-muted hover:text-content'
            }`}
          >
            {t === 'active' ? 'Active' : 'Inactive'}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
        <input
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-surface text-content text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-accent"
          placeholder={tLang('ui.search_sevas')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32 text-content-muted text-sm">{tLang('common.loading')}</div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-32 text-content-muted text-sm">
          <p>No {tab} {tLang('ui.sevas_found')}</p>
          {tab === 'active' && (
            <button
              onClick={() => { setModalSeva('new' as any); setShowModal(true); }}
              className="mt-2 text-accent text-xs font-semibold underline underline-offset-2"
            >
              {tLang('ui.add_first_seva')}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((seva) => (
            <div
              key={seva.id}
              className="bg-surface rounded-xl border border-border p-4 flex items-start gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-content">{seva.name}</span>
                  {seva.nameKn && <span className="text-xs text-content-muted">{seva.nameKn}</span>}
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-subtle border border-border text-content-muted font-medium">
                    {seva.category}
                  </span>
                  {seva.deityOrShrine && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700/40 font-medium">
                      {seva.deityOrShrine}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-content-muted">
                  <span>
                    {seva.isVariableAmount ? tLang('temple.variable_amount') : formatPaiseToRupeeString(seva.pricePaise)}
                  </span>
                  <span>
                    {tLang(`temple.schedule_${seva.scheduleType === 'specific_dates' ? 'specific' : seva.scheduleType}` as any)}
                  </span>
                  <span>{tLang('ui.cap')} {seva.maxCapacityDaily}{tLang('ui.day')}</span>
                </div>
                {seva.scheduleDetails && (
                  <p className="text-xs text-content-muted mt-0.5">{seva.scheduleDetails}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => { setModalSeva(seva); setShowModal(true); }}
                  className="p-1.5 rounded-lg border border-border text-content-muted hover:bg-surface-subtle hover:text-content"
                  title={tLang('btn.edit')}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => toggleActive(seva)}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    seva.isActive
                      ? 'border-red-200 dark:border-red-700/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
                      : 'border-green-200 dark:border-green-700/40 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20'
                  }`}
                  title={seva.isActive ? tLang('temple.deactivate') : tLang('temple.activate')}
                >
                  {seva.isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <SevaModal
          initial={modalSeva && modalSeva !== ('new' as any) ? (modalSeva as SevaItem) : undefined}
          onSave={handleSave}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
};

