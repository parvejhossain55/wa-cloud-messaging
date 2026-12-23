const AVATAR_PALETTES = [
  'bg-[#00a884] text-white',
  'bg-[#0284c7] text-white',
  'bg-[#7c3aed] text-white',
  'bg-[#d97706] text-white',
  'bg-[#e11d48] text-white',
  'bg-[#0d9488] text-white',
  'bg-[#4f46e5] text-white',
];

export function getAvatarPalette(seed = '') {
  let hash = 0;
  const str = String(seed);
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

function isSameCalendarDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatWhatsAppBubbleTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatWhatsAppListTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (isSameCalendarDay(d, now)) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameCalendarDay(d, yesterday)) {
    return 'Yesterday';
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays < 7) {
    return d.toLocaleDateString(undefined, { weekday: 'short' });
  }
  return d.toLocaleDateString(undefined, {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

export function formatDateSeparator(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (isSameCalendarDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameCalendarDay(d, yesterday)) return 'Yesterday';
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays < 7) {
    return d.toLocaleDateString(undefined, { weekday: 'long' });
  }
  return d.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function detectLocalMediaKind(file) {
  if (!file) return 'none';
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() : '';

  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'webm', 'mov', 'm4v', '3gp', 'mkv'].includes(ext)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'ogg', 'wav', 'm4a', 'aac', 'opus', 'flac'].includes(ext)
  ) {
    return 'audio';
  }
  return 'document';
}

export function formatMediaReplyLabel(msg) {
  if (!msg) return { kind: 'text', label: '' };
  const cleanText = String(msg.body || '').trim();
  if (cleanText) {
    // Strip legacy quote line if replying to a legacy quoted msg
    const stripped = cleanText.replace(/^>\s*[^\n]+\n/, '').trim();
    if (stripped) return { kind: 'text', label: stripped.split('\n')[0] };
  }
  if (msg.mediaType === 'audio') return { kind: 'audio', label: 'Voice message' };
  if (msg.mediaType === 'image') return { kind: 'image', label: 'Photo' };
  if (msg.mediaType === 'video') return { kind: 'video', label: 'Video' };
  if (msg.mediaType === 'sticker') return { kind: 'image', label: 'Sticker' };
  if (msg.mediaType === 'document') {
    return { kind: 'document', label: msg.mediaOriginalName || 'Document' };
  }
  return { kind: 'text', label: 'Message' };
}

function normalizeQuotePreview(raw = '') {
  const cleaned = String(raw || '').replace(/^📎\s*/, '').trim();
  const lower = cleaned.toLowerCase();
  if (
    lower === 'voice message' ||
    lower === 'audio' ||
    lower.startsWith('voice-note-') ||
    /\.(ogg|webm|mp3|wav|m4a|opus)$/.test(lower)
  ) {
    return { kind: 'audio', label: 'Voice message' };
  }
  if (lower === 'photo' || lower === 'image' || /\.(jpg|jpeg|png|webp|gif)$/.test(lower)) {
    return { kind: 'image', label: 'Photo' };
  }
  if (lower === 'video' || /\.(mp4|mov|m4v|3gp)$/.test(lower)) {
    return { kind: 'video', label: 'Video' };
  }
  if (/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|csv|txt|zip)$/.test(lower)) {
    return { kind: 'document', label: cleaned };
  }
  return { kind: 'text', label: cleaned };
}

/**
 * Extracts structured reply quote info + clean body from either:
 * 1) Native DB columns (replyPreview / replySender / replyToId)
 * 2) Legacy "> quoted\nreply" plain-text format
 */
export function parseMessageWithQuote(message) {
  const rawBody = message?.body ? String(message.body) : '';

  if (message?.replyPreview) {
    const meta = normalizeQuotePreview(message.replyPreview);
    return {
      quote: {
        replyToId: message.replyToId || null,
        sender: message.replySender || 'Message',
        kind: meta.kind,
        label: meta.label,
      },
      body: rawBody,
    };
  }

  const legacyMatch = /^>\s*([^\n]+)\n([\s\S]+)$/.exec(rawBody);
  if (legacyMatch) {
    const meta = normalizeQuotePreview(legacyMatch[1]);
    return {
      quote: {
        replyToId: null,
        sender: 'Replied message',
        kind: meta.kind,
        label: meta.label,
      },
      body: legacyMatch[2].trim(),
    };
  }

  return { quote: null, body: rawBody };
}

export function getFileExtensionMeta(fileName = '') {
  const parts = String(fileName).trim().split('.');
  const ext = parts.length > 1 ? parts.pop().toUpperCase().slice(0, 4) : 'FILE';
  if (ext === 'PDF') {
    return { ext: 'PDF', badgeBg: 'bg-rose-500 text-white', label: 'PDF Document' };
  }
  if (ext === 'DOC' || ext === 'DOCX') {
    return { ext: 'DOC', badgeBg: 'bg-sky-600 text-white', label: 'Word Document' };
  }
  if (ext === 'XLS' || ext === 'XLSX' || ext === 'CSV') {
    return { ext, badgeBg: 'bg-emerald-600 text-white', label: 'Spreadsheet' };
  }
  if (ext === 'PPT' || ext === 'PPTX') {
    return { ext: 'PPT', badgeBg: 'bg-orange-500 text-white', label: 'Presentation' };
  }
  if (ext === 'ZIP' || ext === 'RAR') {
    return { ext, badgeBg: 'bg-amber-600 text-white', label: 'Archive' };
  }
  return { ext, badgeBg: 'bg-slate-600 text-white', label: 'Document' };
}

/**
 * Groups ordered thread messages into day sections & marks consecutive sender chains
 * so only the first message in a chain gets a WhatsApp speech-bubble tail and extra top spacing.
 */
export function buildWhatsAppTimeline(messages = []) {
  const items = [];
  let prevDayKey = '';
  let prevDirection = '';
  let prevTimestamp = 0;

  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i];
    if (
      m.body === '[media/non-text message]' &&
      (!m.mediaType || m.mediaType === 'none') &&
      !m.mediaKey
    ) {
      continue;
    }

    const dt = new Date(m.createdAt);
    const ts = Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
    const dayKey = Number.isNaN(dt.getTime())
      ? 'unknown'
      : `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;

    if (dayKey !== prevDayKey) {
      items.push({
        type: 'date',
        key: `date-${dayKey}-${m.id}`,
        label: formatDateSeparator(m.createdAt),
      });
      prevDayKey = dayKey;
      prevDirection = '';
      prevTimestamp = 0;
    }

    const sameChain =
      prevDirection === m.direction &&
      ts > 0 &&
      prevTimestamp > 0 &&
      ts - prevTimestamp < 5 * 60 * 1000;

    items.push({
      type: 'message',
      key: `msg-${m.id}`,
      message: m,
      isFirstInGroup: !sameChain,
    });

    prevDirection = m.direction;
    prevTimestamp = ts;
  }

  return items;
}
