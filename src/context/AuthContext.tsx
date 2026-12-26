import { scoped } from '@/lib/database/branch';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '@/lib/database/db';
import { StaffUser, UserRole, SecuritySettings } from '@/types/auth';
import { hashPin, verifyPin, checkPinLockout, recordFailedPinAttempt, resetPinLockout } from '@/lib/security/pin-auth';
import { logAuditEvent, setCurrentAuditActor } from '@/lib/security/audit-logger';

interface AuthContextValue {
  currentUser: StaffUser | null;
  isLocked: boolean;
  securitySettings: SecuritySettings;
  updateSecuritySettings: (settings: Partial<SecuritySettings>) => void;
  lockScreen: () => void;
  unlockWithPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  switchUser: (user: StaffUser) => void;
  hasRole: (requiredRole: UserRole) => boolean;
}

const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  pinLockEnabled: false,
  autoLockMinutes: 0, // Disabled by default
  requireManagerForDiscounts: true,
  requireManagerForRefunds: true,
  requireManagerForPriceOverride: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>(() => {
    try {
      const saved = localStorage.getItem(scoped('pocketbill_security_settings'));
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_SECURITY_SETTINGS;
  });

  const [isLocked, setIsLocked] = useState(securitySettings.pinLockEnabled);

  const [accessReady, setAccessReady] = useState(false);
  useEffect(() => {
    let active = true;
    async function initUser() {
      const restored = await db.staffUsers.filter(user => !!user.restoredOwner && user.isActive && user.role === 'owner').first();
      const owner = await db.staffUsers.get('owner-default');
      if (!active) return;
      if (restored && !securitySettings.pinLockEnabled) {
        const protectedSettings = { ...securitySettings, pinLockEnabled: true };
        setSecuritySettings(protectedSettings);
        try { localStorage.setItem(scoped('pocketbill_security_settings'), JSON.stringify(protectedSettings)); }
        catch { /* The restored owner record still requires a PIN on next launch. */ }
        setIsLocked(true);
      } else if (!securitySettings.pinLockEnabled && owner) {
        setCurrentUser(owner);
        setCurrentAuditActor({ id: owner.id, name: owner.name, role: owner.role });
      }
      setAccessReady(true);
    }
    void initUser().catch(() => {
      if (active) { setIsLocked(true); setAccessReady(true); }
    });
    return () => { active = false; };
  }, []);

  const updateSecuritySettings = useCallback((updates: Partial<SecuritySettings>) => {
    if (updates.pinLockEnabled === false && currentUser?.role !== 'owner') return;
    if (updates.pinLockEnabled === false) {
      void db.staffUsers.filter(user => !!user.restoredOwner).modify({ restoredOwner: false });
    }
    setSecuritySettings((prev) => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem(scoped('pocketbill_security_settings'), JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [currentUser?.role]);

  const lockScreen = useCallback(() => {
    if (securitySettings.pinLockEnabled) {
      setIsLocked(true);
      logAuditEvent('Screen Locked', 'Terminal manually or automatically locked', 'info');
    }
  }, [securitySettings.pinLockEnabled]);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<{ success: boolean; error?: string }> => {
      try {
        const lockout = checkPinLockout();
        if (lockout.isLockedOut) {
          return {
            success: false,
            error: `Too many failed attempts. Terminal locked for ${lockout.remainingSeconds}s.`,
          };
        }

        if (!db.staffUsers) return { success: true };
        const staff = await db.staffUsers.filter(user => !!user.isActive).toArray();

        // Never allow the factory PIN to unlock a protected terminal.
        for (const user of staff) {
          if (user.pinSalt === 'default_salt_owner') continue;
          const isMatch = await verifyPin(pin, user.pinSalt, user.pinHash);
          if (isMatch) {
            resetPinLockout();
            setCurrentUser(user);
            setCurrentAuditActor({
              id: user.id,
              name: user.name,
              role: user.role,
            });
            setIsLocked(false);
            logAuditEvent('Terminal Unlocked', `Unlocked by ${user.name} (${user.role})`, 'info');
            return { success: true };
          }
        }

        const attemptState = recordFailedPinAttempt();
        if (attemptState.isLockedOut) {
          logAuditEvent('Brute Force Lockout', `Terminal locked for ${attemptState.remainingSeconds}s after ${attemptState.attempts} failed tries`, 'critical');
          return {
            success: false,
            error: `Account locked for ${attemptState.remainingSeconds}s due to 5 failed attempts.`,
          };
        }

        logAuditEvent('Failed PIN Attempt', `Incorrect PIN entered (attempt ${attemptState.attempts}/5)`, 'warning');
        return { success: false, error: `Incorrect PIN (${attemptState.attempts}/5). Please try again.` };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Authentication error' };
      }
    },
    []
  );

  const switchUser = useCallback((user: StaffUser) => {
    setCurrentUser(user);
    setCurrentAuditActor({
      id: user.id,
      name: user.name,
      role: user.role,
    });
    logAuditEvent('Staff Switched', `Switched active cashier to ${user.name}`, 'info');
  }, []);

  const hasRole = useCallback(
    (requiredRole: UserRole): boolean => {
      if (!currentUser) return true;
      if (currentUser.role === 'owner') return true;
      if (currentUser.role === 'manager' && requiredRole !== 'owner') return true;
      return currentUser.role === requiredRole;
    },
    [currentUser]
  );

  // Auto-lock timer on user inactivity
  useEffect(() => {
    if (!securitySettings.pinLockEnabled || securitySettings.autoLockMinutes <= 0) return;

    let timer: any;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setIsLocked(true);
      }, securitySettings.autoLockMinutes * 60 * 1000);
    };

    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [securitySettings.pinLockEnabled, securitySettings.autoLockMinutes]);

  const value = useMemo(
    () => ({
      currentUser,
      isLocked,
      securitySettings,
      updateSecuritySettings,
      lockScreen,
      unlockWithPin,
      switchUser,
      hasRole,
    }),
    [
      currentUser,
      isLocked,
      securitySettings,
      updateSecuritySettings,
      lockScreen,
      unlockWithPin,
      switchUser,
      hasRole,
    ]
  );

  if (!accessReady) return null;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

