import { DomainPackConfig } from '@/types/domain-pack';
import { paiseToWords } from '@/lib/utils/number-to-words';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';

export const GOTHRA_LIST = [
  'Kashyapa',
  'Bharadwaja',
  'Vashishta',
  'Vishwamitra',
  'Gautama',
  'Jamadagni',
  'Atri',
  'Agastya',
  'Harita',
  'Kaundinya',
  'Srivatsa',
  'Shandilya',
  'Gargya',
  'Moudgalya',
  'Parashara',
  'Other / Unknown',
];

export const NAKSHATRA_LIST = [
  'Ashwini',
  'Bharani',
  'Krittika',
  'Rohini',
  'Mrigashira',
  'Arudra',
  'Punarvasu',
  'Pushya',
  'Ashlesha',
  'Magha',
  'Purva Phalguni',
  'Uttara Phalguni',
  'Hasta',
  'Chitra',
  'Swati',
  'Vishakha',
  'Anuradha',
  'Jyeshtha',
  'Moola',
  'Purva Ashadha',
  'Uttara Ashadha',
  'Shravana',
  'Dhanishta',
  'Shatabhisha',
  'Purva Bhadrapada',
  'Uttara Bhadrapada',
  'Revati',
];

export const RASHI_LIST = [
  'Mesha (Aries)',
  'Vrishabha (Taurus)',
  'Mithuna (Gemini)',
  'Karka (Cancer)',
  'Simha (Leo)',
  'Kanya (Virgo)',
  'Tula (Libra)',
  'Vrischika (Scorpio)',
  'Dhanu (Sagittarius)',
  'Makara (Capricorn)',
  'Kumbha (Aquarius)',
  'Meena (Pisces)',
];

export interface SankalpaDetails {
  devoteeName: string;
  gothra?: string;
  nakshatra?: string;
  rashi?: string;
  sevaName: string;
  date: string;
}

export function generateSankalpaText(s: SankalpaDetails): string {
  const parts: string[] = [];
  if (s.gothra && s.gothra !== 'Other / Unknown') {
    parts.push(`Gothra: ${s.gothra}`);
  }
  if (s.rashi) {
    parts.push(`Rashi: ${s.rashi}`);
  }
  if (s.nakshatra) {
    parts.push(`Nakshatra: ${s.nakshatra}`);
  }
  const prefix = parts.length > 0 ? `(${parts.join(', ')})` : '';
  return `Sankalpa: ${s.devoteeName} ${prefix} for ${s.sevaName} on ${s.date}`;
}

export interface HundiDenominations {
  n2000?: number;
  n500?: number;
  n200?: number;
  n100?: number;
  n50?: number;
  n20?: number;
  n10?: number;
  coins?: number; // in whole Rupees
}

/**
 * Calculates total Hundi cash collection in integer paise.
 */
export function calculateHundiTotalPaise(d: HundiDenominations): number {
  const rupees =
    (d.n2000 || 0) * 2000 +
    (d.n500 || 0) * 500 +
    (d.n200 || 0) * 200 +
    (d.n100 || 0) * 100 +
    (d.n50 || 0) * 50 +
    (d.n20 || 0) * 20 +
    (d.n10 || 0) * 10 +
    (d.coins || 0);

  return Math.round(rupees * 100);
}

export const TEMPLE_80G_STATUTORY_NOTE =
  'Confirm 80G tax exemption details with your auditor or tax advisor';

export interface DonationReceipt80GData {
  institutionName: string;
  registrationNumber80G: string;
  circularRef: string;
  receiptNumber: string;
  date: string;
  donorName: string;
  donorPan?: string;
  donorAddress?: string;
  amountPaise: number;
  purpose: string;
  authorizedSignatory?: string;
}

/**
 * Formats a valid Indian Section 80G Charitable Donation Tax Exemption Receipt.
 */
