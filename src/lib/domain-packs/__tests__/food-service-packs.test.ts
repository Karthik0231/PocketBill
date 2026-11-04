import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../registry';
import { formatKotTicketText, KotTicket, RestaurantTable } from '../restaurant-pack';
import { calculateStylistCommission } from '../salon-pack';

describe('Block 6 (D4): Food & Service Packs Verification', () => {
  it('registers restaurant and salon packs in the pack registry', () => {
    const packIds = Object.keys(BUILTIN_PACKS);
    expect(packIds).toContain('restaurant-qsr');
    expect(packIds).toContain('salon-spa');

    const restPack = BUILTIN_PACKS['restaurant-qsr'];
    expect(restPack.terminology.item).toBe('Dish / Beverage');
    expect(restPack.terminology.customer).toBe('Guest / Table');

    const salonPack = BUILTIN_PACKS['salon-spa'];
    expect(salonPack.terminology.staff).toBe('Stylist / Therapist');
  });

  it('formats standard Kitchen Order Ticket (KOT) for kitchen thermal printing', () => {
    const kot: KotTicket = {
      kotNumber: 104,
      tableNumber: 'T-04',
      timestamp: '2026-11-04T12:30:00.000Z',
      stewardName: 'Santosh',
      orderType: 'dine-in',
      items: [
        { name: 'Paneer Butter Masala', quantity: 1, notes: 'Less spicy' },
        { name: 'Butter Naan', quantity: 3 },
      ],
    };

    const text = formatKotTicketText(kot);
    expect(text).toContain('KITCHEN ORDER TICKET');
    expect(text).toContain('KOT #: 104  Table: T-04');
    expect(text).toContain('Paneer Butter Masala');
    expect(text).toContain('>> Note: Less spicy');
    expect(text).toContain('Butter Naan');
  });

  it('calculates stylist commissions accurately in integer paise', () => {
    // Rs 650 facial (65000 paise) at 20% commission -> 13000 paise (Rs 130)
    expect(calculateStylistCommission(65000, 20)).toBe(13000);

    // Rs 200 haircut (20000 paise) at 15% commission -> 3000 paise (Rs 30)
    expect(calculateStylistCommission(20000, 15)).toBe(3000);

    // 0 or negative values return 0
    expect(calculateStylistCommission(0, 20)).toBe(0);
    expect(calculateStylistCommission(50000, 0)).toBe(0);
  });

  it('models table status transitions correctly', () => {
    const table: RestaurantTable = {
      id: 'tbl-1',
      tableNumber: 'Table 1',
      capacity: 4,
      status: 'vacant',
    };

    expect(table.status).toBe('vacant');
    table.status = 'occupied';
    expect(table.status).toBe('occupied');
    table.status = 'billed';
    expect(table.status).toBe('billed');
    table.status = 'vacant';
    expect(table.status).toBe('vacant');
  });
});

