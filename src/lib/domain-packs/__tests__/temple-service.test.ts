import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/database/db';
import {
  getFinancialYearString,
  getNextSevaReceiptNumber,
  getNextDonationReceiptNumber,
  getNextDailyTokenNumber,
  checkSlotCapacity,
  bookSevaAtomically,
  cancelSevaBookingAtomically,
  rescheduleSevaBookingAtomically,
  recordDonationAtomically,
  recordHundiCollectionAtomically,
  generateDevoteeWhatsAppReminder,
} from '../temple-service';
import { paiseToWords } from '@/lib/utils/number-to-words';

describe('Temple Service Domain Logic & Atomicity', () => {
  beforeEach(async () => {
    await db.sevas.clear();
    await db.devotees.clear();
    await db.sevaBookings.clear();
    await db.donations.clear();
    await db.hundiCollections.clear();
    await db.auditLogs.clear();
  });

  it('correctly calculates financial year string across year boundaries', () => {
    // April 1, 2026 -> 2026-27
    expect(getFinancialYearString(new Date(2026, 3, 1))).toBe('2026-27');
    // March 31, 2027 -> 2026-27
    expect(getFinancialYearString(new Date(2027, 2, 31))).toBe('2026-27');
    // January 15, 2026 -> 2025-26
    expect(getFinancialYearString(new Date(2026, 0, 15))).toBe('2025-26');
    // December 31, 2025 -> 2025-26
    expect(getFinancialYearString(new Date(2025, 11, 31))).toBe('2025-26');
  });

  it('generates sequential receipts for seva bookings and donations', async () => {
    const d1 = new Date(2026, 3, 5); // April 2026
    const r1 = await getNextSevaReceiptNumber(d1);
    expect(r1).toBe('SB-2026-27/0001');

    await db.sevaBookings.add({
      receiptNo: r1,
      tokenNo: 1,
      sevaId: 1,
      sevaName: 'Archana',
      devoteeName: 'Devotee A',
      sankalpa: 'Sankalpa text',
      date: '2026-04-05',
      slot: 'Morning 08:00 AM',
      amountPaise: 5000,
      payments: [{ id: 'p1', method: 'cash', amountPaise: 5000, date: '2026-04-05' }],
      status: 'booked',
      createdAt: '2026-04-05T08:00:00.000Z',
    });

    const r2 = await getNextSevaReceiptNumber(d1);
    expect(r2).toBe('SB-2026-27/0002');

    const don1 = await getNextDonationReceiptNumber(d1);
    expect(don1).toBe('DON-2026-27/0001');

    await db.donations.add({
      receiptNumber: don1,
      head: 'annadanam',
      devoteeName: 'Donor A',
      amountPaise: 100000,
      paymentMethod: 'upi',
      date: '2026-04-05',
      is80GEligible: true,
      createdAt: '2026-04-05T08:30:00.000Z',
    });

    const don2 = await getNextDonationReceiptNumber(d1);
    expect(don2).toBe('DON-2026-27/0002');
  });

  it('checks slot capacity and prevents overbooking when slot is full', async () => {
    const sevaId = await db.sevas.add({
      name: 'Rudra Abhisheka',
      category: 'Abhisheka',
      pricePaise: 50000,
      scheduleType: 'daily',
      maxCapacityDaily: 2,
      isActive: true,
    });

    const capBefore = await checkSlotCapacity(sevaId as number, '2026-05-01', 'Morning');
    expect(capBefore.maxCapacity).toBe(2);
    expect(capBefore.bookedCount).toBe(0);
    expect(capBefore.remainingCapacity).toBe(2);
    expect(capBefore.isFull).toBe(false);

    // Book first
    await bookSevaAtomically({
      sevaId: sevaId as number,
      sevaName: 'Rudra Abhisheka',
      devoteeName: 'Devotee 1',
      sankalpa: 'Sankalpa 1',
      date: '2026-05-01',
      slot: 'Morning',
      amountPaise: 50000,
      payments: [{ id: 'p1', method: 'cash', amountPaise: 50000, date: '2026-05-01' }],
    });

    // Book second
    await bookSevaAtomically({
      sevaId: sevaId as number,
      sevaName: 'Rudra Abhisheka',
      devoteeName: 'Devotee 2',
      sankalpa: 'Sankalpa 2',
      date: '2026-05-01',
      slot: 'Morning',
      amountPaise: 50000,
      payments: [{ id: 'p2', method: 'cash', amountPaise: 50000, date: '2026-05-01' }],
    });

    const capFull = await checkSlotCapacity(sevaId as number, '2026-05-01', 'Morning');
    expect(capFull.bookedCount).toBe(2);
    expect(capFull.remainingCapacity).toBe(0);
    expect(capFull.isFull).toBe(true);

    // Third booking must throw error
    await expect(
      bookSevaAtomically({
        sevaId: sevaId as number,
        sevaName: 'Rudra Abhisheka',
        devoteeName: 'Devotee 3',
        sankalpa: 'Sankalpa 3',
        date: '2026-05-01',
        slot: 'Morning',
        amountPaise: 50000,
        payments: [{ id: 'p3', method: 'cash', amountPaise: 50000, date: '2026-05-01' }],
      })
    ).rejects.toThrow(/completely full/);
  });

  it('updates and reverses devotee total donations on booking and cancellation', async () => {
    const devoteeId = await db.devotees.add({
      name: 'Raghavendra Rao',
      phone: '9845099999',
      totalDonationsPaise: 0,
      createdAt: '2026-05-01T08:00:00.000Z',
      updatedAt: '2026-05-01T08:00:00.000Z',
    });

    const sevaId = await db.sevas.add({
      name: 'Navagraha Pooja',
      category: 'Pooja',
      pricePaise: 25000,
      scheduleType: 'daily',
      maxCapacityDaily: 10,
      isActive: true,
    });

    const booking = await bookSevaAtomically({
      sevaId: sevaId as number,
      sevaName: 'Navagraha Pooja',
      devoteeId: devoteeId as number,
      devoteeName: 'Raghavendra Rao',
      sankalpa: 'Arogya Siddhi',
      date: '2026-05-02',
      slot: 'Morning 09:00 AM',
      amountPaise: 25000,
      payments: [{ id: 'p1', method: 'cash', amountPaise: 25000, date: '2026-05-02' }],
    });

    const devoteeAfterBooking = await db.devotees.get(devoteeId as number);
    expect(devoteeAfterBooking?.totalDonationsPaise).toBe(25000);

    // Role check: cashier cannot cancel
    await expect(
      cancelSevaBookingAtomically(booking.id!, 'Devotee requested', 'cashier')
    ).rejects.toThrow(/permission/);

    // Manager can cancel
    await cancelSevaBookingAtomically(booking.id!, 'Devotee requested', 'manager');

    const devoteeAfterCancel = await db.devotees.get(devoteeId as number);
    expect(devoteeAfterCancel?.totalDonationsPaise).toBe(0);

    const cancelledBooking = await db.sevaBookings.get(booking.id!);
    expect(cancelledBooking?.status).toBe('cancelled');
    expect(cancelledBooking?.reason).toBe('Devotee requested');
  });

  it('reschedules a booking to a new date and links to original booking', async () => {
    const sevaId = await db.sevas.add({
      name: 'Satyanarayana Pooja',
      category: 'Special',
      pricePaise: 100000,
      scheduleType: 'daily',
      maxCapacityDaily: 5,
      isActive: true,
    });

    const original = await bookSevaAtomically({
      sevaId: sevaId as number,
      sevaName: 'Satyanarayana Pooja',
      devoteeName: 'Venkatesh Murthy',
      sankalpa: 'Karya Siddhi',
      date: '2026-05-10',
      slot: 'Morning 10:00 AM',
      amountPaise: 100000,
      payments: [{ id: 'p1', method: 'upi', amountPaise: 100000, date: '2026-05-10' }],
    });

    const { oldBooking, newBooking } = await rescheduleSevaBookingAtomically(
      original.id!,
      '2026-05-15',
      'Morning 11:00 AM',
      'Travel delay',
      'owner'
    );

    expect(oldBooking.status).toBe('rescheduled');
    expect(newBooking.status).toBe('booked');
    expect(newBooking.originalBookingId).toBe(original.id);
    expect(newBooking.date).toBe('2026-05-15');
    expect(newBooking.slot).toBe('Morning 11:00 AM');
    expect(newBooking.amountPaise).toBe(100000);
  });

  it('records ordinary donations without granting unverified 80G eligibility', async () => {
    const donation = await recordDonationAtomically({
      head: 'building_fund',
      devoteeName: 'Smt. Lakshmi Devi',
      panNumber: 'ABCDE1234F',
      amountPaise: 500000,
      paymentMethod: 'cheque',
      paymentReference: 'CHQ-889900',
      date: '2026-05-20',
      is80GEligible: true,
    });

    expect(donation.receiptNumber).toMatch(/^DON-\d{4}-\d{2}\/\d{4}$/);
    expect(donation.amountPaise).toBe(500000);
    expect(donation.is80GEligible).toBe(false);

    const saved = await db.donations.get(donation.id!);
    expect(saved?.panNumber).toBe('ABCDE1234F');
  });

  it('records hundi collections and reconciles counted vs declared', async () => {
    const hundi = await recordHundiCollectionAtomically({
      date: '2026-05-25',
      boxNumber: 'Main Sanctum 1',
      denominations: {
        n2000: 0,
        n500: 10, // 5000
        n200: 10, // 2000
        n100: 20, // 2000
        n50: 20,  // 1000
        n20: 50,  // 1000
        n10: 100, // 1000
        coins: 500, // 500
      },
      declaredAmountPaise: 1200000, // 12,000 Rs
      verifier1Name: 'Head Priest',
      verifier2Name: 'Trust Secretary',
    });

    // 5000 + 2000 + 2000 + 1000 + 1000 + 1000 + 500 = 12500 Rs = 1250000 paise
    expect(hundi.totalAmountPaise).toBe(1250000);
    expect(hundi.shortageOrSurplusPaise).toBe(50000); // +500 Rs surplus
  });

  it('preserves receipt immutability when seva master is later changed', async () => {
    const sevaId = await db.sevas.add({
      name: 'Kalyanotsava',
      category: 'Special',
      pricePaise: 150000,
      scheduleType: 'weekly',
      maxCapacityDaily: 1,
      isActive: true,
    });

    const booking = await bookSevaAtomically({
      sevaId: sevaId as number,
      sevaName: 'Kalyanotsava',
      devoteeName: 'Anil Kumar',
      sankalpa: 'Kalyana Siddhi',
      date: '2026-06-01',
      slot: 'Morning 10:30 AM',
      amountPaise: 150000,
      payments: [{ id: 'p1', method: 'cash', amountPaise: 150000, date: '2026-06-01' }],
    });

    // Later, the temple committee renames the seva and raises the price
    await db.sevas.update(sevaId as number, {
      name: 'Maha Kalyanotsava Grand',
      pricePaise: 250000,
    });

    // The past receipt must remain intact and unchanged
    const storedBooking = await db.sevaBookings.get(booking.id!);
    expect(storedBooking?.sevaName).toBe('Kalyanotsava');
    expect(storedBooking?.amountPaise).toBe(150000);
  });

  it('generates WhatsApp reminder URL with accurate booking details', () => {
    const booking = {
      tokenNo: 7,
      sevaName: 'Sahasranama Archana',
      date: '2026-06-15',
      slot: 'Morning 07:30 AM',
      amountPaise: 15000,
      receiptNo: 'SB-2026-27/0042',
    } as any;

    const res = generateDevoteeWhatsAppReminder('Ganesh Pai', '9845011223', booking, 'Sri Mahaganapathi Temple');
    expect(res.waUrl).toContain('wa.me/919845011223');
    expect(res.text).toContain('Ganesh Pai');
    expect(res.text).toContain('Sahasranama Archana');
    expect(res.text).toContain('Token No: #7');
  });

  it('produces amount in words in English, Hindi, and Kannada for temple receipts', () => {
    const wordsEn = paiseToWords(500100, 'en');
    expect(wordsEn).toContain('Five Thousand One Rupees');

    const wordsHi = paiseToWords(500100, 'hi');
    expect(wordsHi).toContain('पाँच हज़ार एक रुपये');

    const wordsKn = paiseToWords(500100, 'kn');
    expect(wordsKn).toContain('ಐದು ಸಾವಿರ ಒಂದು ರೂಪಾಯಿ');
  });
});
