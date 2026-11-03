import React from 'react';
import { useSettings } from '@/context/SettingsContext';
import { HardDrive, AlertTriangle } from 'lucide-react';
import { Pill } from '@/components/ui/Pill';

interface BackupBadgeProps {
  className?: string;
  onClick?: () => void;
  showIconOnlyOnCompact?: boolean;
}

export const BackupBadge: React.FC<BackupBadgeProps> = ({
  className = '',
  onClick,
  showIconOnlyOnCompact = false,
}) => {
  const { settings } = useSettings();
  const lastBackupAt = settings.lastBackupAt;

  let daysAgo: number | null = null;
  let label = 'No Backup Yet';
  let isStale = true;

  if (lastBackupAt) {
    const diffMs = Date.now() - new Date(lastBackupAt).getTime();
    daysAgo = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    isStale = daysAgo >= 3;
    if (daysAgo === 0) {
      label = 'Backed up today';
    } else if (daysAgo === 1) {
      label = 'Backed up yesterday';
    } else {
      label = `Backup ${daysAgo}d ago`;
    }
  }

  return (
    <Pill
      variant={isStale ? 'warning' : 'neutral'}
      size="sm"
      isInteractive={Boolean(onClick)}
      onClick={onClick}
      title={
        lastBackupAt
          ? `Last backup saved: ${new Date(lastBackupAt).toLocaleString()}`
          : 'No database backup on record. Back up your data to avoid device storage loss.'
      }
      className={`gap-1 font-semibold text-[11px] ${
        isStale
          ? 'bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700'
          : 'bg-surface-subtle text-content border-border'
      } ${className}`}
    >
      {isStale ? (
        <AlertTriangle className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
      ) : (
        <HardDrive className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
      )}
      <span className={showIconOnlyOnCompact ? 'hidden xl:inline' : 'inline'}>{label}</span>
    </Pill>
  );
};

