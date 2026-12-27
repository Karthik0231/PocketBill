import { en } from '../i18n/locales/en';
import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.restaurant_cafe;

export type TableStatus = 'vacant' | 'occupied' | 'billed';

export interface RestaurantTable {
  id: string;
  tableNumber: string;
  capacity: number;
  status: TableStatus;
  activeOrderId?: string;
  guestCount?: number;
}

export interface KotItem {
  name: string;
  quantity: number;
  notes?: string;
}

export interface KotTicket {
  kotNumber: number;
  tableNumber: string;
  roundNumber?: number;
  timestamp: string;
  stewardName?: string;
  orderType: 'dine-in' | 'takeaway' | 'delivery';
  items: KotItem[];
}

/**
 * Splits a total bill amount in integer paise equally across N people.
 * Distributes remainder 1 paise to first guests so the sum matches totalPaise exactly.
 */
export function splitBillPaise(totalPaise: number, numGuests: number): number[] {
  if (numGuests <= 1 || totalPaise <= 0) return [Math.max(0, totalPaise)];
  const baseShare = Math.floor(totalPaise / numGuests);
  const remainder = totalPaise % numGuests;

  const shares: number[] = [];
  for (let i = 0; i < numGuests; i++) {
    shares.push(baseShare + (i < remainder ? 1 : 0));
  }
  return shares;
}

export interface QsrDailyTokenCounter {
  date: string; // YYYY-MM-DD
  lastTokenNumber: number;
}

/**
 * Generates next sequential token for QSR / fast food, resetting at midnight or date rollover.
 */
export function getNextTokenNumber(
  current: QsrDailyTokenCounter | null | undefined,
  today: string
): { counter: QsrDailyTokenCounter; nextToken: number } {
  if (!current || current.date !== today) {
    return {
      counter: { date: today, lastTokenNumber: 1 },
      nextToken: 1,
    };
  }
  const nextToken = current.lastTokenNumber + 1;
  return {
    counter: { date: today, lastTokenNumber: nextToken },
    nextToken,
  };
}

/**
 * Formats a clean, standard Kitchen Order Ticket (KOT) for 58mm or 80mm thermal printers.
 */
export function formatKotTicketText(kot: KotTicket, t: (key: string) => string = key => en[key]): string {
  const time = new Date(kot.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const lines = [
    '================================',
    t('receipt.kot'),
    `KOT #: ${kot.kotNumber}  ${t('receipt.table')}: ${kot.tableNumber}`,
  ];
  if (kot.roundNumber) lines.push(`${t('receipt.round')} #${kot.roundNumber}`);
  lines.push(`${t('ui.type')}: ${t('receipt.' + kot.orderType)}  ${t('ui.time')}: ${time}`);
  if (kot.stewardName) lines.push(`${t('receipt.steward')}: ${kot.stewardName}`);
  lines.push('--------------------------------', `${t('ui.qty')}   ${t('ui.item')}`, '--------------------------------');
  for (const it of kot.items) {
    lines.push(`${String(it.quantity).padEnd(4, ' ')}  ${it.name}`);
    if (it.notes) lines.push(`    >> ${t('ui.note')} ${it.notes}`);
  }
  lines.push('================================');
  return lines.join('\n');
}

export const RESTAURANT_PACK: DomainPackConfig = {
  id: 'restaurant-qsr',
  version: 1,
  name: 'Restaurant, Cafe & QSR',
  description: 'Table seating map, Kitchen Order Tickets (KOT), course management, parcel charges, and fast food tokens.',
  iconName: 'UtensilsCrossed',
  terminology: {
    item: 'Dish / Beverage',
    itemPlural: 'Dishes',
    customer: 'Guest / Table',
    customerPlural: 'Guests',
    bill: 'Food Bill / KOT',
    billPlural: 'Food Bills',
    stock: 'Kitchen Portions',
    discount: 'Complimentary / Discount',
    supplier: 'Vendor / Dairy Depot',
    staff: 'Captain / Steward',
    subtotal: 'Food Subtotal',
    total: 'Final Bill Amount',
    tax: 'GST (5% No ITC)',
    payment: 'Payment Mode',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'spiceLevel', label: 'Spice Level (Mild/Medium/Hot)', type: 'text', visible: true },
    { key: 'kitchenStation', label: 'Kitchen Station (Tandoor/Curry/Beverage)', type: 'text', visible: true },
    { key: 'isParcelChargeApplicable', label: 'Include Parcel Packaging Charge', type: 'boolean', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Guest Contact (Takeaway/Delivery)', type: 'text', visible: true, required: false },
    { key: 'deliveryAddress', label: 'Delivery Address & Landmark', type: 'text', visible: true },
  ],
  defaultUnits: preset.suggestedUnits,
  defaultGstSlabs: [0, 5, 12, 18],
  starterCategories: preset.sampleCategories,
  sampleProducts: (preset.starterProducts || []).map((p) => ({
    name: p.name,
    category: p.category,
    unit: p.unit,
    sellingPricePaise: Math.round(p.sellingPrice * 100),
    gstRate: p.gstRate,
  })),
};

