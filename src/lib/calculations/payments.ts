import { PaymentEntry, PaymentStatus } from '@/types/models';

export interface PaymentCalculationInput {
  grandTotalPaise: number;
  payments: PaymentEntry[];
  cashTenderedPaise?: number; // When user hands e.g. ₹2000 note for a ₹1850 cash bill
  refundedPaise?: number;
}

export interface PaymentCalculationResult {
  totalPaidPaise: number;
  balanceDuePaise: number;
  changeReturnedPaise: number;
  paymentStatus: PaymentStatus;
}

export function calculatePayments(input: PaymentCalculationInput): PaymentCalculationResult {
  const { grandTotalPaise, payments, cashTenderedPaise = 0, refundedPaise = 0 } = input;

  // Sum actual recorded payment amounts
  const totalPaidPaise = payments.reduce((acc, p) => acc + (p.amountPaise || 0), 0);

  // Cash change calculation:
  // If cash tendered is recorded and greater than cash portion in bill
  let changeReturnedPaise = 0;
  if (cashTenderedPaise > 0) {
    const cashEntry = payments.find((p) => p.method === 'cash');
    const cashRecorded = cashEntry ? cashEntry.amountPaise : 0;
    if (cashTenderedPaise > cashRecorded) {
      changeReturnedPaise = cashTenderedPaise - cashRecorded;
    }
  }

  // Balance due
  const balanceDuePaise = Math.max(0, grandTotalPaise - totalPaidPaise);

  // Determine status
  let paymentStatus: PaymentStatus = 'unpaid';

  if (refundedPaise > 0) {
    if (refundedPaise >= totalPaidPaise && totalPaidPaise > 0) {
      paymentStatus = 'refunded';
    } else {
      paymentStatus = 'partially_refunded';
    }
  } else if (totalPaidPaise >= grandTotalPaise && grandTotalPaise > 0) {
    paymentStatus = 'paid';
  } else if (totalPaidPaise > 0) {
    paymentStatus = 'partially_paid';
  } else if (grandTotalPaise === 0) {
    paymentStatus = 'paid';
  }

  return {
    totalPaidPaise,
    balanceDuePaise,
    changeReturnedPaise,
    paymentStatus,
  };
}

