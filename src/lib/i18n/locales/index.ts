import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';
import { ta } from './ta';
import { te } from './te';
import { mr } from './mr';
import { ml } from './ml';
import { gu } from './gu';
import { bn } from './bn';
import { SupportedLocale } from '../types';

export const LOCALES: Record<SupportedLocale, Record<string, string>> = {
  en,
  hi,
  kn,
  ta,
  te,
  mr,
  ml,
  gu,
  bn,
};

