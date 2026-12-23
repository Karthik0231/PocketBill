import { branch } from '@/lib/database/branch';
import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Lock, KeyRound, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { encryptBackup, decryptBackup } from '@/lib/export/encrypted-backup';
import { exportDatabaseToJson, downloadFile } from '@/lib/export/json-backup';

interface EncryptedBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'export' | 'decrypt';
  encryptedContentToDecrypt?: string;
  onDecryptedSuccess?: (decryptedJson: string) => void;
  onToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const EncryptedBackupModal: React.FC<EncryptedBackupModalProps> = ({
  isOpen,
  onClose,
  mode,
  encryptedContentToDecrypt = '',
  onDecryptedSuccess,
  onToast,
}) => {
  const { t: uiText } = useTranslation();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setConfirmPassword('');
      setError(null);
      setIsProcessing(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExportEncrypted = async () => {
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const rawJson = await exportDatabaseToJson();
      const encryptedJson = await encryptBackup(rawJson, password);
      const dateStr = new Date().toISOString().split('T')[0];
      downloadFile(
        encryptedJson,
        `PocketBill_${branch}_Encrypted_${dateStr}.pbenc`,
        'application/json'
      );
      onToast('AES-256 encrypted backup downloaded successfully', 'success');
      onClose();
    } catch (err: any) {
      setError(`Encryption failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDecryptFile = async () => {
    if (!password) {
      setError('Please enter the decryption password.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const decrypted = await decryptBackup(encryptedContentToDecrypt, password);
      onToast('Backup decrypted successfully', 'success');
      if (onDecryptedSuccess) {
        onDecryptedSuccess(decrypted);
      }
      onClose();
    } catch (err: any) {
      setError(`Decryption failed: Incorrect password or corrupted file.`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'export' ? 'Create AES-256 Encrypted Backup' : 'Decrypt Encrypted Backup'}
      maxWidth="md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 bg-surface-subtle rounded-xl border border-border text-xs">
          <Lock className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-semibold text-content">
              {mode === 'export' ? 'Military-Grade AES-GCM 256-Bit Protection' : 'Encrypted File Detected'}
            </span>
            <p className="text-neutral-500">
              {mode === 'export'
                ? 'Your backup will be encrypted with PBKDF2 (200,000 rounds) and AES-GCM. Without this password, data cannot be recovered by anyone.'
                : 'Enter the password used when creating this encrypted backup file to proceed with data preview and restoration.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <Input
            label={uiText('ui.backup_password')}
            type="password"
            placeholder={uiText('ui.enter_secure_password')}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
          />

          {mode === 'export' && (
            <Input
              label={uiText('ui.confirm_password')}
              type="password"
              placeholder={uiText('ui.confirm_password_1')}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError(null);
              }}
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isProcessing}>
            {uiText('btn.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={mode === 'export' ? handleExportEncrypted : handleDecryptFile}
            disabled={isProcessing}
            className="gap-1.5"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{uiText('ui.processing')}</span>
              </>
            ) : mode === 'export' ? (
              <>
                <KeyRound className="w-4 h-4" />
                <span>{uiText('ui.encrypt_download_pbenc')}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>{uiText('ui.decrypt_preview')}</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

