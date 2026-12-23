import type { InvoiceItem } from '@/types/models';

export function batchText(item: InvoiceItem) {
  return item.allocations?.map(a => a.batchNumber + ' / ' + a.expiryDate).join(', ') ?? '';
}
