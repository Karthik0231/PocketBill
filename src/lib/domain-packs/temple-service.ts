import { db } from '@/lib/database/db';
import {
  Devotee,
  HundiCollection,
  PaymentEntry,
  SevaBooking,
  SevaItem,
  TempleDonation,
} from '@/types/models';
import { UserRole } from '@/types/auth';
import { calculateHundiTotalPaise } from './temple-pack';
import { formatCurrency, formatPaiseToRupeeString } from '@/lib/calculations/money';
import { paiseToWords } from '@/lib/utils/number-to-words';

/**
 * Calculates financial year string for sequential receipt numbering.
 * Indian Financial Year: April 1 to March 31.
 * e.g., 2026-04-01 to 2027-03-31 -> "2026-27"
 */
export function getFinancialYearString(date: Date = new Date(), startMonth = 4): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // 1-12
  if (month >= startMonth) {
    const nextYearShort = (year + 1).toString().slice(-2);
    return `${year}-${nextYearShort}`;
  } else {
    const curYearShort = year.toString().slice(-2);
    return `${year - 1}-${curYearShort}`;
  }
}

/**
 * Generates next sequential seva booking receipt number inside a Dexie transaction.
 */
export async function getNextSevaReceiptNumber(date: Date = new Date()): Promise<string> {
  const fy = getFinancialYearString(date);
  const prefix = `SB-${fy}/`;

  const existing = await db.sevaBookings
    .where('receiptNo')
    .startsWith(prefix)
    .toArray();

  let maxSeq = 0;
  for (const b of existing) {
    const parts = b.receiptNo.split('/');
    if (parts.length === 2) {
      const num = parseInt(parts[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  const nextSeq = maxSeq + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Generates next sequential donation receipt number inside a Dexie transaction.
 */
export async function getNextDonationReceiptNumber(date: Date = new Date()): Promise<string> {
  const fy = getFinancialYearString(date);
  const prefix = `DON-${fy}/`;

  const existing = await db.donations
    .where('receiptNumber')
    .startsWith(prefix)
    .toArray();

  let maxSeq = 0;
  for (const d of existing) {
    const parts = d.receiptNumber.split('/');
    if (parts.length === 2) {
      const num = parseInt(parts[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  const nextSeq = maxSeq + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Generates next daily token number for a given seva on a given date.
 */
export async function getNextDailyTokenNumber(date: string, sevaId: number): Promise<number> {
  const existingCount = await db.sevaBookings
    .where('[sevaId+date]')
    .equals([sevaId, date])
    .filter((b) => b.status === 'booked')
    .count();

  return existingCount + 1;
}

export interface SlotCapacityResult {
  maxCapacity: number;
  bookedCount: number;
  remainingCapacity: number;
  isFull: boolean;
  isNearFull: boolean;
}

/**
 * Checks remaining capacity for a seva on a specific date.
 */
export async function checkSlotCapacity(
  sevaId: number,
  date: string,
  _slot?: string
): Promise<SlotCapacityResult> {
  const seva = await db.sevas.get(sevaId);
  const maxCapacity = seva?.maxCapacityDaily || 50;

  const bookedCount = await db.sevaBookings
    .where('[sevaId+date]')
    .equals([sevaId, date])
    .filter((b) => b.status === 'booked')
    .count();

  const remaining = Math.max(0, maxCapacity - bookedCount);
  return {
    maxCapacity,
    bookedCount,
    remainingCapacity: remaining,
    isFull: bookedCount >= maxCapacity,
    isNearFull: bookedCount >= maxCapacity * 0.8 && bookedCount < maxCapacity,
  };
}

export interface CreateBookingParams {
  sevaId: number;
  sevaName: string;
  sevaNameKn?: string;
  sevaNameHi?: string;
  devoteeId?: number;
  devoteeName: string;
  devoteePhone?: string;
  gothra?: string;
  nakshatra?: string;
  rashi?: string;
  names?: string[];
  sankalpa: string;
  date: string; // YYYY-MM-DD
  slot: string;
  amountPaise: number;
  payments: PaymentEntry[];
  allowOverbook?: boolean;
  actorRole?: UserRole;
  actorName?: string;
}

/**
 * Atomically books a Seva inside a Dexie transaction.
 * Creates immutable receipt snapshot and daily token.
 */
export async function bookSevaAtomically(params: CreateBookingParams): Promise<SevaBooking> {
  return await db.transaction('rw', [db.sevaBookings, db.sevas, db.devotees, db.auditLogs], async () => {
    // 1. Check capacity
    const capacity = await checkSlotCapacity(params.sevaId, params.date, params.slot);
    if (capacity.isFull && !params.allowOverbook) {
      throw new Error(`Seva capacity for ${params.date} (${params.slot}) is completely full (${capacity.bookedCount}/${capacity.maxCapacity})`);
    }

    // 2. Generate sequential FY receipt number & token number
    const bookingDate = new Date();
    const receiptNo = await getNextSevaReceiptNumber(bookingDate);
    const tokenNo = await getNextDailyTokenNumber(params.date, params.sevaId);

    // 3. Prepare immutable booking snapshot
    const booking: SevaBooking = {
      receiptNo,
      tokenNo,
      sevaId: params.sevaId,
      sevaName: params.sevaName,
      sevaNameKn: params.sevaNameKn,
      sevaNameHi: params.sevaNameHi,
      devoteeId: params.devoteeId,
      devoteeName: params.devoteeName,
      devoteePhone: params.devoteePhone,
      gothra: params.gothra,
      nakshatra: params.nakshatra,
      rashi: params.rashi,
      names: params.names || [params.devoteeName],
      sankalpa: params.sankalpa,
      date: params.date,
      slot: params.slot,
      amountPaise: params.amountPaise,
      payments: params.payments,
      status: 'booked',
      createdAt: bookingDate.toISOString(),
    };

    const id = await db.sevaBookings.add(booking);
    booking.id = id;

    // 4. Update devotee total donations if existing devotee record
    if (params.devoteeId) {
      const dev = await db.devotees.get(params.devoteeId);
      if (dev) {
        await db.devotees.update(params.devoteeId, {
          totalDonationsPaise: (dev.totalDonationsPaise || 0) + params.amountPaise,
          updatedAt: bookingDate.toISOString(),
        });
      }
    }

    // 5. Audit log entry
    await db.auditLogs.add({
      timestamp: bookingDate.toISOString(),
      actorName: params.actorName || 'Cashier',
      actorRole: params.actorRole || 'cashier',
      action: 'book_seva',
      details: `Booked ${params.sevaName} for ${params.devoteeName}. Receipt: ${receiptNo}, Amount: ${formatCurrency(params.amountPaise)}`,
      severity: 'info',
    });

    return booking;
  });
}

/**
 * Atomically cancels a Seva Booking, writing audit log and updating balances.
 */
export async function cancelSevaBookingAtomically(
  bookingId: number,
  reason: string,
  actorRole: UserRole = 'manager',
  actorName = 'Manager'
): Promise<SevaBooking> {
  if (actorRole === 'cashier') {
    throw new Error('Only an owner or manager has permission to cancel seva bookings');
  }

  return await db.transaction('rw', [db.sevaBookings, db.devotees, db.auditLogs], async () => {
    const booking = await db.sevaBookings.get(bookingId);
    if (!booking) {
      throw new Error(`Seva booking with ID ${bookingId} not found`);
    }
    if (booking.status === 'cancelled') {
      throw new Error(`Booking ${booking.receiptNo} is already cancelled`);
    }

    const cancelledAt = new Date().toISOString();
    booking.status = 'cancelled';
    booking.cancelledAt = cancelledAt;
    booking.reason = reason;

    await db.sevaBookings.update(bookingId, {
      status: 'cancelled',
      cancelledAt,
      reason,
    });

    // Reverse devotee total if linked
    if (booking.devoteeId) {
      const dev = await db.devotees.get(booking.devoteeId);
      if (dev) {
        await db.devotees.update(booking.devoteeId, {
          totalDonationsPaise: Math.max(0, (dev.totalDonationsPaise || 0) - booking.amountPaise),
          updatedAt: cancelledAt,
        });
      }
    }

    await db.auditLogs.add({
      timestamp: cancelledAt,
      actorName,
      actorRole,
      action: 'cancel_seva_booking',
      details: `Cancelled booking ${booking.receiptNo} (${booking.sevaName} for ${booking.devoteeName}). Reason: ${reason}. Amount reversed: ${formatCurrency(booking.amountPaise)}`,
      severity: 'warning',
    });

    return booking;
  });
}

/**
 * Reschedules a Seva booking to a new date and slot.
 */
export async function rescheduleSevaBookingAtomically(
  bookingId: number,
  newDate: string,
  newSlot: string,
  reason: string,
  actorRole: UserRole = 'manager',
  actorName = 'Manager'
): Promise<{ oldBooking: SevaBooking; newBooking: SevaBooking }> {
  if (actorRole === 'cashier') {
    throw new Error('Only an owner or manager has permission to reschedule seva bookings');
  }

  return await db.transaction('rw', [db.sevaBookings, db.sevas, db.devotees, db.auditLogs], async () => {
    const old = await db.sevaBookings.get(bookingId);
    if (!old) {
      throw new Error(`Seva booking ${bookingId} not found`);
    }
    if (old.status !== 'booked') {
      throw new Error(`Cannot reschedule booking in status: ${old.status}`);
    }

    // Check capacity on new date
    const capacity = await checkSlotCapacity(old.sevaId, newDate, newSlot);
    if (capacity.isFull) {
      throw new Error(`Cannot reschedule: Slot is full on ${newDate} (${newSlot})`);
    }

    const rescheduledAt = new Date().toISOString();
    await db.sevaBookings.update(bookingId, {
      status: 'rescheduled',
      rescheduledAt,
      reason,
    });
    old.status = 'rescheduled';
    old.rescheduledAt = rescheduledAt;
    old.reason = reason;

    // Create new booking linked to old
    const newTokenNo = await getNextDailyTokenNumber(newDate, old.sevaId);
    const newReceiptNo = await getNextSevaReceiptNumber(new Date());

    const newBooking: SevaBooking = {
      receiptNo: newReceiptNo,
      tokenNo: newTokenNo,
      sevaId: old.sevaId,
      sevaName: old.sevaName,
      sevaNameKn: old.sevaNameKn,
      sevaNameHi: old.sevaNameHi,
      devoteeId: old.devoteeId,
      devoteeName: old.devoteeName,
      devoteePhone: old.devoteePhone,
      gothra: old.gothra,
      nakshatra: old.nakshatra,
      rashi: old.rashi,
      names: old.names,
      sankalpa: old.sankalpa,
      date: newDate,
      slot: newSlot,
      amountPaise: old.amountPaise,
      payments: old.payments,
      status: 'booked',
      originalBookingId: old.id,
      createdAt: rescheduledAt,
    };

    const newId = await db.sevaBookings.add(newBooking);
    newBooking.id = newId;

    await db.auditLogs.add({
      timestamp: rescheduledAt,
      actorName,
      actorRole,
      action: 'reschedule_seva_booking',
      details: `Rescheduled ${old.receiptNo} from ${old.date} (${old.slot}) to ${newDate} (${newSlot}). New receipt: ${newReceiptNo}. Reason: ${reason}`,
      severity: 'info',
    });

    return { oldBooking: old, newBooking };
  });
}

/**
 * Atomically records a temple donation.
 */
export async function recordDonationAtomically(params: {
  head: 'general' | 'annadanam' | 'building_fund' | 'in_kind' | 'custom';
  headCustomName?: string;
  isAnonymous?: boolean;
  devoteeId?: number;
  devoteeName: string;
  devoteePhone?: string;
  devoteeAddress?: string;
  panNumber?: string;
  amountPaise: number;
  inKindDetails?: string;
  paymentMethod: any;
  paymentReference?: string;
  date: string;
  is80GEligible: boolean;
  notes?: string;
  actorRole?: UserRole;
  actorName?: string;
}): Promise<TempleDonation> {
  return await db.transaction('rw', [db.donations, db.devotees, db.auditLogs], async () => {
    const now = new Date();
    const receiptNumber = await getNextDonationReceiptNumber(now);

    const donation: TempleDonation = {
      receiptNumber,
      head: params.head,
      headCustomName: params.headCustomName,
      isAnonymous: params.isAnonymous,
      devoteeId: params.isAnonymous ? undefined : params.devoteeId,
      devoteeName: params.isAnonymous ? 'Anonymous Donor' : params.devoteeName,
      devoteePhone: params.isAnonymous ? undefined : params.devoteePhone,
      devoteeAddress: params.isAnonymous ? undefined : params.devoteeAddress,
      panNumber: params.panNumber,
      amountPaise: params.amountPaise,
      inKindDetails: params.inKindDetails,
      paymentMethod: params.paymentMethod,
      paymentReference: params.paymentReference,
      date: params.date,
      // Statutory certification requires a separately verified workflow.
      is80GEligible: false,
      notes: params.notes,
      createdAt: now.toISOString(),
    };

    const id = await db.donations.add(donation);
    donation.id = id;

    // Update devotee record if provided
    if (!params.isAnonymous && params.devoteeId) {
      const dev = await db.devotees.get(params.devoteeId);
      if (dev) {
        await db.devotees.update(params.devoteeId, {
          totalDonationsPaise: (dev.totalDonationsPaise || 0) + params.amountPaise,
          updatedAt: now.toISOString(),
        });
      }
    }

    await db.auditLogs.add({
      timestamp: now.toISOString(),
      actorName: params.actorName || 'Cashier',
      actorRole: params.actorRole || 'cashier',
      action: 'record_donation',
      details: `Recorded donation ${receiptNumber} (${params.head}) of ${formatCurrency(params.amountPaise)} from ${donation.devoteeName}`,
      severity: 'info',
    });

    return donation;
  });
}

/**
 * Atomically saves a Hundi cash counting reconciliation record.
 */
export async function recordHundiCollectionAtomically(params: {
  date: string;
  boxNumber: string;
  denominations: Record<string, number>;
  declaredAmountPaise?: number;
  verifier1Name: string;
  verifier2Name: string;
  notes?: string;
  actorRole?: UserRole;
  actorName?: string;
}): Promise<HundiCollection> {
  const totalAmountPaise = calculateHundiTotalPaise(params.denominations as any);
  const declared = params.declaredAmountPaise || 0;
  const shortageOrSurplusPaise = totalAmountPaise - declared;

  return await db.transaction('rw', [db.hundiCollections, db.auditLogs], async () => {
    const now = new Date().toISOString();
    const item: HundiCollection = {
      date: params.date,
      boxNumber: params.boxNumber,
      denominations: params.denominations,
      totalAmountPaise,
      declaredAmountPaise: params.declaredAmountPaise,
      shortageOrSurplusPaise,
      verifier1Name: params.verifier1Name,
      verifier2Name: params.verifier2Name,
      notes: params.notes,
      createdAt: now,
    };

    const id = await db.hundiCollections.add(item);
    item.id = id;

    await db.auditLogs.add({
      timestamp: now,
      actorName: params.actorName || params.verifier1Name,
      actorRole: params.actorRole || 'manager',
      action: 'record_hundi_collection',
      details: `Hundi count for box ${params.boxNumber} on ${params.date}: ${formatCurrency(totalAmountPaise)} counted by ${params.verifier1Name} & ${params.verifier2Name}`,
      severity: 'info',
    });

    return item;
  });
}

/**
 * Formats a plain-text WhatsApp reminder for an upcoming Seva booking.
 */
export function generateDevoteeWhatsAppReminder(
  devoteeName: string,
  phone: string,
  booking: SevaBooking,
  templeName: string
): { text: string; waUrl: string } {
  const amountStr = formatPaiseToRupeeString(booking.amountPaise);
  const words = paiseToWords(booking.amountPaise, 'en');

  const namesList = booking.names && booking.names.length > 0 ? booking.names.join(', ') : devoteeName;

  const text = `Namaskara ${devoteeName},

Greetings from ${templeName}.

This is a gentle reminder for your upcoming Seva booking:
Receipt No: ${booking.receiptNo}
Token No: #${booking.tokenNo}
Seva: ${booking.sevaName}
Date: ${booking.date}
Slot: ${booking.slot}
Devotee Names: ${namesList}
Gothra: ${booking.gothra || 'N/A'} | Nakshatra: ${booking.nakshatra || 'N/A'}
Total Kanike: Rs. ${amountStr} (${words})

Please arrive at the temple 15 minutes before the scheduled seva time for Sankalpa.
Carry this message or your receipt slip.

May the divine blessings be with you and your family!
${templeName}`;

  const rawDigits = phone.replace(/[^0-9]/g, '');
  const cleanPhone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;

  return { text, waUrl };
}

