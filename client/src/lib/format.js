import { parsePhoneNumberFromString } from 'libphonenumber-js';

export function formatNumber(n) {
  return Number(n || 0).toLocaleString();
}

export function formatCurrencyCents(cents) {
  const val = Number(cents || 0) / 100;
  return `$${val % 1 === 0 ? val.toFixed(0) : val.toFixed(2)}`;
}

export function formatRelativeTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatPhone(phone) {
  if (!phone) return 'Not linked';
  const raw = String(phone).trim();
  if (raw.endsWith('@lid')) {
    return `WA ID · ${raw.replace('@lid', '')}`;
  }
  const clean = raw.replace(/\D/g, '');
  if (!clean) return raw;
  const parsed = parsePhoneNumberFromString(`+${clean}`);
  if (parsed && parsed.isValid()) {
    return parsed.formatInternational();
  }
  if (clean.length >= 14) {
    return `WA ID · ${clean}`;
  }
  if (parsed && parsed.isPossible()) {
    return parsed.formatInternational();
  }
  return `+${clean}`;
}

export function formatContactDisplay(recipient) {
  if (!recipient) return { display: 'Unknown', flag: '', country: null, isLid: false };
  const raw = String(recipient).trim();
  if (raw.endsWith('@lid')) {
    return {
      display: `WA ID · ${raw.replace('@lid', '')}`,
      flag: '',
      country: null,
      isLid: true,
    };
  }
  const clean = raw.replace(/\D/g, '');
  if (!clean) return { display: raw, flag: '', country: null, isLid: false };

  const parsed = parsePhoneNumberFromString(`+${clean}`);
  if (parsed && parsed.isValid()) {
    const iso = parsed.country || null;
    const flag =
      iso && iso.length === 2
        ? iso
            .toUpperCase()
            .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)))
        : '🌍';
    return {
      display: parsed.formatInternational(),
      flag,
      country: iso,
      isLid: false,
    };
  }

  // Unresolved WhatsApp LID (usually 14-15 digits that don't match any valid ITU calling plan)
  if (clean.length >= 14) {
    return {
      display: `WA ID · ${clean}`,
      flag: '',
      country: null,
      isLid: true,
    };
  }

  return {
    display: `+${clean}`,
    flag: '🌍',
    country: null,
    isLid: false,
  };
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function toDatetimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
