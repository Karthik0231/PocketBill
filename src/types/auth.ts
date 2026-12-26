export type UserRole = 'cashier' | 'manager' | 'owner';

export interface StaffUser {
  restoredOwner?: boolean;
  id: string;
  name: string;
  role: UserRole;
  pinHash: string;
  pinSalt: string;
  isActive: boolean;
  createdAt: string;
}

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogEntry {
  id?: number;
  timestamp: string;
  actorId?: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  details: string;
  severity: AuditSeverity;
}

export interface SecuritySettings {
  pinLockEnabled: boolean;
  autoLockMinutes: number; // 0 = disabled, 1, 3, 5, 15
  requireManagerForDiscounts: boolean;
  requireManagerForRefunds: boolean;
  requireManagerForPriceOverride: boolean;
}

