const TOKEN_KEY = 'wa_cloud_saas_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
    body:
      isFormData || typeof options.body === 'string' || !options.body
        ? options.body
        : JSON.stringify(options.body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function createEventStream(handlers = {}) {
  const token = getToken();
  if (!token) return null;
  const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
  for (const [event, fn] of Object.entries(handlers)) {
    es.addEventListener(event, (e) => {
      try {
        fn(JSON.parse(e.data));
      } catch {
        // ignore malformed SSE payloads
      }
    });
  }
  return es;
}

export function getMediaUrl(messageId, download = false) {
  const token = getToken();
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (download) params.set('download', '1');
  return `/api/messages/${messageId}/media?${params.toString()}`;
}

export function getExportCsvUrl(params = {}) {
  const token = getToken();
  const qs = new URLSearchParams();
  if (token) qs.set('token', token);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  }
  return `/api/messages/export?${qs.toString()}`;
}
