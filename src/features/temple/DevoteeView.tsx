import React, { useState, useEffect, useCallback } from 'react';
import { Search, Plus, ChevronDown, ChevronRight, MessageSquare, XCircle } from 'lucide-react';
import { db } from '@/lib/database/db';
import { Devotee, DevoteeFamilyMember, SevaBooking } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { generateDevoteeWhatsAppReminder } from '@/lib/domain-packs/temple-service';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';

const RELATIONSHIPS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Grandfather', 'Grandmother', 'Other'];

interface DevoteeDrawerProps {
  devotee: Devotee;
  onClose: () => void;
  onSave: (updated: Devotee) => Promise<void>;
}

const DevoteeDrawer: React.FC<DevoteeDrawerProps> = ({ devotee, onClose, onSave }) => {
  const { t: tLang } = useTranslation();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<Devotee>({ ...devotee });
  const [bookings, setBookings] = useState<SevaBooking[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!devotee.id) return;
    db.sevaBookings.where('devoteeId').equals(devotee.id).reverse().sortBy('createdAt')
      .then((b) => setBookings(b.slice(0, 5)));
  }, [devotee.id]);

  const addFamilyMember = () => {
    const newMember: DevoteeFamilyMember = { name: '', relationship: 'Spouse' };
    setForm((prev) => ({
      ...prev,
      familyMembers: [...(prev.familyMembers || []), newMember],
    }));
  };

  const updateFamilyMember = (idx: number, key: keyof DevoteeFamilyMember, value: string) => {
    setForm((prev) => {
      const members = [...(prev.familyMembers || [])];
      members[idx] = { ...members[idx], [key]: value };
      return { ...prev, familyMembers: members };
    });
  };

  const removeFamilyMember = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      familyMembers: (prev.familyMembers || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({ ...form, updatedAt: new Date().toISOString() });
      showToast(tLang('ui.devotee_updated'), 'success');
      onClose();
    } catch (err: any) {
      showToast('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendWa = (booking: SevaBooking) => {
    if (!form.phone) { showToast(tLang('ui.no_phone_number'), 'error'); return; }
    const result = generateDevoteeWhatsAppReminder(form.name, form.phone, booking, settings.business.name);
    window.open(result.waUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="bg-surface w-full sm:max-w-xl rounded-t-2xl sm:rounded-xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-surface flex items-center justify-between p-4 border-b border-border">
          <h2 className="font-bold text-base text-content">{tLang('ui.devotee_details')}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-subtle text-content-muted">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          {/* Basic Info */}
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2">
              <label className="text-xs text-content-muted">{tLang('ui.name_1')}</label>
              <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('ui.phone_1')}</label>
              <input type="tel" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.phone || ''} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('settings.email')}</label>
              <input type="email" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.email || ''} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('temple.gothra')}</label>
              <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.gothra || ''} onChange={(e) => setForm((p) => ({ ...p, gothra: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('temple.nakshatra')}</label>
              <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.nakshatra || ''} onChange={(e) => setForm((p) => ({ ...p, nakshatra: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('temple.birthday')}</label>
              <input type="date" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.birthday || ''} onChange={(e) => setForm((p) => ({ ...p, birthday: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('temple.anniversary')}</label>
              <input type="date" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.anniversary || ''} onChange={(e) => setForm((p) => ({ ...p, anniversary: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('customer.address')}</label>
              <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.address || ''} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-content-muted">{tLang('temple.pan')}</label>
              <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={form.panNumber || ''} onChange={(e) => setForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))} />
            </div>
          </div>

          <div className="text-sm font-medium text-content">
            {tLang('temple.total_donations')}: <span className="font-bold">{formatPaiseToRupeeString(form.totalDonationsPaise)}</span>
          </div>

          {/* Family Members */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-content-muted uppercase tracking-wide">{tLang('temple.family_members')}</label>
              <button onClick={addFamilyMember} className="flex items-center gap-1 text-xs text-accent font-semibold">
                <Plus className="w-3 h-3" />{tLang('salon.add_stylist')}</button>
            </div>
            {(form.familyMembers || []).map((m, i) => (
              <div key={i} className="bg-surface-subtle rounded-lg p-2 mb-2 grid grid-cols-3 gap-2 items-center">
                <input className="px-2 py-1 rounded border border-border bg-surface text-content text-xs focus:outline-none"
                  placeholder={tLang('ui.name')} value={m.name} onChange={(e) => updateFamilyMember(i, 'name', e.target.value)} />
                <select className="px-2 py-1 rounded border border-border bg-surface text-content text-xs focus:outline-none"
                  value={m.relationship} onChange={(e) => updateFamilyMember(i, 'relationship', e.target.value)}>
                  {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <button onClick={() => removeFamilyMember(i)} className="text-red-500 hover:text-red-700 flex justify-center">
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Recent Bookings */}
          {bookings.length > 0 && (
            <div>
              <label className="text-xs font-bold text-content-muted uppercase tracking-wide mb-2 block">{tLang('ui.recent_bookings')}</label>
              <div className="space-y-1">
                {bookings.map((b) => (
                  <div key={b.id} className="flex items-center gap-2 bg-surface-subtle rounded-lg px-3 py-1.5">
                    <div className="flex-1 min-w-0">
                      <span className="text-xs font-medium text-content">{b.sevaName}</span>
                      <span className="text-xs text-content-muted ml-2">{b.date}</span>
                    </div>
                    {b.devoteePhone && b.status === 'booked' && (
                      <button onClick={() => sendWa(b)} className="text-green-600 hover:text-green-700">
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-border">
            <button onClick={handleSave} disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-accent text-accent-text text-sm font-bold hover:opacity-90 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-border text-content text-sm font-medium hover:bg-surface-subtle">{tLang('btn.close')}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const DevoteeView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const [devotees, setDevotees] = useState<Devotee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Devotee | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await db.devotees.orderBy('name').toArray();
      setDevotees(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = devotees.filter((d) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return d.name.toLowerCase().includes(q) || (d.phone || '').includes(q);
  });

  const handleAddNew = async () => {
    if (!newName.trim()) { showToast(tLang('ui.name_required'), 'error'); return; }
    const id = await db.devotees.add({
      name: newName.trim(),
      phone: newPhone.trim() || undefined,
      totalDonationsPaise: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as Devotee);
    showToast(tLang('ui.devotee_added'), 'success');
    setNewName(''); setNewPhone(''); setShowAddForm(false);
    await load();
    const d = await db.devotees.get(id as number);
    if (d) setSelected(d);
  };

  const handleSave = async (updated: Devotee) => {
    await db.devotees.put(updated);
    await load();
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-content">{tLang('temple.devotees')}</h1>
          <p className="text-xs text-content-muted mt-0.5">{devotees.length} {tLang('ui.devotees_on_record')}</p>
        </div>
        <button onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-accent-text text-xs font-bold hover:opacity-90">
          <Plus className="w-3.5 h-3.5" /> {tLang('ui.add_devotee')}
        </button>
      </div>

      {showAddForm && (
        <div className="bg-surface rounded-xl border border-border p-4 mb-4 flex gap-2">
          <input className="flex-1 px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            placeholder={tLang('ui.name_1')} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
          <input type="tel" className="w-36 px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            placeholder={tLang('ui.phone_1')} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
          <button onClick={handleAddNew}
            className="px-4 py-2 rounded-lg bg-accent text-accent-text text-sm font-bold hover:opacity-90">{tLang('salon.add_stylist')}</button>
        </div>
      )}

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
        <input className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-surface text-content text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-accent"
          placeholder={tLang('ui.search_by_name_or_phone')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="text-center text-content-muted text-sm py-8">{tLang('common.loading')}</div>
      ) : (
        <div className="space-y-1">
          {filtered.map((d) => (
            <button key={d.id} onClick={() => setSelected(d)}
              className="w-full text-left bg-surface rounded-xl border border-border px-4 py-3 hover:bg-surface-subtle flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-bold shrink-0">
                {d.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm text-content truncate">{d.name}</p>
                <p className="text-xs text-content-muted">{d.phone || 'No phone'} {d.gothra ? `• ${d.gothra}` : ''}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs font-medium text-content">{formatPaiseToRupeeString(d.totalDonationsPaise)}</p>
                <p className="text-[10px] text-content-muted">{tLang('common.total')}</p>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-content-muted shrink-0" />
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-center text-content-muted text-sm py-8">{tLang('ui.no_devotees_found')}</div>
          )}
        </div>
      )}

      {selected && (
        <DevoteeDrawer
          devotee={selected}
          onClose={() => setSelected(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

