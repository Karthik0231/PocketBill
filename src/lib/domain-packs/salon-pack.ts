import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.salon;

export interface StylistCommission {
  stylistId: string;
  stylistName: string;
  serviceName: string;
  servicePricePaise: number;
  commissionPercent: number;
  commissionPaise: number;
}

export interface AppointmentSlot {
  slotTime: string; // e.g. "10:00 AM"
  stylistName: string;
  clientName?: string;
  clientPhone?: string;
  serviceName?: string;
  status: 'available' | 'booked' | 'in-service' | 'completed';
}

/**
 * Generates initial daily appointment slots for assigned salon stylists.
 */
export function generateDailyAppointmentSlots(
  stylists: string[],
  startHour: number = 9,
  endHour: number = 20
): AppointmentSlot[] {
  const slots: AppointmentSlot[] = [];
  for (let hour = startHour; hour < endHour; hour++) {
    const formattedHour = hour > 12 ? `${hour - 12}:00 PM` : hour === 12 ? '12:00 PM' : `${hour}:00 AM`;
    for (const stylist of stylists) {
      slots.push({
        slotTime: formattedHour,
        stylistName: stylist,
        status: 'available',
      });
    }
  }
  return slots;
}

/**
 * Calculates stylist commission in integer paise.
 * Example: Rs 650 facial (65000 paise) at 20% commission -> 13000 paise (Rs 130).
 */
export function calculateStylistCommission(servicePricePaise: number, commissionPercent: number): number {
  if (!Number.isFinite(servicePricePaise) || !Number.isFinite(commissionPercent) || servicePricePaise <= 0 || commissionPercent <= 0) {
    return 0;
  }
  return Math.round((servicePricePaise * commissionPercent) / 100);
}

export const SALON_PACK: DomainPackConfig = {
  id: 'salon-spa',
  version: 1,
  name: 'Salon, Spa & Beauty Services',
  description: 'Stylist commissions, client chair scheduling, beauty combos, and retail cosmetics inventory.',
  iconName: 'Scissors',
  terminology: {
    item: 'Service / Treatment',
    itemPlural: 'Services',
    customer: 'Client / Guest',
    customerPlural: 'Clients',
    bill: 'Service Invoice',
    billPlural: 'Invoices',
    stock: 'Product Inventory',
    discount: 'Package Discount',
    supplier: 'Cosmetics Brand Distributor',
    staff: 'Stylist / Therapist',
    subtotal: 'Service Subtotal',
    total: 'Invoice Total',
    tax: 'GST (18% SAC 9997)',
    payment: 'Payment Mode',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'durationMinutes', label: 'Service Duration (Minutes)', type: 'number', visible: true },
    { key: 'defaultCommissionPercent', label: 'Stylist Commission (%)', type: 'number', visible: true },
    { key: 'sacCode', label: 'SAC Code (9997 Beauty Services)', type: 'text', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Client Mobile Number', type: 'text', visible: true, required: true },
    { key: 'anniversary', label: 'Birthdate / Anniversary', type: 'text', visible: true },
    { key: 'preferredStylist', label: 'Preferred Stylist', type: 'text', visible: true },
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

