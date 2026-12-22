import { describe, it, expect } from 'vitest';
import { SUPPORTED_LOCALES } from '../types';
import { LOCALES } from '../locales';
import { paiseToWords } from '@/lib/utils/number-to-words';
import { expandSearchQuery, matchesTransliterated } from '@/lib/utils/transliteration';

describe('Block 1 (D2): Multilingual Engine and Indic Retail Utilities', () => {
  it('defines all required Indian retail locales', () => {
    expect(SUPPORTED_LOCALES.length).toBeGreaterThanOrEqual(9);
    const codes = SUPPORTED_LOCALES.map((l) => l.code);
    expect(codes).toContain('en');
    expect(codes).toContain('hi');
    expect(codes).toContain('kn');
    expect(codes).toContain('ta');
    expect(codes).toContain('te');
    expect(codes).toContain('mr');
    expect(codes).toContain('ml');
    expect(codes).toContain('gu');
    expect(codes).toContain('bn');

    expect(SUPPORTED_LOCALES.every(locale => locale.isComplete)).toBe(true);
  });

  it.each(SUPPORTED_LOCALES)('keeps all labels and variables in $code', ({ code }) => {
    const translations = LOCALES[code];
    const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(',');
    expect(Object.keys(translations).sort()).toEqual(Object.keys(LOCALES.en).sort());
    const broken = Object.entries(LOCALES.en).filter(([key, english]) => {
      const value = translations[key];
      return !value.trim() || /<unk>|\uFFFD/.test(value) || tokens(english) !== tokens(value);
    });
    expect(broken).toEqual([]);
  });

  it('contains essential POS and retail navigation keys in en, hi, kn', () => {
    const requiredKeys = [
      'nav.billing',
      'nav.products',
      'nav.customers',
      'nav.invoices',
      'nav.reports',
      'nav.settings',
      'pos.search_placeholder',
      'pos.pay_now',
      'pay.cash',
      'pay.upi',
      'tax.legal_note',
    ];

    for (const locale of ['en', 'hi', 'kn'] as const) {
      const dict = LOCALES[locale];
      for (const key of requiredKeys) {
        expect(dict[key], `Missing key "${key}" in locale "${locale}"`).toBeDefined();
        expect(dict[key].length).toBeGreaterThan(0);
      }
    }
  });

  it('correctly converts paise to Indian numbering words in English', () => {
    // 0 paise
    expect(paiseToWords(0, 'en')).toBe('Zero Rupees Only');

    // 100 paise = 1 Rupee
    expect(paiseToWords(100, 'en')).toBe('One Rupee Only');

    // 50 paise = 50 Paise Only
    expect(paiseToWords(50, 'en')).toBe('Fifty Paise Only');

    // 125050 paise = 1250.50 -> One Thousand Two Hundred Fifty Rupees and Fifty Paise Only
    expect(paiseToWords(125050, 'en')).toBe(
      'One Thousand Two Hundred Fifty Rupees and Fifty Paise Only'
    );

    // 10000000 paise = 1 Lakh Rupees
    expect(paiseToWords(10000000, 'en')).toBe('One Lakh Rupees Only');

    // 1000000000 paise = 1 Crore Rupees
    expect(paiseToWords(1000000000, 'en')).toBe('One Crore Rupees Only');
  });

  it('converts paise to words in Hindi and Kannada', () => {
    const hiWords = paiseToWords(50000, 'hi'); // 500 Rs
    expect(hiWords).toContain('पाँच सौ रुपये');
    expect(hiWords).toContain('मात्र');

    const knWords = paiseToWords(50000, 'kn'); // 500 Rs
    expect(knWords).toContain('ಐದು ನೂರು ರೂಪಾಯಿ');
    expect(knWords).toContain('ಮಾತ್ರ');
  });

  it('correctly expands transliteration synonyms for Indian retail products', () => {
    const cheeniExpansions = expandSearchQuery('cheeni');
    expect(cheeniExpansions).toContain('sugar');

    const akkiExpansions = expandSearchQuery('akki');
    expect(akkiExpansions).toContain('rice');

    const uppuExpansions = expandSearchQuery('uppu');
    expect(uppuExpansions).toContain('salt');

    const telExpansions = expandSearchQuery('tel');
    expect(telExpansions).toContain('oil');
  });

  it('matches transliterated terms against target product text', () => {
    expect(matchesTransliterated('Madhur Pure Sugar 1kg', 'cheeni')).toBe(true);
    expect(matchesTransliterated('Sona Masoori Raw Rice 25kg', 'akki')).toBe(true);
    expect(matchesTransliterated('Tata Salt Iodized 1kg', 'uppu')).toBe(true);
    expect(matchesTransliterated('Fortune Sunflower Oil 1L', 'tel')).toBe(true);
    expect(matchesTransliterated('Surf Excel Detergent', 'sabun')).toBe(false);
  });
});

