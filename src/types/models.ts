export type TaxRate = 0 | 0.1 | 0.25 | 1 | 1.5 | 3 | 5 | 6 | 12 | 18 | 28 | number;

export type PricingType = 'exclusive' | 'inclusive';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit' | 'other';

export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid' | 'refunded' | 'partially_refunded';

export type InvoiceStatus = 'draft' | 'finalized' | 'cancelled';

export type UnitType = 'pcs' | 'kg' | 'gm' | 'ltr' | 'ml' | 'mtr' | 'box' | 'pkt' | 'hr' | string;

export interface Product {
  id?: number;
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  unit: UnitType;
  sellingPrice: number; // in Rupees
  costPrice?: number;   // in Rupees
  gstRate: TaxRate;
  pricingType: PricingType; // default pricing mode for product
  hsnSac?: string;
  stockQuantity: number;
  lowStockThreshold?: number;
  description?: string;
  isActive: boolean;
  isFavorite?: boolean;
  trackInventory: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id?: number;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  gstin?: string;
  notes?: string;
  totalPurchases?: number; // In Rupees
  outstandingBalance?: number; // In Rupees
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceItem {
  id: string; // unique row id
  productId?: number;
  name: string;
  sku?: string;
  hsnSac?: string;
  unit: UnitType;
  quantity: number;
  unitPrice: number; // In Rupees, user entered / product price
  pricingType: PricingType;
  discountType: 'percentage' | 'fixed';
  discountValue: number; // e.g. 10 for 10% or 50 for 50 rupees
  gstRate: TaxRate;
  description?: string;

  // Computed fields (immutable snapshot saved to DB)
  lineGrossPaise: number;
  lineDiscountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  lineTotalPaise: number;
}

export interface PaymentEntry {
  id: string;
  method: PaymentMethod;
  amountPaise: number;
  date: string;
  reference?: string;
  notes?: string;
}

export interface TaxGroupSummary {
  gstRate: TaxRate;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
}

export interface Invoice {
  id?: number;
  invoiceNumber: string;
  date: string; // ISO date string YYYY-MM-DD
  time: string; // HH:mm:ss
  createdAt: string;
  updatedAt: string;
  status: InvoiceStatus;

  // Customer snapshot
  customerId?: number;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  customerAddress?: string;
  placeOfSupply?: string; // state code or name

  orderRefNumber?: string;
  isInterState: boolean;

  items: InvoiceItem[];

  // Global bill-level adjustments
  billDiscountType: 'percentage' | 'fixed';
  billDiscountValue: number;
  deliveryChargePaise: number;
  packagingChargePaise: number;
  serviceChargePaise: number;
  autoRoundOff: boolean;

  // Computed snapshot
  subtotalGrossPaise: number;
  totalLineDiscountsPaise: number;
  billDiscountPaise: number;
  totalDiscountPaise: number;
  taxableTotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  taxTotalPaise: number;
  additionalChargesPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;

  taxSummary: TaxGroupSummary[];

  // Payments
  payments: PaymentEntry[];
  totalPaidPaise: number;
  balanceDuePaise: number;
  changeReturnedPaise: number;
  paymentStatus: PaymentStatus;

  notes?: string;
  internalNotes?: string;

  // Cancellation/refund tracking
  isCancelled?: boolean;
  cancelledAt?: string;
  cancelReason?: string;
  refundedPaise?: number;
}

export interface StockMovement {
  id?: number;
  productId: number;
  productName: string;
  change: number; // +ve for incoming/restoration, -ve for sales
  previousStock: number;
  newStock: number;
  type: 'sale' | 'purchase' | 'manual_adjustment' | 'cancellation_restored' | 'damage';
  referenceId?: string; // e.g. invoiceNumber
  notes?: string;
  date: string;
}

export interface BusinessProfile {
  name: string;
  tagline?: string;
  logo?: string; // base64 data url
  address: string;
  phone: string;
  email?: string;
  gstin?: string;
  state: string; // e.g. "Maharashtra"
  stateCode?: string; // e.g. "27"
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    ifsc: string;
    branch?: string;
    upiId?: string;
  };
  currencySymbol: string; // default "₹"
  financialYearStartMonth: number; // 4 for April (India)
}

export interface InvoiceSettings {
  prefix: string; // e.g. "PB-"
  nextNumber: number; // e.g. 1
  padLength: number; // e.g. 4 -> PB-0001
  invoiceFooterText: string;
  termsAndConditions: string;
  defaultNotes: string;
  receiptSize: 'a4' | '80mm' | '58mm';
  showHsn: boolean;
  showGstin: boolean;
  showBankDetails: boolean;
  showUpiQr: boolean;
}

export interface TaxSettings {
  gstEnabled: boolean;
  defaultPricingType: PricingType;
  sellerState: string;
  defaultGstRate: TaxRate;
  enableCompositionScheme: boolean;
}

export interface BillingPreferences {
  defaultPaymentMethod: PaymentMethod;
  defaultUnit: UnitType;
  trackInventory: boolean;
  allowNegativeStock: boolean;
  allowPriceEditing: boolean;
  quantityDecimals: number; // 0 for int only, 2 for weight/volume
  requireCustomer: boolean;
  autoPrintAfterFinalize: boolean;
  quickBillDefault: boolean;
}

export interface UiPreferences {
  theme: 'light' | 'dark' | 'system';
  compactMode: boolean;
  soundEffects: boolean;
  confirmDelete: boolean;
  confirmFinalize: boolean;
}

export interface AppSettings {
  id: string; // 'current'
  business: BusinessProfile;
  invoice: InvoiceSettings;
  tax: TaxSettings;
  billing: BillingPreferences;
  ui: UiPreferences;
}

