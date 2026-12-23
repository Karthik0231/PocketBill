import { useEffect, useState } from 'react';
import { Store } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { branch, branchCodes, switchBranch, validCode } from '@/lib/database/branch';
import { Button } from '@/components/ui/Button';

export function BranchPanel({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation();
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  useEffect(() => {
    const load = () => branchCodes().then(setCodes).catch(() => showToast(t('common.error'), 'error'));
    void load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [t, showToast]);
  if (!hasRole('owner')) return null;
  function open(next: string) {
    if (dirty || !validCode(next) || !window.confirm(t('branch.switch') + ' · ' + next + '?')) return;
    try { switchBranch(next); } catch { showToast(t('common.error'), 'error'); }
  }
  return (
    <details className="rounded-lg border border-border bg-surface p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        <Store className="inline mx-2 h-4 w-4" />{t('branch.title')} · {branch}
      </summary>
      <p className="my-3 text-xs text-content-muted">{t('branch.help')}</p>
      {dirty && <p role="status" className="mb-3 text-xs">{t('branch.save')}</p>}
      <div className="flex flex-wrap gap-2">
        {codes.map(c => <Button key={c} type="button" size="sm" variant={c === branch ? 'primary' : 'outline'}
          disabled={dirty || c === branch} onClick={() => open(c)}>{c}</Button>)}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <input className="min-w-0 flex-auto rounded-md border border-border bg-surface-raised px-3 py-2"
          aria-label={t('branch.code')} placeholder={t('branch.code')} value={code} maxLength={10}
          onChange={e => setCode(e.target.value.toUpperCase().trim())} />
        <Button type="button" size="sm" disabled={dirty || !codes.length || !validCode(code) || codes.includes(code)}
          onClick={() => open(code)}>{t('branch.create')}</Button>
      </div>
    </details>
  );
}
