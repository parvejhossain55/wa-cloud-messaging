import * as crypto from 'node:crypto';
import {
  parsePhoneNumberFromString,
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  type CountryCode,
} from 'libphonenumber-js';
import { AutoReplyMatchType } from '@prisma/client';

// Primary countries for shared dial codes
const PREFERRED_COUNTRY_BY_DIAL: Record<string, CountryCode> = {
  '1': 'US',
  '7': 'RU',
  '39': 'IT',
  '44': 'GB',
  '47': 'NO',
  '61': 'AU',
  '212': 'MA',
  '262': 'RE',
  '358': 'FI',
  '590': 'GP',
  '599': 'CW',
  '880': 'BD',
};

const DIAL_CODE_TO_COUNTRY: Map<string, CountryCode> = (() => {
  const map = new Map<string, CountryCode>();
  for (const [dial, iso] of Object.entries(PREFERRED_COUNTRY_BY_DIAL)) {
    map.set(dial, iso);
  }
  for (const iso of getCountries()) {
    const dial = getCountryCallingCode(iso);
    if (!map.has(dial)) {
      map.set(dial, iso);
    }
  }
  return map;
})();

export function generateApiKey(): string {
  return `wac_${crypto.randomBytes(24).toString('hex')}`;
}

export function resolveCountryCode(input?: string): CountryCode | undefined {
  if (!input) return undefined;
  const trimmed = String(input).trim().toUpperCase();
  if (!trimmed) return undefined;

  if (/^[A-Z]{2}$/.test(trimmed) && isSupportedCountry(trimmed)) {
    return trimmed as CountryCode;
  }

  const dialDigits = trimmed.replace(/\D/g, '');
  if (dialDigits && DIAL_CODE_TO_COUNTRY.has(dialDigits)) {
    return DIAL_CODE_TO_COUNTRY.get(dialDigits);
  }

  return undefined;
}

export interface ParsedInternationalPhone {
  digits: string;
  e164: string;
  international: string;
  country: CountryCode | null;
  callingCode: string | null;
}

/**
 * Parses and normalizes phone numbers from ANY country in the world into E.164 digits.
 * Supports:
 * - Full international with "+" (e.g. "+1 (415) 555-2671", "+44 7911 123456", "+8801712345678")
 * - International with "00" exit prefix (e.g. "00447911123456", "00971501234567")
 * - Full international digits without "+" (e.g. "447911123456", "919876543210", "14155552671")
 * - National/local numbers when defaultCountry (ISO-2 like "US", "BD", "IN" or dial code like "1", "880", "91") is provided
 */
export function parseInternationalPhone(
  raw: unknown,
  defaultCountryOrDialCode = '',
): ParsedInternationalPhone | null {
  if (raw == null) return null;
  let cleaned = String(raw).trim();
  if (!cleaned) return null;

  // Strip invisible unicode directional characters often pasted from WhatsApp / contacts
  cleaned = cleaned.replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').trim();
  if (!cleaned) return null;

  // Convert standard international exit prefix "00..." to "+..."
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  const defaultCountry = resolveCountryCode(defaultCountryOrDialCode);
  const defaultDial = String(defaultCountryOrDialCode || '').replace(/\D/g, '');

  const tryParse = (candidate: string, country?: CountryCode): ParsedInternationalPhone | null => {
    const parsed = country
      ? parsePhoneNumberFromString(candidate, country)
      : parsePhoneNumberFromString(candidate);

    if (parsed && parsed.isValid()) {
      const e164 = parsed.format('E.164');
      return {
        digits: e164.replace(/\D/g, ''),
        e164,
        international: parsed.formatInternational(),
        country: parsed.country || null,
        callingCode: parsed.countryCallingCode || null,
      };
    }
    return null;
  };

  // 1. Explicit international number starting with "+"
  if (cleaned.startsWith('+')) {
    const exact = tryParse(cleaned);
    if (exact) return exact;

    // Fallback for valid-looking E.164 numbers with newer mobile ranges not yet in metadata
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (digitsOnly.length >= 7 && digitsOnly.length <= 15) {
      const possible = parsePhoneNumberFromString(`+${digitsOnly}`);
      if (possible && possible.isPossible()) {
        const e164 = possible.format('E.164');
        return {
          digits: e164.replace(/\D/g, ''),
          e164,
          international: possible.formatInternational(),
          country: possible.country || null,
          callingCode: possible.countryCallingCode || null,
        };
      }
      return {
        digits: digitsOnly,
        e164: `+${digitsOnly}`,
        international: `+${digitsOnly}`,
        country: null,
        callingCode: null,
      };
    }
    return null;
  }

  // 2. If defaultCountry is provided, try parsing as a local/national number first
  // UNLESS the raw digits already clearly start with a full international dial code.
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (!digitsOnly) return null;

  if (defaultCountry) {
    // Check if digits already start with the default country's calling code (e.g. "8801712345678" with BD)
    const countryDial = getCountryCallingCode(defaultCountry);
    if (digitsOnly.startsWith(countryDial) && digitsOnly.length > countryDial.length + 5) {
      const asIntlSameCountry = tryParse(`+${digitsOnly}`);
      if (asIntlSameCountry) return asIntlSameCountry;
    }

    // Try national parsing (handles US "(415) 555-2671", IN "9876543210", BD "01712345678", GB "07911123456")
    const asLocal = tryParse(cleaned, defaultCountry);
    if (asLocal) return asLocal;
  }

  // 3. Try parsing digits as an international number without "+" (e.g. "447911123456", "14155552671")
  const asInternational = tryParse(`+${digitsOnly}`);
  if (asInternational) return asInternational;

  // 4. Fallback for newer/unlisted local prefixes when user supplied a numeric dial code
  if (defaultDial) {
    const localDigits = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
    const combined = localDigits.startsWith(defaultDial)
      ? localDigits
      : `${defaultDial}${localDigits}`;
    if (combined.length >= 7 && combined.length <= 15) {
      const possible = parsePhoneNumberFromString(`+${combined}`);
      return {
        digits: combined,
        e164: `+${combined}`,
        international: possible ? possible.formatInternational() : `+${combined}`,
        country: possible?.country || defaultCountry || null,
        callingCode: possible?.countryCallingCode || defaultDial,
      };
    }
  }

  // 5. Final check: if possible international E.164 length (8-15 digits) without leading 0
  if (!digitsOnly.startsWith('0') && digitsOnly.length >= 8 && digitsOnly.length <= 15) {
    const possible = parsePhoneNumberFromString(`+${digitsOnly}`);
    if (possible && possible.isPossible()) {
      const e164 = possible.format('E.164');
      return {
        digits: e164.replace(/\D/g, ''),
        e164,
        international: possible.formatInternational(),
        country: possible.country || null,
        callingCode: possible.countryCallingCode || null,
      };
    }
  }

  return null;
}

