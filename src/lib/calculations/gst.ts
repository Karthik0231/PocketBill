import { PricingType, TaxRate } from '@/types/models';

export interface GstInput {
  netAmountPaise: number; // Gross paise minus applicable discounts
  gstRate: TaxRate;
  pricingType: PricingType;
  isInterState: boolean;
  gstEnabled?: boolean;
}

export interface GstResult {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  finalLineTotalPaise: number;
}

export const INDIAN_STATES: { code: string; name: string }[] = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh (New)' },
  { code: '38', name: 'Ladakh' },
];

export const STANDARD_GST_RATES: TaxRate[] = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 12, 18, 28];

/**
 * Calculates GST with integer paise precision and accurate intra/inter-state split.
 */
export function calculateGst(input: GstInput): GstResult {
  const { netAmountPaise, gstRate, pricingType, isInterState, gstEnabled = true } = input;

  if (!gstEnabled || gstRate <= 0 || netAmountPaise <= 0) {
    return {
      taxablePaise: netAmountPaise,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
      finalLineTotalPaise: netAmountPaise,
    };
  }

  let taxablePaise: number;
  let totalTaxPaise: number;
  let finalLineTotalPaise: number;

  if (pricingType === 'inclusive') {
    // Net amount already includes tax
    // Taxable = Net / (1 + Rate / 100)
    taxablePaise = Math.round(netAmountPaise / (1 + gstRate / 100));
    totalTaxPaise = netAmountPaise - taxablePaise;
    finalLineTotalPaise = netAmountPaise;
  } else {
    // Net amount is exclusive of tax
    // Tax = Taxable * Rate / 100
    taxablePaise = netAmountPaise;
    totalTaxPaise = Math.round((taxablePaise * gstRate) / 100);
    finalLineTotalPaise = taxablePaise + totalTaxPaise;
  }

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (isInterState) {
    igstPaise = totalTaxPaise;
  } else {
    // Intra-state: split into equal halves. If odd, ensure exact sum.
    cgstPaise = Math.floor(totalTaxPaise / 2);
    sgstPaise = totalTaxPaise - cgstPaise;
  }

  return {
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    finalLineTotalPaise,
  };
}

/**
 * Check whether a transaction is interstate based on seller state and customer place of supply
 */
export function determineIsInterState(sellerState?: string, placeOfSupply?: string): boolean {
  if (!sellerState || !placeOfSupply) return false;
  const cleanSeller = sellerState.trim().toLowerCase();
  const cleanSupply = placeOfSupply.trim().toLowerCase();
  return cleanSeller !== cleanSupply;
}


export function validSeller(state: string | undefined, gstin: string | undefined) {
  const code = INDIAN_STATES.find(entry => entry.name === state)?.code;
  return !!code && gstin?.slice(0, 2) === code && /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(gstin);
}
