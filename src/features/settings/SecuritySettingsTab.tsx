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
      showToast('Only Owner or Manager can change PIN lock settings.', 'error');
      return;
    }
    if (!securitySettings.pinLockEnabled && staffUsers.length === 0) {
      showToast('Add at least one staff PIN before enabling PIN lock.', 'warning');
      return;
    }
    const next = !securitySettings.pinLockEnabled;
    updateSecuritySettings({ pinLockEnabled: next });
    logAuditEvent('PIN Lock Toggled', `PIN lock ${next ? 'enabled' : 'disabled'}`, 'info');
    showToast(`PIN lock ${next ? 'enabled' : 'disabled'}`, 'success');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerOrManager) {
      showToast('Only Owner or Manager can manage staff accounts.', 'error');
      return;
    }
    if (!newName.trim() || !/^\d{4,6}$/.test(newPin)) {
      showToast('Enter staff name and a 4 to 6 digit numeric PIN.', 'error');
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
      showToast(`Staff "${newName.trim()}" added`, 'success');
      setNewName('');
      setNewPin('');
    } catch (err: any) {
      showToast('Failed to add staff: ' + err.message, 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleResetPin = async (staff: StaffUser) => {
    if (!isOwnerOrManager) {
      showToast('Only Owner or Manager can reset staff PINs.', 'error');
      return;
    }
    const pin = window.prompt(`Enter new 4-6 digit PIN for ${staff.name}:`);
    if (!pin) return;
    if (!/^\d{4,6}$/.test(pin)) {
      showToast('PIN must be 4 to 6 digits.', 'error');
      return;
    }
    const pinSalt = generateSalt();
    const pinHash = await hashPin(pin, pinSalt);
    await db.staffUsers.update(staff.id, { pinHash, pinSalt });
    logAuditEvent('PIN Changed', `Updated PIN for ${staff.name} (${staff.role})`, 'warning');
    showToast(`PIN updated for ${staff.name}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
        <div>
          <h3 className="font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <span>PIN Lock, Staff Roles & Audit Trail</span>
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Note: A local PIN stops casual access on a shared counter device only.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsAuditLogOpen(true)} className="gap-1.5 text-xs">
            <FileText className="w-3.5 h-3.5" />
            <span>Audit Log</span>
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
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-850 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Enable Terminal PIN Lock</p>
            <p className="text-xs text-neutral-500">Require staff PIN to unlock POS & protect Owner actions</p>
          </div>
          <button
            type="button"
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

        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-850 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Auto-Lock Inactivity Timer</p>
            <p className="text-xs text-neutral-500">Automatically lock screen after idle minutes</p>
          </div>
          <select
            value={securitySettings.autoLockMinutes}
            onChange={(e) => updateSecuritySettings({ autoLockMinutes: Number(e.target.value) })}
            className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-neutral-100"
          >
            <option value={0}>Off</option>
            <option value={1}>1 min</option>
            <option value={5}>5 min</option>
            <option value={15}>15 min</option>
            <option value={30}>30 min</option>
          </select>
        </div>
      </div>

      {/* Active Staff & Switcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>Staff Accounts ({staffUsers.length})</span>
          </h4>
          {currentUser && (
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active: {currentUser.name} ({currentUser.role})
            </span>
          )}
        </div>

        <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
          {staffUsers.map((s) => (
            <div key={s.id} className="p-3 flex items-center justify-between gap-2 bg-white dark:bg-neutral-900 text-xs">
              <div>
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">{s.name}</p>
                <p className="text-[11px] text-neutral-500 capitalize">Role: {s.role}</p>
              </div>
              <div className="flex items-center gap-2">
                {currentUser?.id !== s.id && (
                  <Button size="xs" variant="outline" onClick={() => switchUser(s)}>
                    Switch
                  </Button>
                )}
                <Button size="xs" variant="outline" onClick={() => handleResetPin(s)} className="gap-1">
                  <KeyRound className="w-3 h-3" />
                  <span>Reset PIN</span>
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Staff Form */}
        {isOwnerOrManager && (
          <form onSubmit={handleAddStaff} className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-850 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <Input
              label="Staff Name"
              placeholder="e.g. Ramesh (Cashier)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Role</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
              >
                <option value="cashier">Cashier (POS & Khata)</option>
                <option value="manager">Manager (Reports & Stock)</option>
                <option value="owner">Owner (Full Access)</option>
              </select>
            </div>
            <Input
              label="PIN (4-6 digits)"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="1234"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="submit" size="sm" disabled={isAdding} className="h-9 gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Staff</span>
            </Button>
          </form>
        )}
      </div>

      <AuditLogModal isOpen={isAuditLogOpen} onClose={() => setIsAuditLogOpen(false)} />
    </div>
  );
};
