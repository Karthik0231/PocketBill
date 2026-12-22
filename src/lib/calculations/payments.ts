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

  const cashRecorded = payments.reduce(
    (sum, payment) => payment.method === 'cash' ? sum + payment.amountPaise : sum, 0
  );
  const changeReturnedPaise = cashRecorded > 0 ? Math.max(0, cashTenderedPaise - cashRecorded) : 0;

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

