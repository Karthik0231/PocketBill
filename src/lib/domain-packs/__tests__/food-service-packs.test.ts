import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../registry';
import {
  formatKotTicketText,
  KotTicket,
  RestaurantTable,
  splitBillPaise,
  getNextTokenNumber,
} from '../restaurant-pack';
import { calculateStylistCommission, generateDailyAppointmentSlots } from '../salon-pack';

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

  it('splits bills equally across N people in integer paise with exact total preservation', () => {
    // Rs 100.00 (10000 paise) split 3 ways -> 3334, 3333, 3333 = 10000
    const shares3 = splitBillPaise(10000, 3);
    expect(shares3).toEqual([3334, 3333, 3333]);
    expect(shares3.reduce((a, b) => a + b, 0)).toBe(10000);

    // Rs 500.50 (50050 paise) split 4 ways -> 12513, 12513, 12512, 12512 = 50050
    const shares4 = splitBillPaise(50050, 4);
    expect(shares4).toEqual([12513, 12513, 12512, 12512]);
    expect(shares4.reduce((a, b) => a + b, 0)).toBe(50050);

    // Single guest or zero
    expect(splitBillPaise(10000, 1)).toEqual([10000]);
    expect(splitBillPaise(0, 3)).toEqual([0]);
  });

  it('increments QSR tokens sequentially and rolls over on date change', () => {
    const day1 = '2026-11-04';
    const day2 = '2026-11-05';

    // First token of day 1
    const t1 = getNextTokenNumber(null, day1);
    expect(t1.nextToken).toBe(1);
    expect(t1.counter.lastTokenNumber).toBe(1);

    // Second token of day 1
    const t2 = getNextTokenNumber(t1.counter, day1);
    expect(t2.nextToken).toBe(2);

    // Rollover on new day
    const t3 = getNextTokenNumber(t2.counter, day2);
    expect(t3.nextToken).toBe(1);
    expect(t3.counter.date).toBe(day2);
  });

  it('generates daily appointment slots for salon stylists', () => {
    const slots = generateDailyAppointmentSlots(['Priya', 'Anand'], 10, 12);
    // 2 hours (10:00 AM, 11:00 AM) x 2 stylists = 4 slots
    expect(slots.length).toBe(4);
    expect(slots[0].stylistName).toBe('Priya');
    expect(slots[0].slotTime).toBe('10:00 AM');
    expect(slots[0].status).toBe('available');
  });
});