export function format80GReceiptText(d: DonationReceipt80GData): string {
  const lines: string[] = [];
  lines.push('================================================================');
  lines.push(`       ${d.institutionName.toUpperCase()}        `);
  lines.push('           DONATION RECEIPT UNDER SECTION 80G           ');
  lines.push(`80G Registration No: ${d.registrationNumber80G}`);
  lines.push(`Statutory Authority Ref: ${d.circularRef}`);
  lines.push('================================================================');
  lines.push(`Receipt No: ${d.receiptNumber.padEnd(20, ' ')} Date: ${d.date}`);
  lines.push(`Received with thanks from: ${d.donorName}`);
  if (d.donorPan) {
    lines.push(`Donor PAN: ${d.donorPan}`);
  }
  if (d.donorAddress) {
    lines.push(`Donor Address: ${d.donorAddress}`);
  }
  lines.push(`Purpose / Seva: ${d.purpose}`);
  lines.push('----------------------------------------------------------------');
  const rupeeStr = formatPaiseToRupeeString(d.amountPaise);
  lines.push(`Amount (in figures): Rs. ${rupeeStr}`);
  lines.push(`Amount (in words): ${paiseToWords(d.amountPaise)}`);
  lines.push('----------------------------------------------------------------');
  lines.push(`Note: ${TEMPLE_80G_STATUTORY_NOTE}.`);
  lines.push('Eligible for 50% deduction under Section 80G of Income Tax Act, 1961.');
  if (d.authorizedSignatory) {
    lines.push(`Authorized Signatory: ${d.authorizedSignatory}`);
  }
  lines.push('================================================================');
  return lines.join('\n');
}

/**
 * Plays a resonant temple bell chime using pure Web Audio API synthesis.
 * Zero external mp3/wav audio asset dependencies.
 */
export function playTempleBellChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Harmonic bell frequencies (fundamental + partials)
    const partials = [
      { freq: 440, gain: 0.8, decay: 2.5 },   // Fundamental A4
      { freq: 880, gain: 0.4, decay: 1.8 },   // Octave
      { freq: 1320, gain: 0.3, decay: 1.2 },  // 3rd harmonic
      { freq: 1760, gain: 0.15, decay: 0.8 }, // 4th harmonic
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);

      gain.gain.setValueAtTime(p.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + p.decay);
    }
  } catch {
    // Graceful fallback if audio context is blocked
  }
}

export const TEMPLE_PACK: DomainPackConfig = {
  id: 'temple-trust',
  version: 1,
  name: 'Temple, Trust & Charitable NGO',
  description: 'Seva bookings, devotee Sankalpa registry, 80G donation tax receipts, and Hundi cash reconciliation.',
  iconName: 'Building',
  terminology: {
    item: 'Seva / Pooja',
    itemPlural: 'Sevas',
    customer: 'Devotee / Donor',
    customerPlural: 'Devotees',
    bill: 'Seva / 80G Receipt',
    billPlural: 'Receipts',
    stock: 'Prasada Inventory',
    discount: 'Scholarship / Concession',
    supplier: 'Puja Samagri Vendor',
    staff: 'Archaka / Trustee',
    subtotal: 'Seva Amount',
    total: 'Receipt Total',
    tax: 'Donation (Exempt)',
    payment: 'Payment Mode',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'sevaTiming', label: 'Seva Timing (Morning/Pradosha)', type: 'text', visible: true },
    { key: 'is80gEligible', label: 'Eligible for Section 80G Tax Deduction', type: 'boolean', visible: true },
    { key: 'prasadaIncluded', label: 'Includes Prasada (Laddu/Vada)', type: 'text', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Devotee Mobile Number', type: 'text', visible: true, required: true },
    { key: 'gothra', label: 'Gothra', type: 'text', visible: true },
    { key: 'nakshatra', label: 'Janma Nakshatra', type: 'text', visible: true },
    { key: 'rashi', label: 'Rashi', type: 'text', visible: true },
    { key: 'panNumber', label: 'Donor PAN (Required for 80G > Rs 2000)', type: 'text', visible: true },
  ],
  defaultUnits: ['seva', 'donor', 'kg', 'box', 'pcs'],
  defaultGstSlabs: [0], // Religious & Charitable trusts generally exempt
  starterCategories: ['Daily Pooja', 'Special Archana', 'Abhisheka & Homa', 'Anna Daana (Food Relief)', 'Building Fund'],
  sampleProducts: [
    { name: 'Nitya Archana & Kumkuma Archana', category: 'Daily Pooja', unit: 'seva', sellingPricePaise: 5100, gstRate: 0 },
    { name: 'Maha Rudrabhisheka with Prasadam', category: 'Abhisheka & Homa', unit: 'seva', sellingPricePaise: 50100, gstRate: 0 },
    { name: 'Anna Daana Seva (Feeding 50 Devotees)', category: 'Anna Daana (Food Relief)', unit: 'seva', sellingPricePaise: 250000, gstRate: 0 },
    { name: 'Navagraha Shanti Homa', category: 'Abhisheka & Homa', unit: 'seva', sellingPricePaise: 110000, gstRate: 0 },
  ],
};