export function normalizePhone(raw: unknown, defaultCountryOrDialCode = ''): string | null {
  const parsed = parseInternationalPhone(raw, defaultCountryOrDialCode);
  return parsed ? parsed.digits : null;
}

export function toWhatsAppJid(phoneDigits: string): string {
  return `${phoneDigits}@s.whatsapp.net`;
}

export function renderTemplate(template: string, vars: Record<string, unknown> = {}): string {
  if (!template) return '';
  const lowered: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) {
    lowered[k.trim().toLowerCase()] = v == null ? '' : String(v);
  }
  return String(template).replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, key: string) => {
    const k = key.trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(lowered, k) ? lowered[k] : '';
  });
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export interface ParsedContact {
  phone: string;
  e164: string;
  country: string | null;
  name: string;
  vars: Record<string, string>;
}

export interface CsvParseResult {
  contacts: ParsedContact[];
  invalid: Array<{ line: number; raw: string }>;
}

export function parseCsvContacts(text: string, defaultCountryOrDialCode = ''): CsvParseResult {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (!lines.length) return { contacts: [], invalid: [] };

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const phoneHeaders = ['phone', 'number', 'mobile', 'whatsapp', 'recipient'];
  const phoneHeaderIdx = firstCols.findIndex((c) => phoneHeaders.includes(c));
  const hasHeader = phoneHeaderIdx !== -1;

  const headers = hasHeader ? firstCols : ['phone', 'name'];
  const startRow = hasHeader ? 1 : 0;
  const phoneIdx = hasHeader ? phoneHeaderIdx : 0;
  const nameIdx = headers.findIndex(
    (h) => h === 'name' || h === 'full_name' || h === 'customer',
  );
  const countryIdx = headers.findIndex((h) => h === 'country' || h === 'country_code');

  const contacts: ParsedContact[] = [];
  const invalid: Array<{ line: number; raw: string }> = [];
  const seen = new Set<string>();

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rawPhone = cols[phoneIdx] || '';
    const rowCountry =
      countryIdx !== -1 && cols[countryIdx] ? cols[countryIdx] : defaultCountryOrDialCode;
    const parsed = parseInternationalPhone(rawPhone, rowCountry);
    if (!parsed) {
      invalid.push({ line: i + 1, raw: lines[i] });
      continue;
    }
    if (seen.has(parsed.digits)) continue;
    seen.add(parsed.digits);

    const vars: Record<string, string> = {
      phone: parsed.digits,
      e164: parsed.e164,
    };
    for (let c = 0; c < cols.length; c++) {
      const key = headers[c] || `col${c + 1}`;
      vars[key] = cols[c] || '';
    }
    const name = nameIdx !== -1 ? cols[nameIdx] || '' : cols[1] || '';
    vars.name = name;

    contacts.push({
      phone: parsed.digits,
      e164: parsed.e164,
      country: parsed.country,
      name,
      vars,
    });
  }

  return { contacts, invalid };
}

export function matchesAutoReply(
  incomingText: string,
  keyword: string,
  matchType: AutoReplyMatchType | string,
): boolean {
  const text = String(incomingText || '').trim().toLowerCase();
  const kw = String(keyword || '').trim().toLowerCase();
  if (!text || !kw) return false;
  if (matchType === 'exact') return text === kw;
  if (matchType === 'starts_with') return text.startsWith(kw);
  return text.includes(kw);
}

export function randomInt(min: number, max: number): number {
  const lo = Math.max(1, Math.floor(Number(min) || 1));
  const hi = Math.max(lo, Math.floor(Number(max) || lo));
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}
