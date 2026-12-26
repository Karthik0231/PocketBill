import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { hashPin, generateSalt } from '@/lib/security/pin-auth';
import { logAuditEvent } from '@/lib/security/audit-logger';
import { StaffUser, UserRole } from '@/types/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AuditLogModal } from './AuditLogModal';
import { Lock, ShieldCheck, UserPlus, Users, FileText, KeyRound, CheckCircle2 } from 'lucide-react';

export const SecuritySettingsTab: React.FC = () => {
  const { currentUser, securitySettings, updateSecuritySettings, lockScreen, switchUser, hasRole } = useAuth();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const staffUsers = useLiveQuery(() => db.staffUsers.toArray(), []) || [];

  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('cashier');
  const [newPin, setNewPin] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const isOwnerOrManager = hasRole('manager');

  const handleTogglePinLock = () => {
    if (!isOwnerOrManager) {
      showToast(tLang('ui.only_owner_or_manager_can_change_pin_lock_set'), 'error');
      return;
    }
    if (!securitySettings.pinLockEnabled && !staffUsers.some(s => s.isActive && s.role === 'owner' && s.pinSalt !== 'default_salt_owner')) {
      showToast(tLang('ui.add_at_least_one_staff_pin_before_enabling_pi'), 'warning');
      return;
    }
    const next = !securitySettings.pinLockEnabled;
    updateSecuritySettings({ pinLockEnabled: next });
    logAuditEvent('PIN Lock Toggled', `PIN lock ${next ? 'enabled' : 'disabled'}`, 'info');
    showToast(tLang(next ? 'notice.pin_lock_enabled' : 'notice.pin_lock_disabled'), 'success');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerOrManager || (newRole === 'owner' && !hasRole('owner'))) {
      showToast(tLang('ui.only_owner_or_manager_can_manage_staff_accoun'), 'error');
      return;
    }
    if (!newName.trim() || !/^\d{4,6}$/.test(newPin)) {
      showToast(tLang('ui.enter_staff_name_and_a_4_to_6_digit_numeric_p'), 'error');
      return;
    }
    setIsAdding(true);
    try {
      const pinSalt = generateSalt();
      const pinHash = await hashPin(newPin, pinSalt);
      const id = `staff-${Date.now()}`;
      const now = new Date().toISOString();
      await db.staffUsers.put({
        id,
        name: newName.trim(),
        role: newRole,
        pinHash,
        pinSalt,
        isActive: true,
        createdAt: now,
      });
      logAuditEvent('Staff Added', `Added ${newRole} "${newName.trim()}"`, 'info');
      showToast(`${tLang('notice.staff_member_added')}: ${newName.trim()}`, 'success');
      setNewName('');
      setNewPin('');
    } catch (err: any) {
      showToast('Failed to add staff: ' + err.message, 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleResetPin = async (staff: StaffUser) => {
    if (!isOwnerOrManager || (staff.role === 'owner' && !hasRole('owner'))) {
      showToast(tLang('ui.only_owner_or_manager_can_reset_staff_pins'), 'error');
      return;
    }
    const pin = window.prompt(`Enter new 4-6 digit PIN for ${staff.name}:`);
    if (!pin) return;
    if (!/^\d{4,6}$/.test(pin)) {
      showToast(tLang('ui.pin_must_be_4_to_6_digits'), 'error');
      return;
    }
    const pinSalt = generateSalt();
    const pinHash = await hashPin(pin, pinSalt);
    await db.staffUsers.update(staff.id, { pinHash, pinSalt });
    logAuditEvent('PIN Changed', `Updated PIN for ${staff.name} (${staff.role})`, 'warning');
    showToast(`${tLang('notice.staff_pin_updated')}: ${staff.name}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="font-bold text-content flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <span>{tLang('ui.pin_lock_staff_roles_audit_trail')}</span>
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            {tLang('ui.note_a_local_pin_stops_casual_access_on_a_sha')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsAuditLogOpen(true)} className="gap-1.5 text-xs">
            <FileText className="w-3.5 h-3.5" />
            <span>{tLang('ui.audit_log')}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={lockScreen}
            disabled={!securitySettings.pinLockEnabled}
            className="gap-1.5 text-xs"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{tLang('nav.lock') || 'Lock Now'}</span>
          </Button>
        </div>
      </div>

      {/* PIN Lock & Auto-lock Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-border bg-neutral-50/50 dark:bg-neutral-850 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-content">{tLang('ui.enable_terminal_pin_lock')}</p>
            <p className="text-xs text-neutral-500">{tLang('ui.require_staff_pin_to_unlock_pos_protect_owner')}</p>
          </div>
          <button
            type="button"
            disabled={securitySettings.pinLockEnabled && !hasRole('owner')}
            onClick={handleTogglePinLock}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              securitySettings.pinLockEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200'
            }`}
          >
            {securitySettings.pinLockEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="p-4 rounded-xl border border-border bg-neutral-50/50 dark:bg-neutral-850 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-content">{tLang('ui.auto_lock_inactivity_timer')}</p>
            <p className="text-xs text-neutral-500">{tLang('ui.automatically_lock_screen_after_idle_minutes')}</p>
          </div>
          <select
            value={securitySettings.autoLockMinutes}
            onChange={(e) => updateSecuritySettings({ autoLockMinutes: Number(e.target.value) })}
            className="h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs font-semibold text-content"
          >
            <option value={0}>{tLang('ui.off')}</option>
            <option value={1}>{tLang('ui.1_min')}</option>
            <option value={5}>{tLang('ui.5_min')}</option>
            <option value={15}>{tLang('ui.15_min')}</option>
            <option value={30}>{tLang('ui.30_min')}</option>
          </select>
        </div>
      </div>

      {/* Active Staff & Switcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>{tLang('ui.staff_accounts')}{staffUsers.length})</span>
          </h4>
          {currentUser && (
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {tLang('ui.active')} {currentUser.name} ({currentUser.role})
            </span>
          )}
        </div>

        <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
          {staffUsers.map((s) => (
            <div key={s.id} className="p-3 flex items-center justify-between gap-2 bg-surface-raised text-xs">
              <div>
                <p className="font-semibold text-content">{s.name}</p>
                <p className="text-[11px] text-neutral-500 capitalize">{tLang('ui.role')} {s.role}</p>
              </div>
              <div className="flex items-center gap-2">
                {currentUser?.id !== s.id && (
                  <Button size="xs" variant="outline" onClick={() => securitySettings.pinLockEnabled ? lockScreen() : switchUser(s)}>
                    {tLang('ui.switch')}
                  </Button>
                )}
                <Button size="xs" variant="outline" onClick={() => handleResetPin(s)} className="gap-1">
                  <KeyRound className="w-3 h-3" />
                  <span>{tLang('ui.reset_pin')}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Staff Form */}
        {isOwnerOrManager && (
          <form onSubmit={handleAddStaff} className="p-3.5 rounded-xl border border-border bg-neutral-50/50 dark:bg-neutral-850 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <Input
              label={tLang('ui.staff_name')}
              placeholder={tLang('ui.e_g_ramesh_cashier')}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">{tLang('ui.role_1')}</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs text-content"
              >
                <option value="cashier">{tLang('ui.cashier_pos_khata')}</option>
                <option value="manager">{tLang('ui.manager_reports_stock')}</option>
                {hasRole('owner') && <option value="owner">{tLang('ui.owner_full_access')}</option>}
              </select>
            </div>
            <Input
              label={tLang('ui.pin_4_6_digits')}
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="1234"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="submit" size="sm" disabled={isAdding} className="h-9 gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              <span>{tLang('ui.add_staff')}</span>
            </Button>
          </form>
        )}
      </div>

      <AuditLogModal isOpen={isAuditLogOpen} onClose={() => setIsAuditLogOpen(false)} />
    </div>
  );
};
