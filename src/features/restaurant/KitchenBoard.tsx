import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChefHat } from 'lucide-react';
import { db } from '@/lib/database/db';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/context/ToastContext';
import type { KotTicket } from '@/types/models';

const stages = ['new', 'preparing', 'ready'] as const;
const next = { new: 'preparing', preparing: 'ready', ready: 'served' } as const;

function readItems(ticket: KotTicket) {
  try {
    const items: unknown = JSON.parse(ticket.itemsJson);
    if (Array.isArray(items) && items.every(item => typeof item?.name === 'string' &&
      Number.isFinite(item.quantity) && (item.modifiers == null || Array.isArray(item.modifiers)))) {
      return items as { name: string; quantity: number; modifiers?: string[] }[];
    }
  } catch { /* Damaged tickets stay visible for manual review. */ }
  return null;
}

export function KitchenBoard() {
  const { t, locale } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const tickets = useLiveQuery(() => db.kotTickets.where('stage').anyOf([...stages])
    .filter(ticket => !ticket.isReprint).sortBy('printedAt'), []) ?? [];
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [open]);

  const advance = async (ticket: KotTicket, stage: typeof stages[number]) => {
    try {
      const changed = await db.transaction('rw', db.kotTickets, async () => {
        const current = await db.kotTickets.get(ticket.id!);
        if (current?.stage !== stage || current.isReprint) return false;
        await db.kotTickets.update(ticket.id!, { stage: current.isCancellation ? 'served' : next[stage], stageChangedAt: new Date().toISOString() });
        return true;
      });
      if (!changed) showToast(t('service.changed'), 'warning');
    } catch { showToast(t('common.error'), 'error'); }
  };

  return <>
    <Button size="sm" variant="outline" className="gap-2" onClick={() => setOpen(true)} data-kitchen>
      <ChefHat size={17} /> {t('kitchen.title')} <span className="tabular-nums">{tickets.length}</span>
    </Button>
    <Modal isOpen={open} onClose={() => setOpen(false)} size="4xl" title={t('kitchen.title')}>
      <div className="grid gap-4 md:grid-cols-3">
        {stages.map(stage => {
          const lane = tickets.filter(ticket => ticket.stage === stage);
          return <section key={stage} data-stage={stage} className="min-w-0 rounded-xl bg-surface p-3 space-y-3">
            <h3 className="flex justify-between text-sm font-semibold">
              {t('kitchen.' + stage)} <span>{lane.length}</span>
            </h3>
            {lane.map(ticket => {
              const items = readItems(ticket);
              const minutes = Math.max(0, Math.floor((now - Date.parse(ticket.printedAt)) / 60000));
              return <article key={ticket.id} className="pb-card p-4 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <strong>{ticket.tableNumber} · #{ticket.ticketNumber}</strong>
                  <time dateTime={ticket.printedAt} className="text-xs text-content-muted tabular-nums">
                    {Number.isFinite(minutes) && new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute' }).format(minutes)}
                  </time>
                </div>
                {ticket.isCancellation && <strong className="block text-rose-600">{t('invoices.cancelled')}</strong>}
                {items ? <ul className="divide-y divide-border">
                  {items.map((item, index) => <li key={index} className="py-2 text-sm">
                    <strong className="text-accent">{item.quantity} × </strong>{item.name}
                    {item.modifiers?.length ? <p className="font-semibold text-amber-700 dark:text-amber-300">{item.modifiers.join(' · ')}</p> : null}
                  </li>)}
                </ul> : <p role="alert">{t('common.error')}</p>}
                <Button fullWidth disabled={!items} onClick={() => advance(ticket, stage)}>{ticket.isCancellation ? t('ui.done') : t('kitchen.' + next[stage])}</Button>
              </article>;
            })}
          </section>;
        })}
      </div>
    </Modal>
  </>;
}
