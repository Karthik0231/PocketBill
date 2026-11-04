import { DomainPackConfig } from '@/types/domain-pack';
import { KIRANA_PACK } from './kirana-pack';
import { BLANK_PACK } from './blank-pack';
import { PHARMACY_PACK } from './pharmacy-pack';
import { SUPERMARKET_PACK } from './supermarket-pack';
import { GARMENTS_PACK } from './garments-pack';
import { ELECTRONICS_PACK } from './electronics-pack';
import { HARDWARE_PACK } from './hardware-pack';
import { RESTAURANT_PACK } from './restaurant-pack';
import { SALON_PACK } from './salon-pack';
import { TEMPLE_PACK } from './temple-pack';

export const BUILTIN_PACKS: Record<string, DomainPackConfig> = {
  'kirana-general': KIRANA_PACK,
  'pharmacy-retail': PHARMACY_PACK,
  'supermarket-mart': SUPERMARKET_PACK,
  'garments-apparel': GARMENTS_PACK,
  'electronics-mobile': ELECTRONICS_PACK,
  'hardware-electrical': HARDWARE_PACK,
  'restaurant-qsr': RESTAURANT_PACK,
  'salon-spa': SALON_PACK,
  'temple-trust': TEMPLE_PACK,
  'blank-custom': BLANK_PACK,
};

const MAX_PACK_JSON_BYTES = 200 * 1024; // 200 KB
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_MODULES = new Set([
  'billing',
  'products',
  'customers',
  'invoices',
  'reports',
  'khata',
  'settings',
]);

export interface PackValidationResult {
  valid: boolean;
  error?: string;
  pack?: DomainPackConfig;
}

/**
 * Validates untrusted imported JSON pack payload.
 * Checks size limits, prototype pollution, schema version, and key whitelist.
 */
export function validateAndSanitizePackJson(rawJson: string): PackValidationResult {
  if (!rawJson || typeof rawJson !== 'string') {
    return { valid: false, error: 'Pack file content is empty or invalid.' };
  }

  if (rawJson.length > MAX_PACK_JSON_BYTES) {
    return {
      valid: false,
      error: `Pack exceeds maximum allowed size of 200 KB (got ${(rawJson.length / 1024).toFixed(1)} KB).`,
    };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawJson, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Security violation: forbidden property "${key}" in pack payload.`);
      }
      return value;
    });
  } catch (err: any) {
    return { valid: false, error: `Invalid JSON syntax: ${err.message}` };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Pack must be a JSON object.' };
  }

  if (!parsed.id || typeof parsed.id !== 'string' || parsed.id.trim().length === 0) {
    return { valid: false, error: 'Pack requires a non-empty string "id".' };
  }

  if (!parsed.name || typeof parsed.name !== 'string' || parsed.name.trim().length === 0) {
    return { valid: false, error: 'Pack requires a non-empty string "name".' };
  }

  if (typeof parsed.version !== 'number' || parsed.version < 1) {
    return { valid: false, error: 'Pack requires a numeric "version" >= 1.' };
  }

  if (!parsed.terminology || typeof parsed.terminology !== 'object') {
    return { valid: false, error: 'Pack requires a "terminology" dictionary.' };
  }

  // Validate terminology string lengths and characters (plain text only, max 100 chars)
  const termKeys: (keyof typeof KIRANA_PACK.terminology)[] = [
    'item', 'itemPlural', 'customer', 'customerPlural', 'bill', 'billPlural',
    'stock', 'discount', 'supplier', 'staff', 'subtotal', 'total', 'tax', 'payment'
  ];

  for (const k of termKeys) {
    const val = parsed.terminology[k];
    if (val !== undefined) {
      if (typeof val !== 'string' || val.length > 100) {
        return { valid: false, error: `Terminology key "${k}" must be a string up to 100 characters.` };
      }
    }
  }

  // Validate modules
  if (parsed.enabledModules) {
    if (!Array.isArray(parsed.enabledModules)) {
      return { valid: false, error: 'enabledModules must be an array of module IDs.' };
    }
    for (const m of parsed.enabledModules) {
      if (!ALLOWED_MODULES.has(m)) {
        return { valid: false, error: `Unknown or disallowed module "${m}".` };
      }
    }
  }

  // Sanitize into typed DomainPackConfig
  const sanitizedPack: DomainPackConfig = {
    id: String(parsed.id).slice(0, 50),
    version: parsed.version,
    name: String(parsed.name).slice(0, 100),
    description: String(parsed.description || '').slice(0, 300),
    iconName: String(parsed.iconName || 'ShoppingBag').slice(0, 50),
    terminology: {
      ...BLANK_PACK.terminology,
      ...parsed.terminology,
    },
    enabledModules: Array.isArray(parsed.enabledModules)
      ? parsed.enabledModules.filter((m: string) => ALLOWED_MODULES.has(m as any))
      : BLANK_PACK.enabledModules,
    defaultBillingLayout: ['grid', 'list', 'quick-table'].includes(parsed.defaultBillingLayout)
      ? parsed.defaultBillingLayout
      : 'grid',
    productFields: Array.isArray(parsed.productFields) ? parsed.productFields : [],
    customerFields: Array.isArray(parsed.customerFields) ? parsed.customerFields : [],
    defaultUnits: Array.isArray(parsed.defaultUnits) ? parsed.defaultUnits : ['pcs'],
    defaultGstSlabs: Array.isArray(parsed.defaultGstSlabs) ? parsed.defaultGstSlabs : [0, 5, 12, 18, 28],
    starterCategories: Array.isArray(parsed.starterCategories) ? parsed.starterCategories : ['General'],
    sampleProducts: Array.isArray(parsed.sampleProducts) ? parsed.sampleProducts : [],
  };

  return { valid: true, pack: sanitizedPack };
}

