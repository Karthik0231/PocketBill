import { DomainPackConfig, DomainPackId, UserLayoutOverrides } from './domain-pack';

export type TaxRate = 0 | 0.1 | 0.25 | 1 | 1.5 | 3 | 5 | 6 | 12 | 18 | 28 | number;

export type PricingType = 'exclusive' | 'inclusive';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit' | 'other';

export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid' | 'refunded' | 'partially_refunded';

export type InvoiceStatus = 'draft' | 'finalized' | 'cancelled';

export type UnitType = 'pcs' | 'kg' | 'gm' | 'ltr' | 'ml' | 'mtr' | 'box' | 'pkt' | 'hr' | string;

export interface RecipeLine {
  productId: number;
  unit: UnitType;
  quantity: number;
}

export interface Product {
  recipe?: RecipeLine[];
  id?: number;
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  unit: UnitType;
  sellingPrice: number; // in Rupees
  sellingPricePaise?: number; // Integer paise
  costPrice?: number;   // in Rupees
  costPricePaise?: number; // Integer paise
  mrp?: number;         // Maximum Retail Price in Rupees
  mrpPaise?: number;    // Integer paise
  gstRate: TaxRate;
  pricingType: PricingType; // default pricing mode for product
  hsnSac?: string;
  stockQuantity: number;
  lowStockThreshold?: number;
  description?: string;
  isActive: boolean;
  isFavorite?: boolean;
  trackInventory: boolean;
  domainFields?: Record<string, string | number | boolean>;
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
  totalPurchasesPaise?: number; // In integer paise
  outstandingBalance?: number; // In Rupees
  outstandingBalancePaise?: number; // In integer paise
  creditLimitPaise?: number; // Optional max udhar cap in integer paise
  loyaltyPoints?: number; // Earned points (1 pt per ₹100 billed)
  domainFields?: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface BatchAllocation {
  batchId: number;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
}

export interface InvoiceItem {
  saleCostPaise?: number | null;
  allocations?: BatchAllocation[];
  stockQuantitySold?: number;
  isLooseUnit?: boolean;
  packSize?: number;
  recipeCostPaise?: number;
  id: string; // unique row id
  productId?: number;
  name: string;
  sku?: string;
  hsnSac?: string;
  unit: UnitType;
  quantity: number;
  unitPrice: number; // In Rupees, user entered / product price
  unitPricePaise?: number; // Integer paise
  mrp?: number; // In Rupees
  mrpPaise?: number; // Integer paise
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
  savingsPaise?: number; // calculated if MRP > sellingPrice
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

export type CheckoutSource =
  | { kind: 'table'; id: number; tableId: number; revision: string }
  | { kind: 'appointment'; id: number };

export interface Invoice {
  checkoutSource?: CheckoutSource;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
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
  totalSavingsPaise?: number; // Total customer savings relative to MRP
}

export interface HeldBill {
  id?: number;
  heldAt: string; // ISO timestamp
  note?: string;
  customerName?: string;
  customerPhone?: string;
  itemsCount: number;
  estimatedTotalPaise: number;
  cartData: any; // complete serialized bill state
}

export type KhataTransactionType = 'debit' | 'credit';

export interface KhataTransaction {
  allocations?: { invoiceId: number; amountPaise: number }[];
  id?: number;
  customerId: number;
  customerName: string;
  customerPhone?: string;
  type: KhataTransactionType; // debit = credit sale, credit = payment received
  amountPaise: number;
  balanceAfterPaise: number;
  invoiceId?: number;
  invoiceNumber?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO string
}

export interface CashDenomination {
  c500: number;
  c200: number;
  c100: number;
  c50: number;
  c20: number;
  c10: number;
  c5: number;
  c2: number;
  c1: number;
  coins: number;
}

export interface CashShift {
  id?: number;
  date: string; // YYYY-MM-DD
  openedAt: string;
  closedAt?: string;
  openingCashPaise: number;
  closingCashPaise?: number;
  expectedCashPaise?: number;
  differencePaise?: number; // closing - expected (positive = excess, negative = shortage)
  denominations?: CashDenomination;
  notes?: string;
  status: 'open' | 'closed';
}

export interface CashMovement {
  purpose?: 'refund' | 'supplier';
  id?: number;
  shiftId?: number;
  type: 'in' | 'out'; // in = cash added, out = petty cash expense
  amountPaise: number;
  reason: string;
  date: string;
  createdAt: string;
}

export type ExperienceMode = 'simple' | 'standard' | 'advanced';

export type IndustryType =
  | 'kirana'
  | 'supermarket'
  | 'sweet_shop'
  | 'garments'
  | 'electronics'
  | 'restaurant_cafe'
  | 'pharmacy'
  | 'hardware'
  | 'fruits_veg'
  | 'bakery'
  | 'salon'
  | 'general_retail';

export interface IndustryPreset {
  id: IndustryType;
  name: string;
  tagline: string;
  defaultUnit: UnitType;
  defaultPricingType: PricingType;
  defaultGstRate: TaxRate;
  quantityDecimals: number;
  experienceMode: ExperienceMode;
  sampleCategories: string[];
  suggestedUnits: UnitType[];
}

export interface StockMovement {
  lossCostPaise?: number;
  unit?: string;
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
  trustPan?: string;
  registration80G?: string;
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
  experienceMode?: ExperienceMode;
  industry?: IndustryType;
  voiceAnnounce?: boolean;
  voiceLanguage?: string;
  showSavingsOnReceipt?: boolean;
  showMrpOnReceipt?: boolean;
}

export interface UiPreferences {
  theme: 'light' | 'dark' | 'system';
  compactMode: boolean;
  soundEffects: boolean;
  confirmDelete: boolean;
  confirmFinalize: boolean;
  textSize?: 'normal' | 'large';
}

export type PrinterConnectionType = 'system' | 'bluetooth' | 'usb' | 'network';
export type PrinterPaperWidth = '58mm' | '80mm' | 'a4';
export type ReceiptLayout = 'standard' | 'compact' | 'detailed';

export interface PrinterSettings {
  printerName: string;
  connectionType: PrinterConnectionType;
  paperWidth: PrinterPaperWidth;
  layout: ReceiptLayout;
  showLogo: boolean;
  showBusinessName: boolean;
  showContactDetails: boolean;
  showGstin: boolean;
  showTaxBreakdown: boolean;
  showInvoiceNumber: boolean;
  showCustomerDetails: boolean;
  showQrCode: boolean;
  footerMessage: string;
  fontSize: 'small' | 'medium' | 'large';
  lineSpacing: 'compact' | 'normal' | 'relaxed';
  autoCut: boolean;
  autoPrintOnFinalize: boolean;
  cashDrawerKick?: boolean;
  savedDeviceId?: string;
  savedDeviceName?: string;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  printerName: 'System Default Printer',
  connectionType: 'system',
  paperWidth: '80mm',
  layout: 'standard',
  showLogo: true,
  showBusinessName: true,
  showContactDetails: true,
  showGstin: true,
  showTaxBreakdown: true,
  showInvoiceNumber: true,
  showCustomerDetails: true,
  showQrCode: true,
  footerMessage: 'Thank you for your business! Please visit again.',
  fontSize: 'medium',
  lineSpacing: 'normal',
  autoCut: true,
  autoPrintOnFinalize: false,
};

export interface AppSettings {
  id: string; // 'current'
  business: BusinessProfile;
  invoice: InvoiceSettings;
  tax: TaxSettings;
  billing: BillingPreferences;
  ui: UiPreferences;
  printer?: PrinterSettings;
  lastBackupAt?: string; // ISO timestamp of last successful backup
  lastBackupDate?: string;
  activeDomainPackId?: DomainPackId;
  customDomainPacks?: Record<string, DomainPackConfig>;
  domainOverrides?: Record<DomainPackId, Partial<UserLayoutOverrides>>;
  wizardDraft?: Record<string, any>;
  onboardingCompleted?: boolean;
}

// ----------------------------------------------------
// Pharmacy Domain Models
// ----------------------------------------------------
export interface MedicineBatch {
  id?: number;
  productId: number;
  productName?: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM
  purchaseDate?: string;
  mrpPaise: number;
  purchaseRatePaise?: number;
  costPricePaise?: number;
  stockQuantity?: number;
  qtyAvailable?: number;
  stripPackSize?: number;
  isScheduleH?: boolean;
  createdAt?: string;
}

export interface ScheduleHEntry {
  id?: number;
  date: string;
  patientName: string;
  patientPhone?: string;
  patientAddress?: string;
  doctorName: string;
  doctorRegNo?: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  unit: string;
  invoiceNumber?: string;
  createdAt?: string;
}

// ----------------------------------------------------
// Restaurant Domain Models
// ----------------------------------------------------
export type TableStatus = 'available' | 'occupied' | 'billed';

export interface DiningTable {
  id?: number;
  tableNumber: string; // e.g. "T1", "T2", "Parcel-01"
  capacity: number;
  status: TableStatus;
  activeOrderId?: number;
  openedAt?: string;
}

export interface RunningOrderItem {
  unit?: Product['unit'];
  gstRate?: Product['gstRate'];
  pricingType?: Product['pricingType'];
  priceRecordedInPaise?: boolean;
  id: string;
  productId: number;
  name: string;
  quantity: number;
  unitPricePaise: number;
  modifiers?: string[]; // e.g. ["Less spicy", "No onion"]
  kotPrinted?: boolean;
}

export interface RunningOrder {
  mergedIntoOrderId?: number;
  invoiceNumber?: string;
  id?: number;
  tableNumber: string;
  status: 'open' | 'billed' | 'settled';
  items: RunningOrderItem[];
  tokenNumber?: number;
  isParcel?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KotTicket {
  stage?: 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';
  stageChangedAt?: string;
  isCancellation?: boolean;
  id?: number;
  orderId: number;
  tableNumber: string;
  ticketNumber: number;
  itemsJson: string; // Array<{ name: string; quantity: number; modifiers?: string[] }>
  printedAt: string;
  isReprint: boolean;
}

// ----------------------------------------------------
// Temple & Trust Domain Models
// ----------------------------------------------------
export interface SevaItem {
  id?: number;
  name: string; // English name
  nameKn?: string; // Kannada name
  nameHi?: string; // Hindi name
  category: string; // e.g. "Daily Pooja", "Abhisheka & Homa", "Special Seva", "Anna Daana"
  pricePaise: number;
  isVariableAmount?: boolean;
  scheduleType: 'daily' | 'weekly' | 'festival' | 'specific_dates';
  scheduleDetails?: string;
  maxCapacityDaily: number;
  deityOrShrine?: string;
  isActive: boolean;
  description?: string;
}

export interface DevoteeFamilyMember {
  name: string;
  relationship: string;
  gothra?: string;
  nakshatra?: string;
  rashi?: string;
  birthday?: string;
  anniversary?: string;
}

export interface Devotee {
  id?: number;
  name: string;
  phone?: string;
  gothra?: string;
  nakshatra?: string;
  rashi?: string;
  address?: string;
  panNumber?: string;
  email?: string;
  birthday?: string;
  anniversary?: string;
  familyMembers?: DevoteeFamilyMember[];
  totalDonationsPaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface SevaBooking {
  id?: number;
  receiptNo: string; // e.g. "SB-2026-27/0001"
  tokenNo: number; // Sequential daily token number (1, 2, 3...)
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
  names?: string[]; // Family members included in sankalpa
  sankalpa: string;
  date: string; // YYYY-MM-DD
  slot: string; // e.g. "Morning 08:00 AM", "Pradosha", "Evening 06:30 PM"
  amountPaise: number;
  payments: PaymentEntry[];
  status: 'booked' | 'cancelled' | 'rescheduled';
  createdAt: string;
  cancelledAt?: string;
  rescheduledAt?: string;
  originalBookingId?: number;
  reason?: string;
}

export interface TempleDonation {
  id?: number;
  receiptNumber: string; // e.g. "DON-2026-27/0001"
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
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  date: string; // YYYY-MM-DD
  is80GEligible: boolean;
  notes?: string;
  createdAt: string;
}

export interface HundiCollection {
  id?: number;
  date: string;
  boxNumber: string;
  denominations: Record<string, number>;
  totalAmountPaise: number;
  declaredAmountPaise?: number;
  shortageOrSurplusPaise?: number;
  verifier1Name: string;
  verifier2Name: string;
  notes?: string;
  createdAt: string;
}

// ----------------------------------------------------
// Electronics Domain Models
// ----------------------------------------------------
export interface ElectronicJobCard {
  id?: number;
  jobNumber: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  imeiOrSerial: string;
  reportedIssue: string;
  status: 'received' | 'in-progress' | 'ready' | 'delivered';
  estimatedCostPaise: number;
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------
// Returns / Credit Notes, Suppliers & Purchase Ledger
// ----------------------------------------------------
export interface CreditNoteItem {
  invoiceItemId?: string;
  batchId?: number;
  stockQuantityReturned?: number;
  productId?: number;
  name: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  gstRate: TaxRate;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  lineTotalPaise: number;
}

export interface CreditNote {
  roundingPaise?: number;
  disposition?: 'restock' | 'damaged' | 'quarantine';
  id?: number;
  creditNoteNumber: string;
  originalInvoiceId: number;
  originalInvoiceNumber: string;
  date: string;
  customerId?: number;
  customerName?: string;
  items: CreditNoteItem[];
  taxableTotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  taxTotalPaise: number;
  totalRefundPaise: number;
  refundMethod: 'cash' | 'upi' | 'khata_credit' | 'other';
  reason: string;
  createdAt: string;
}

export interface Supplier {
  id?: number;
  name: string;
  phone?: string;
  gstin?: string;
  address?: string;
  state?: string;
  outstandingPayablePaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItem {
  productId?: number;
  name: string;
  hsnSac?: string;
  quantity: number;
  unit: string;
  purchaseRatePaise: number;
  gstRate: TaxRate;
  taxablePaise: number;
  taxTotalPaise: number;
  lineTotalPaise: number;
}

export interface PurchaseEntry {
  id?: number;
  billNumber: string;
  supplierId?: number;
  supplierName: string;
  supplierGstin?: string;
  date: string;
  items: PurchaseItem[];
  taxableTotalPaise: number;
  taxTotalPaise: number;
  grandTotalPaise: number;
  paidPaise: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  createdAt: string;
}

export interface PrintQueueJob {
  id?: number;
  invoiceId?: number;
  invoiceNumber: string;
  format: '58mm' | '80mm' | 'a4';
  status: 'pending' | 'failed' | 'completed';
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Quotation {
  adjustments?: {
    billDiscountType: 'fixed' | 'percentage';
    billDiscountValue: number;
    deliveryCharge: number;
    packagingCharge: number;
    serviceCharge: number;
    autoRoundOff: boolean;
  };
  id?: number;
  quoteNumber: string;
  date: string;
  validUntil?: string;
  customerId?: number;
  customerName?: string;
  customerPhone?: string;
  items: InvoiceItem[];
  grandTotalPaise: number;
  notes?: string;
  status: 'open' | 'converted' | 'expired';
  createdAt: string;
  updatedAt: string;
}

export interface SalonStylist {
  id?: number;
  name: string;
  commissionPercent: number;
  isActive: boolean;
  createdAt: string;
}

export interface SalonAppointment {
  priceRecordedInPaise?: boolean;
  invoiceNumber?: string;
  id?: number;
  date: string; // YYYY-MM-DD
  slotTime: string; // e.g. "10:00 AM"
  stylistName: string;
  clientName: string;
  clientPhone?: string;
  serviceId?: number;
  serviceName: string;
  servicePricePaise: number;
  status: 'booked' | 'in-service' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}




