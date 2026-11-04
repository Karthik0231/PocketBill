import { InvoiceItem, TaxGroupSummary, TaxRate } from '@/types/models';
import { calculateRoundOff, toPaise, toRupees } from './money';
import { calculateDiscountPaise } from './discounts';
import { calculateGst } from './gst';

export interface InvoiceCalculationInput {
  items: Array<{
    id: string;
    productId?: number;
    name: string;
    sku?: string;
    hsnSac?: string;
    unit: string;
    quantity: number;
    unitPrice: number; // in Rupees
    unitPricePaise?: number; // in integer paise
    mrp?: number;
    mrpPaise?: number;
    pricingType: 'exclusive' | 'inclusive';
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    gstRate: TaxRate;
    description?: string;
  }>;
  isInterState: boolean;
  gstEnabled: boolean;
  billDiscountType: 'percentage' | 'fixed';
  billDiscountValue: number;
  deliveryChargeRupees: number;
  packagingChargeRupees: number;
  serviceChargeRupees: number;
  autoRoundOff: boolean;
}

export interface InvoiceCalculationResult {
  items: InvoiceItem[];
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
}

export function calculateInvoice(input: InvoiceCalculationInput): InvoiceCalculationResult {
  const {
    items: rawItems,
    isInterState,
    gstEnabled,
    billDiscountType,
    billDiscountValue,
    deliveryChargeRupees,
    packagingChargeRupees,
    serviceChargeRupees,
    autoRoundOff,
  } = input;

  let subtotalGrossPaise = 0;
  let totalLineDiscountsPaise = 0;
  let taxableTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;
  let taxTotalPaise = 0;
  let linesSumPaise = 0;

  const taxSummaryMap = new Map<number, TaxGroupSummary>();

  const processedItems: InvoiceItem[] = rawItems.map((raw) => {
    const qty = Math.max(0, raw.quantity || 0);
    const unitPricePaise = raw.unitPricePaise !== undefined
      ? raw.unitPricePaise
      : toPaise(raw.unitPrice || 0);
    const unitPrice = toRupees(unitPricePaise);
    // Line gross paise = round(qty * unitPricePaise)
    const lineGrossPaise = Math.round(qty * unitPricePaise);

    const lineDiscountPaise = calculateDiscountPaise({
      type: raw.discountType,
      value: raw.discountValue,
      grossPaise: lineGrossPaise,
    });

    const netAmountPaise = Math.max(0, lineGrossPaise - lineDiscountPaise);

    const gstResult = calculateGst({
      netAmountPaise,
      gstRate: raw.gstRate,
      pricingType: raw.pricingType,
      isInterState,
      gstEnabled,
    });

    subtotalGrossPaise += lineGrossPaise;
    totalLineDiscountsPaise += lineDiscountPaise;
    taxableTotalPaise += gstResult.taxablePaise;
    cgstTotalPaise += gstResult.cgstPaise;
    sgstTotalPaise += gstResult.sgstPaise;
    igstTotalPaise += gstResult.igstPaise;
    taxTotalPaise += gstResult.totalTaxPaise;
    linesSumPaise += gstResult.finalLineTotalPaise;

    // Group tax summary by gst rate
    const currentRate = raw.gstRate;
    const existing = taxSummaryMap.get(currentRate) || {
      gstRate: currentRate,
      taxablePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
    };
    existing.taxablePaise += gstResult.taxablePaise;
    existing.cgstPaise += gstResult.cgstPaise;
    existing.sgstPaise += gstResult.sgstPaise;
    existing.igstPaise += gstResult.igstPaise;
    existing.totalTaxPaise += gstResult.totalTaxPaise;
    taxSummaryMap.set(currentRate, existing);

    return {
      id: raw.id,
      productId: raw.productId,
      name: raw.name,
      sku: raw.sku,
      hsnSac: raw.hsnSac,
      unit: raw.unit,
      quantity: qty,
      unitPrice,
      unitPricePaise,
      pricingType: raw.pricingType,
      discountType: raw.discountType,
      discountValue: raw.discountValue,
      gstRate: raw.gstRate,
      description: raw.description,
      lineGrossPaise,
      lineDiscountPaise,
      taxablePaise: gstResult.taxablePaise,
      cgstPaise: gstResult.cgstPaise,
      sgstPaise: gstResult.sgstPaise,
      igstPaise: gstResult.igstPaise,
      totalTaxPaise: gstResult.totalTaxPaise,
      lineTotalPaise: gstResult.finalLineTotalPaise,
    };
  });

  // Calculate bill discount
  const billDiscountPaise = calculateDiscountPaise({
    type: billDiscountType,
    value: billDiscountValue,
    grossPaise: linesSumPaise,
  });

  const totalDiscountPaise = totalLineDiscountsPaise + billDiscountPaise;

  // Additional charges
  const deliveryPaise = Math.max(0, toPaise(deliveryChargeRupees || 0));
  const packagingPaise = Math.max(0, toPaise(packagingChargeRupees || 0));
  const servicePaise = Math.max(0, toPaise(serviceChargeRupees || 0));
  const additionalChargesPaise = deliveryPaise + packagingPaise + servicePaise;

  const rawPayablePaise = Math.max(0, linesSumPaise - billDiscountPaise + additionalChargesPaise);

  let roundOffPaise = 0;
  let grandTotalPaise = rawPayablePaise;

  if (autoRoundOff && rawPayablePaise > 0) {
    const roundResult = calculateRoundOff(rawPayablePaise);
    roundOffPaise = roundResult.roundOffPaise;
    grandTotalPaise = roundResult.roundedTotalPaise;
  }

  const taxSummary = Array.from(taxSummaryMap.values()).sort((a, b) => a.gstRate - b.gstRate);

  return {
    items: processedItems,
    subtotalGrossPaise,
    totalLineDiscountsPaise,
    billDiscountPaise,
    totalDiscountPaise,
    taxableTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    taxTotalPaise,
    additionalChargesPaise,
    roundOffPaise,
    grandTotalPaise,
    taxSummary,
  };
}

