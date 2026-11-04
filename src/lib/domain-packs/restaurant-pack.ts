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
  timestamp: string;
  stewardName?: string;
  orderType: 'dine-in' | 'takeaway' | 'delivery';
  items: KotItem[];
}

/**
 * Formats a clean, standard Kitchen Order Ticket (KOT) for 58mm or 80mm thermal printers.
 */
export function formatKotTicketText(kot: KotTicket): string {
  const lines: string[] = [];
  lines.push('================================');
  lines.push(`     KITCHEN ORDER TICKET       `);
  lines.push(`KOT #: ${kot.kotNumber}  Table: ${kot.tableNumber}`);
  lines.push(`Type: ${kot.orderType.toUpperCase()}  Time: ${kot.timestamp.substring(11, 16)}`);
  if (kot.stewardName) {
    lines.push(`Steward: ${kot.stewardName}`);
  }
  lines.push('--------------------------------');
  lines.push('QTY  ITEM DESCRIPTION');
  lines.push('--------------------------------');

  for (const it of kot.items) {
    const qtyStr = String(it.quantity).padEnd(4, ' ');
    lines.push(`${qtyStr} ${it.name}`);
    if (it.notes) {
      lines.push(`     >> Note: ${it.notes}`);
    }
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

