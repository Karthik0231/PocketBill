/**
 * Converts monetary amounts (in paise or rupees) to Indian numbering words.
 * Formats: Crores, Lakhs, Thousands, Hundreds.
 * Supports: English, Hindi, Kannada.
 * Zero external dependencies.
 */

import { SupportedLocale } from '../i18n/types';

interface LanguageWords {
  units: string[];
  teens: string[];
  tens: string[];
  hundred: string;
  thousand: string;
  lakh: string;
  crore: string;
  rupees: string;
  rupee: string;
  paise: string;
  paisa: string;
  and: string;
  only: string;
  zero: string;
}

const EN_WORDS: LanguageWords = {
  units: ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'],
  teens: [
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ],
  tens: ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'],
  hundred: 'Hundred',
  thousand: 'Thousand',
  lakh: 'Lakh',
  crore: 'Crore',
  rupees: 'Rupees',
  rupee: 'Rupee',
  paise: 'Paise',
  paisa: 'Paisa',
  and: 'and',
  only: 'Only',
  zero: 'Zero',
};

const HI_WORDS: LanguageWords = {
  units: ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
  teens: ['दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस'],
  tens: ['', '', 'बीस', 'तीस', 'चालीस', 'पचास', 'साठ', 'सत्तर', 'अस्सी', 'नब्बे'],
  hundred: 'सौ',
  thousand: 'हज़ार',
  lakh: 'लाख',
  crore: 'करोड़',
  rupees: 'रुपये',
  rupee: 'रुपया',
  paise: 'पैसे',
  paisa: 'पैसा',
  and: 'और',
  only: 'मात्र',
  zero: 'शून्य',
};

const KN_WORDS: LanguageWords = {
  units: ['', 'ಒಂದು', 'ಎರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ಐದು', 'ಆರು', 'ಏಳು', 'ಎಂಟು', 'ಒಂಬತ್ತು'],
  teens: ['ಹತ್ತು', 'ಹನ್ನೊಂದು', 'ಹನ್ನೆರಡು', 'ಹದಿಮೂರು', 'ಹದಿನಾಲ್ಕು', 'ಹದಿನೈದು', 'ಹದಿನಾರು', 'ಹದಿನೇಳು', 'ಹದಿನೆಂಟು', 'ಹತ್ತೊಂಬತ್ತು'],
  tens: ['', '', 'ಇಪ್ಪತ್ತು', 'ಮೂವತ್ತು', 'ನಲವತ್ತು', 'ಐವತ್ತು', 'ಅರವತ್ತು', 'ಎಪ್ಪತ್ತು', 'ಎಂಬತ್ತು', 'ತೊಂಬತ್ತು'],
  hundred: 'ನೂರು',
  thousand: 'ಸಾವಿರ',
  lakh: 'ಲಕ್ಷ',
  crore: 'ಕೋಟಿ',
  rupees: 'ರೂಪಾಯಿ',
  rupee: 'ರೂಪಾಯಿ',
  paise: 'ಪೈಸೆ',
  paisa: 'ಪೈಸೆ',
  and: 'ಮತ್ತು',
  only: 'ಮಾತ್ರ',
  zero: 'ಶೂನ್ಯ',
};

function getWordsDict(locale: SupportedLocale): LanguageWords {
  if (locale === 'hi') return HI_WORDS;
  if (locale === 'kn') return KN_WORDS;
  return EN_WORDS;
}

function convertSubThousand(num: number, dict: LanguageWords): string {
  const parts: string[] = [];

  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  if (hundreds > 0) {
    parts.push(`${dict.units[hundreds]} ${dict.hundred}`);
  }

  if (remainder >= 10 && remainder < 20) {
    parts.push(dict.teens[remainder - 10]);
  } else if (remainder >= 20) {
    const tens = Math.floor(remainder / 10);
    const units = remainder % 10;
    const str = units > 0 ? `${dict.tens[tens]} ${dict.units[units]}` : dict.tens[tens];
    parts.push(str);
  } else if (remainder > 0) {
    parts.push(dict.units[remainder]);
  }

  return parts.join(' ');
}

/**
 * Converts a positive integer number of Rupees into words using Indian Numbering system.
 */
function integerRupeesToWords(num: number, dict: LanguageWords): string {
  if (num === 0) return dict.zero;

  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  let rem = num % 10000000;

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;

  const hundredPart = rem;

  if (crore > 0) {
    parts.push(`${integerRupeesToWords(crore, dict)} ${dict.crore}`);
  }

  if (lakh > 0) {
    parts.push(`${convertSubThousand(lakh, dict)} ${dict.lakh}`);
  }

  if (thousand > 0) {
    parts.push(`${convertSubThousand(thousand, dict)} ${dict.thousand}`);
  }

  if (hundredPart > 0) {
    parts.push(convertSubThousand(hundredPart, dict));
  }

  return parts.join(' ').trim();
}

/**
 * Converts an integer amount of paise into full currency words.
 * Example: 105250 paise -> "One Thousand Fifty-Two Rupees and Fifty Paise Only"
 */
export function paiseToWords(paise: number, locale: SupportedLocale = 'en'): string {
  if (!Number.isInteger(paise) || paise < 0) {
    return '';
  }

  const dict = getWordsDict(locale);
  const rupees = Math.floor(paise / 100);
  const remPaise = paise % 100;

  const parts: string[] = [];

  if (rupees > 0 || remPaise === 0) {
    const rupeeWords = integerRupeesToWords(rupees, dict);
    const unitWord = rupees === 1 ? dict.rupee : dict.rupees;
    parts.push(`${rupeeWords} ${unitWord}`);
  }

  if (remPaise > 0) {
    const paiseWords = convertSubThousand(remPaise, dict);
    const unitWord = remPaise === 1 ? dict.paisa : dict.paise;
    if (rupees > 0) {
      parts.push(`${dict.and} ${paiseWords} ${unitWord}`);
    } else {
      parts.push(`${paiseWords} ${unitWord}`);
    }
  }

  parts.push(dict.only);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

