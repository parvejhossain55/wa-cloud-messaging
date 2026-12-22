import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from 'libphonenumber-js';

export function isoToFlag(iso) {
  if (!iso || iso.length !== 2) return '🌍';
  return iso
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

const regionNames =
  typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const POPULAR_ORDER = ['BD', 'US', 'GB', 'IN', 'AE', 'SA', 'CA', 'AU', 'DE', 'MY', 'SG', 'PK'];

export const ALL_COUNTRIES = (() => {
  const list = getCountries().map((iso) => {
    let name = iso;
    try {
      name = regionNames?.of(iso) || iso;
    } catch {
      name = iso;
    }
    return {
      iso,
      name,
      dial: getCountryCallingCode(iso),
      flag: isoToFlag(iso),
    };
  });

  list.sort((a, b) => a.name.localeCompare(b.name));

  // Keep popular countries easy to reach at the top while keeping full A-Z list below
  const popularSet = new Set(POPULAR_ORDER);
  const popular = POPULAR_ORDER.map((iso) => list.find((c) => c.iso === iso)).filter(Boolean);
  const rest = list.filter((c) => !popularSet.has(c.iso));
  return [...popular, ...rest];
})();

export const COUNTRY_BY_ISO = new Map(ALL_COUNTRIES.map((c) => [c.iso, c]));

export function parseClientPhone(raw, defaultCountryIso = '') {
  if (!raw) return null;
  let cleaned = String(raw)
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;

  let parsed = null;
  if (cleaned.startsWith('+')) {
    parsed = parsePhoneNumberFromString(cleaned);
  } else {
    if (defaultCountryIso) {
      parsed = parsePhoneNumberFromString(cleaned, defaultCountryIso);
    }
    if (!parsed || !parsed.isValid()) {
      const digits = cleaned.replace(/\D/g, '');
      if (digits.length >= 8) {
        const intl = parsePhoneNumberFromString(`+${digits}`);
        if (intl && intl.isValid()) parsed = intl;
      }
    }
  }

  if (!parsed) return null;

  return {
    valid: parsed.isValid(),
    possible: parsed.isPossible(),
    e164: parsed.format('E.164'),
    digits: parsed.format('E.164').replace(/\D/g, ''),
    international: parsed.formatInternational(),
    country: parsed.country || null,
    callingCode: parsed.countryCallingCode || null,
  };
}
