import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../registry';
import {
  generateSankalpaText,
  calculateHundiTotalPaise,
  playTempleBellChime,
  format80GReceiptText,
  TEMPLE_80G_STATUTORY_NOTE,
  GOTHRA_LIST,
  NAKSHATRA_LIST,
  RASHI_LIST,
} from '../temple-pack';

describe('Block 7 (D5): Temple & Trust Domain Pack Verification', () => {
  it('registers temple-trust in the builtin pack registry', () => {
    const pack = BUILTIN_PACKS['temple-trust'];
    expect(pack).toBeDefined();
    expect(pack.name).toBe('Temple, Trust & Charitable NGO');
    expect(pack.terminology.item).toBe('Seva / Pooja');
    expect(pack.terminology.customer).toBe('Devotee / Donor');
    expect(pack.terminology.bill).toBe('Seva / 80G Receipt');
  });

  it('contains standard Vedic lists for Gothra, Nakshatra, and Rashi', () => {
    expect(GOTHRA_LIST).toContain('Kashyapa');
    expect(GOTHRA_LIST).toContain('Bharadwaja');
    expect(NAKSHATRA_LIST.length).toBe(27);
    expect(NAKSHATRA_LIST).toContain('Ashwini');
    expect(NAKSHATRA_LIST).toContain('Rohini');
    expect(RASHI_LIST.length).toBe(12);
  });

  it('formats traditional Sankalpa text with astrological details', () => {
    const text = generateSankalpaText({
      devoteeName: 'Venkatesh Iyer',
      gothra: 'Kashyapa',
      nakshatra: 'Shravana',
      rashi: 'Makara (Capricorn)',
      sevaName: 'Maha Rudrabhisheka',
      date: '2026-11-04',
    });

    expect(text).toContain('Venkatesh Iyer');
    expect(text).toContain('Gothra: Kashyapa');
    expect(text).toContain('Nakshatra: Shravana');
    expect(text).toContain('Maha Rudrabhisheka');
    expect(text).toContain('2026-11-04');
  });

  it('calculates Hundi cash collections accurately in integer paise', () => {
    // 10 x Rs 500 = 5000
    // 5 x Rs 200 = 1000
    // 20 x Rs 100 = 2000
    // 10 x Rs 50 = 500
    // 10 x Rs 20 = 200
    // 15 x Rs 10 = 150
    // Coins = Rs 85
    // Total = 5000 + 1000 + 2000 + 500 + 200 + 150 + 85 = Rs 8935 = 893500 paise
    const totalPaise = calculateHundiTotalPaise({
      n500: 10,
      n200: 5,
      n100: 20,
      n50: 10,
      n20: 10,
      n10: 15,
      coins: 85,
    });

    expect(totalPaise).toBe(893500);

    // With 2 x Rs 2000 notes (+ Rs 4000 = + 400000 paise) -> 1293500 paise
    const with2000 = calculateHundiTotalPaise({
      n2000: 2,
      n500: 10,
      n200: 5,
      n100: 20,
      n50: 10,
      n20: 10,
      n10: 15,
      coins: 85,
    });
    expect(with2000).toBe(1293500);
  });

  it('formats statutory Section 80G donation tax receipt with words and advisory note', () => {
    const receipt = format80GReceiptText({
      institutionName: 'Sri Raghavendra Swamy Charitable Trust',
      registrationNumber80G: 'AAATR1234F210492',
      circularRef: 'Order under Rule 11AA / Section 80G(5)(vi)',
      receiptNumber: 'DON-2026-089',
      date: '2026-11-04',
      donorName: 'Dr. Madhavan Rao',
      donorPan: 'ABCDE1234F',
      donorAddress: 'Malleshwaram, Bengaluru 560003',
      amountPaise: 500000, // Rs 5,000.00
      purpose: 'Anna Daana (Free Noon Meal Program)',
      authorizedSignatory: 'K. S. Sharma (Managing Trustee)',
    });

    expect(receipt).toContain('SRI RAGHAVENDRA SWAMY CHARITABLE TRUST');
    expect(receipt).toContain('DONATION RECEIPT UNDER SECTION 80G');
    expect(receipt).toContain('80G Registration No: AAATR1234F210492');
    expect(receipt).toContain('Donor PAN: ABCDE1234F');
    expect(receipt).toContain('Rs. 5000.00');
    expect(receipt).toContain('Five Thousand Rupees Only');
    expect(receipt).toContain(TEMPLE_80G_STATUTORY_NOTE);
  });

  it('plays temple bell chime synthesizer gracefully', () => {
    expect(() => playTempleBellChime()).not.toThrow();
  });
});

