import { db } from '../database/db';
import { AuditLogEntry, AuditSeverity, UserRole } from '@/types/auth';
import { downloadFile } from '../export/json-backup';

let currentActor: { id: string; name: string; role: UserRole } = {
  id: 'owner-default',
  name: 'Store Owner',
  role: 'owner',
};

export function setCurrentAuditActor(actor: { id: string; name: string; role: UserRole }) {
  currentActor = actor;
}

export function requireDataOwner() {
  if (currentActor.role !== 'owner') throw new Error('Owner authorization required');
}

export function getCurrentAuditActor() {
  return currentActor;
}

export async function logAuditEvent(
  action: string,
  details: string,
  severity: AuditSeverity = 'info'
): Promise<void> {
  try {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      actorId: currentActor.id,
      actorName: currentActor.name,
      actorRole: currentActor.role,
      action,
      details,
      severity,
    };

    if (db.auditLogs) {
      await db.auditLogs.add(entry);
    }
  } catch (err) {
    console.error('Failed to log audit event:', err);
  }
}

export function exportAuditLogsToCsv(logs: AuditLogEntry[]): void {
  const headers = ['Timestamp', 'Actor Name', 'Role', 'Action', 'Severity', 'Details'];

  const rows = logs.map((log) => [
    log.timestamp,
    `"${log.actorName.replace(/"/g, '""')}"`,
    log.actorRole,
    `"${log.action.replace(/"/g, '""')}"`,
    log.severity,
    `"${log.details.replace(/"/g, '""')}"`,
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().split('T')[0];
  downloadFile(csvContent, `PocketBill_AuditLog_${dateStr}.csv`, 'text/csv;charset=utf-8;');
}

