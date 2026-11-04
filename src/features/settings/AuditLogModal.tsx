import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Pill } from '@/components/ui/Pill';
import { Download, Shield, Search, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { exportAuditLogsToCsv } from '@/lib/security/audit-logger';
import { AuditLogEntry, AuditSeverity } from '@/types/auth';

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({ isOpen, onClose }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');

  const logs = useLiveQuery(
    async () => {
      if (!db.auditLogs) return [];
      return await db.auditLogs.reverse().toArray();
    },
    [],
    []
  );

  const filteredLogs = (logs || []).filter((log) => {
    if (selectedSeverity !== 'all' && log.severity !== selectedSeverity) {
      return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      return (
        log.action.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExport = () => {
    if (filteredLogs.length > 0) {
      exportAuditLogsToCsv(filteredLogs);
    }
  };

  const getSeverityBadge = (severity: AuditSeverity) => {
    if (severity === 'critical') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
          <AlertCircle className="w-3 h-3" />
          <span>CRITICAL</span>
        </span>
      );
    }
    if (severity === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <AlertTriangle className="w-3 h-3" />
          <span>WARNING</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
        <Info className="w-3 h-3" />
        <span>INFO</span>
      </span>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Security & Audit Trail Logs" maxWidth="3xl">
      <div className="space-y-4">
        {/* Controls: Search, Filter, Export */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              placeholder="Search actions, staff or details..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-neutral-100 dark:bg-neutral-800 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 focus:outline-hidden"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>

            <Button
              size="sm"
              variant="outline"
              onClick={handleExport}
              disabled={filteredLogs.length === 0}
              className="h-8 gap-1.5 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No audit log entries recorded matching current criteria.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-neutral-50 dark:bg-neutral-850 sticky top-0 border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60 font-mono">
                {filteredLogs.map((log, idx) => (
                  <tr
                    key={log.id || idx}
                    className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 text-neutral-500 text-[11px] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-sans font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-neutral-800 dark:text-neutral-200">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-neutral-600 dark:text-neutral-400 text-[11px]">
                      {log.details}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{getSeverityBadge(log.severity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Legal Disclaimer */}
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500">
          Audit logs are permanently recorded in local IndexedDB. Exports are provided for statutory CA and tax compliance verification.
        </p>
      </div>
    </Modal>
  );
};

