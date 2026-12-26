import React, { useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Terminal,
  Check,
  KeyRound,
  Webhook,
  Eye,
  EyeOff,
  RefreshCw,
  Play,
  Globe,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';

const LANGS = [
  { id: 'curl', label: 'cURL' },
  { id: 'node', label: 'Node.js' },
  { id: 'php', label: 'PHP' },
  { id: 'python', label: 'Python' },
];

const ERROR_CODES = [
  { code: '200', tone: 'green', meaning: 'Success', detail: 'Request completed and JSON response returned.' },
  { code: '400', tone: 'amber', meaning: 'Bad Request', detail: 'Missing required fields (e.g. to, phone, message) or ambiguous deviceId.' },
  { code: '401', tone: 'red', meaning: 'Unauthorized', detail: 'Missing or invalid x-api-key header.' },
  { code: '403', tone: 'red', meaning: 'Forbidden', detail: 'Account suspended, API disabled on plan, or quota reached.' },
  { code: '404', tone: 'amber', meaning: 'Not Found', detail: 'The specified deviceId does not belong to this account.' },
  { code: '500', tone: 'red', meaning: 'Server Error', detail: 'WhatsApp socket disconnected or unexpected server error.' },
];

function CodeBlock({ code, onCopy, copied }) {
  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-zinc-950 text-zinc-100">
      <button
        type="button"
        onClick={onCopy}
        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer"
      >
        {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre className="p-4 pr-20 overflow-x-auto text-[12px] leading-relaxed font-mono text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ApiDocs({ user, devices, onUserUpdate, notify }) {
  const confirm = useConfirm();
  const [selectedId, setSelectedId] = useState(devices[0]?.id || '');
  const [lang, setLang] = useState('curl');
  const [copiedId, setCopiedId] = useState('');
  const [keyRevealed, setKeyRevealed] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(user?.webhookUrl || '');
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testResults, setTestResults] = useState({});
  const [testingId, setTestingId] = useState('');

  useEffect(() => {
    setWebhookUrl(user?.webhookUrl || '');
  }, [user?.webhookUrl]);

  const device = devices.find((d) => d.id === selectedId) || devices[0];
  const deviceId = device?.id || 'YOUR_DEVICE_ID';
  const apiKey = user?.apiKey || 'YOUR_ACCOUNT_API_KEY';
  const maskedKey = user?.apiKey
    ? `${user.apiKey.slice(0, 12)}••••••••${user.apiKey.slice(-4)}`
    : 'Not generated';
  const baseUrl =
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.DEV && window.location.port === '5173'
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : window.location.origin);

  function copyWithId(id, text, label = 'Copied') {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    notify(`${label} copied to clipboard.`, 'success');
    setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 1600);
  }

  async function handleRotateKey() {
    const ok = await confirm({
      title: 'Rotate Account API Key?',
      description:
        'Existing integrations using the current account key will immediately stop working.',
      confirmLabel: 'Rotate Key',
      variant: 'danger',
    });
    if (!ok) return;
    setRotatingKey(true);
    try {
      const res = await apiRequest('/api/auth/rotate-key', { method: 'POST' });
      if (res.user) onUserUpdate?.(res.user);
      notify('Account API key rotated.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRotatingKey(false);
    }
  }

  async function handleSaveWebhook(e) {
    e.preventDefault();
    setSavingWebhook(true);
    try {
      const res = await apiRequest('/api/auth/webhook', {
        method: 'PUT',
        body: { webhookUrl },
      });
      if (res.user) onUserUpdate?.(res.user);
      notify(
        res.webhookUrl ? 'Account webhook URL saved.' : 'Account webhook disabled.',
        'success',
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingWebhook(false);
    }
  }

  async function runLiveGet(endpointId, path) {
    if (!user?.apiKey) return notify('No API key available.', 'error');
    setTestingId(endpointId);
    const start = performance.now();
    try {
      const res = await fetch(path, {
        headers: { 'x-api-key': user.apiKey },
      });
      const ms = Math.round(performance.now() - start);
      const data = await res.json().catch(() => ({}));
      setTestResults((prev) => ({
        ...prev,
        [endpointId]: { ok: res.ok, status: res.status, ms, data },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [endpointId]: {
          ok: false,
          status: 'ERR',
          ms: Math.round(performance.now() - start),
          data: { message: err.message },
        },
      }));
    } finally {
      setTestingId('');
    }
  }

  const webhookPayload = JSON.stringify(
    {
      event: 'message.received',
      deviceId,
      deviceName: device?.name || 'Sales WhatsApp',
      devicePhone: device?.phone || '8801712345678',
      from: '8801604649910',
      pushName: 'Rahim Ahmed',
      text: 'Hello, I want to know the price.',
      mediaType: 'image',
      mediaOriginalName: 'whatsapp-image-3EB0B36E.jpg',
      mediaUrl: `${baseUrl}/api/v1/media/42`,
      waMessageId: '3EB0B36ED6E309E515B175',
      timestamp: new Date().toISOString(),
    },
    null,
    2,
  );

  const endpoints = [
    {
      id: 'devices',
      method: 'GET',
      tone: 'blue',
      path: '/api/v1/devices',
      tryPath: '/api/v1/devices',
      title: 'List Devices',
      description: 'Returns all WhatsApp devices linked to your account along with their live status.',
      params: [],
      snippets: {
        curl: `curl -X GET "${baseUrl}/api/v1/devices" \\\n  -H "x-api-key: ${apiKey}"`,
        node: `const res = await fetch('${baseUrl}/api/v1/devices', {\n  headers: { 'x-api-key': '${apiKey}' },\n});\nconst data = await res.json();\nconsole.log(data.devices);`,
        php: `$ch = curl_init('${baseUrl}/api/v1/devices');\ncurl_setopt_array($ch, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['x-api-key: ${apiKey}'],\n]);\n$response = curl_exec($ch);\ncurl_close($ch);`,
        python: `import requests\n\nres = requests.get(\n    "${baseUrl}/api/v1/devices",\n    headers={"x-api-key": "${apiKey}"},\n)\nprint(res.json())`,
      },
      response: JSON.stringify(
        {
          devices: [
            {
              deviceId,
              name: device?.name || 'Sales WhatsApp',
              phone: device?.phone || '8801712345678',
              status: device?.status || 'connected',
            },
          ],
        },
        null,
        2,
      ),
    },
    {
      id: 'status',
      method: 'GET',
      tone: 'blue',
      path: '/api/v1/status',
      tryPath: device?.id ? `/api/v1/status?deviceId=${encodeURIComponent(device.id)}` : '/api/v1/status',
      title: 'Device Status',
      description: 'Check connection status for a specific device or all devices on your account.',
      params: [
        { name: 'deviceId', type: 'string (query)', required: false, desc: 'Optional. Filter by a specific device ID.' },
      ],
      snippets: {
        curl: `curl -X GET "${baseUrl}/api/v1/status?deviceId=${deviceId}" \\\n  -H "x-api-key: ${apiKey}"`,
        node: `const res = await fetch('${baseUrl}/api/v1/status?deviceId=${deviceId}', {\n  headers: { 'x-api-key': '${apiKey}' },\n});\nconsole.log(await res.json());`,
        php: `$ch = curl_init('${baseUrl}/api/v1/status?deviceId=${deviceId}');\ncurl_setopt_array($ch, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['x-api-key: ${apiKey}'],\n]);\n$response = curl_exec($ch);\ncurl_close($ch);`,
        python: `import requests\n\nres = requests.get(\n    "${baseUrl}/api/v1/status",\n    params={"deviceId": "${deviceId}"},\n    headers={"x-api-key": "${apiKey}"},\n)\nprint(res.json())`,
      },
      response: JSON.stringify(
        {
          deviceId,
          name: device?.name || 'Sales WhatsApp',
          phone: device?.phone || '8801712345678',
          status: device?.status || 'connected',
        },
        null,
        2,
      ),
    },
    {
      id: 'check',
      method: 'POST',
      tone: 'purple',
      path: '/api/v1/check-number',
      title: 'Verify WhatsApp Number',
      description: 'Checks whether a phone number is registered on WhatsApp and normalizes it to E.164 format.',
      params: [
        { name: 'phone', type: 'string', required: true, desc: 'Phone number to verify (international or local). Alias: "to".' },
        { name: 'deviceId', type: 'string', required: false, desc: 'Required if account has multiple connected devices.' },
        { name: 'defaultCountry', type: 'string', required: false, desc: 'Optional ISO-2 code (e.g. "BD", "US") for local numbers.' },
      ],
      snippets: {
        curl: `curl -X POST "${baseUrl}/api/v1/check-number" \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${apiKey}" \\\n  -d '{\n    "deviceId": "${deviceId}",\n    "phone": "+8801712345678"\n  }'`,
        node: `const res = await fetch('${baseUrl}/api/v1/check-number', {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json',\n    'x-api-key': '${apiKey}',\n  },\n  body: JSON.stringify({\n    deviceId: '${deviceId}',\n    phone: '+8801712345678',\n  }),\n});\nconsole.log(await res.json());`,
        php: `$ch = curl_init('${baseUrl}/api/v1/check-number');\ncurl_setopt_array($ch, [\n  CURLOPT_POST => true,\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-api-key: ${apiKey}'],\n  CURLOPT_POSTFIELDS => json_encode([\n    'deviceId' => '${deviceId}',\n    'phone' => '+8801712345678',\n  ]),\n]);\n$response = curl_exec($ch);\ncurl_close($ch);`,
        python: `import requests\n\nres = requests.post(\n    "${baseUrl}/api/v1/check-number",\n    headers={"x-api-key": "${apiKey}"},\n    json={"deviceId": "${deviceId}", "phone": "+8801712345678"},\n)\nprint(res.json())`,
      },
      response: JSON.stringify(
        {
          ok: true,
          deviceId,
          data: {
            existsOnWhatsApp: true,
            e164: '+8801712345678',
            international: '+880 1712 345678',
            country: 'BD',
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'send',
      method: 'POST',
      tone: 'green',
      path: '/api/v1/send',
      title: 'Send Message (Text / Media)',
      description: 'Send a WhatsApp text message or attach an image, video, audio, or PDF using multipart/form-data.',
      params: [
        { name: 'to', type: 'string', required: true, desc: 'Recipient phone number (e.g. "+8801712345678" or "+14155552671").' },
        { name: 'message', type: 'string', required: false, desc: 'Message text or media caption (supports *bold*, _italic_, lists).' },
        { name: 'media', type: 'file', required: false, desc: 'Optional attachment via multipart/form-data (max 16MB).' },
        { name: 'deviceId', type: 'string', required: false, desc: 'Target device ID (body or x-device-id header).' },
      ],
      snippets: {
        curl: `curl -X POST "${baseUrl}/api/v1/send" \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${apiKey}" \\\n  -d '{\n    "deviceId": "${deviceId}",\n    "to": "+8801712345678",\n    "message": "Hello! Your OTP is \`482910\`"\n  }'`,
        node: `const res = await fetch('${baseUrl}/api/v1/send', {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json',\n    'x-api-key': '${apiKey}',\n  },\n  body: JSON.stringify({\n    deviceId: '${deviceId}',\n    to: '+8801712345678',\n    message: 'Order #1024 confirmed!',\n  }),\n});\nconsole.log(await res.json());`,
        php: `$ch = curl_init('${baseUrl}/api/v1/send');\ncurl_setopt_array($ch, [\n  CURLOPT_POST => true,\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-api-key: ${apiKey}'],\n  CURLOPT_POSTFIELDS => json_encode([\n    'deviceId' => '${deviceId}',\n    'to' => '+8801712345678',\n    'message' => 'Your verification code is 123456',\n  ]),\n]);\n$response = curl_exec($ch);\ncurl_close($ch);`,
        python: `import requests\n\nres = requests.post(\n    "${baseUrl}/api/v1/send",\n    headers={"x-api-key": "${apiKey}"},\n    json={\n        "deviceId": "${deviceId}",\n        "to": "+8801712345678",\n        "message": "Hello from Python!",\n    },\n)\nprint(res.json())`,
      },
      response: JSON.stringify(
        {
          ok: true,
          deviceId,
          data: {
            id: 42,
            status: 'sent',
            waMessageId: '3EB0B36ED6E309E515B175',
            recipient: '8801712345678',
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'media',
      method: 'GET',
      tone: 'blue',
      path: '/api/v1/media/:id',
      title: 'Get / Download Message Media',
      description: 'Fetch an inbound or outbound media file (image, video, audio, PDF) returned by mediaUrl in webhooks.',
      params: [
        { name: 'id', type: 'number (path)', required: true, desc: 'Message ID from the webhook mediaUrl.' },
        { name: 'download', type: 'string (query)', required: false, desc: 'Pass download=1 to force file download (default: inline view).' },
      ],
      snippets: {
        curl: `curl -X GET "${baseUrl}/api/v1/media/42" \\\n  -H "x-api-key: ${apiKey}" \\\n  --output media-42.jpg\n\n# Force download header\ncurl -X GET "${baseUrl}/api/v1/media/42?download=1" \\\n  -H "x-api-key: ${apiKey}" -O`,
        node: `const res = await fetch('${baseUrl}/api/v1/media/42', {\n  headers: { 'x-api-key': '${apiKey}' },\n});\nconst buffer = Buffer.from(await res.arrayBuffer());\nconsole.log(res.headers.get('content-type'), buffer.length);`,
        php: `$ch = curl_init('${baseUrl}/api/v1/media/42?download=1');\ncurl_setopt_array($ch, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['x-api-key: ${apiKey}'],\n]);\n$fileBytes = curl_exec($ch);\n$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);\ncurl_close($ch);\nfile_put_contents(__DIR__ . '/media-42.jpg', $fileBytes);`,
        python: `import requests\n\nres = requests.get(\n    "${baseUrl}/api/v1/media/42",\n    params={"download": "1"},\n    headers={"x-api-key": "${apiKey}"},\n)\nwith open("media-42.jpg", "wb") as f:\n    f.write(res.content)`,
      },
      response: `# Binary file stream\nHTTP/1.1 200 OK\nContent-Type: image/jpeg\nContent-Disposition: inline; filename="whatsapp-image-3EB0B36E.jpg"\nCache-Control: private, max-age=3600`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            API Docs
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            One account API key for all devices, plus real-time webhooks for incoming messages.
          </p>
        </div>

        <a href="/api/docs" target="_blank" rel="noreferrer">
          <Button variant="secondary" size="sm">
            <ExternalLink size={14} /> Open Swagger UI
          </Button>
        </a>
      </div>

      {/* Credentials Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100">
              <Globe size={14} className="text-emerald-500" /> Base URL
            </div>
            <button
              type="button"
              onClick={() => copyWithId('base-url', baseUrl, 'Base URL')}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 cursor-pointer"
              title="Copy Base URL"
            >
              {copiedId === 'base-url' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
            </button>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 font-mono text-xs text-slate-700 dark:text-zinc-300 truncate">
            {baseUrl}
          </div>
        </Card>

        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100">
              <KeyRound size={14} className="text-emerald-500" /> Account API Key
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setKeyRevealed((v) => !v)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 cursor-pointer"
                title={keyRevealed ? 'Hide key' : 'Reveal key'}
              >
                {keyRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
              <button
                type="button"
                onClick={() => user?.apiKey && copyWithId('api-key', user.apiKey, 'Account API Key')}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 cursor-pointer"
                title="Copy API key"
              >
                {copiedId === 'api-key' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              </button>
              <button
                type="button"
                onClick={handleRotateKey}
                disabled={rotatingKey}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 cursor-pointer disabled:opacity-50"
                title="Rotate API key"
              >
                <RefreshCw size={13} className={rotatingKey ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 font-mono text-xs text-slate-700 dark:text-zinc-300 truncate">
            {keyRevealed ? apiKey : maskedKey}
          </div>
        </Card>

        <Card className="p-4">
          <form onSubmit={handleSaveWebhook} className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100">
              <Webhook size={14} className="text-sky-500" /> Webhook URL
            </div>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-app.com/webhook"
                className="flex-1 min-w-0 h-8.5 px-3 rounded-xl text-xs font-mono bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              <Button type="submit" size="xs" disabled={savingWebhook}>
                {savingWebhook ? '...' : 'Save'}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Controls Bar */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 shrink-0">
            Target Device:
          </span>
          <select
            className="h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
            value={device?.id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {!devices.length && <option value="">No devices yet</option>}
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 self-start md:self-auto">
          <Terminal size={13} className="text-emerald-500 mx-1.5" />
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLang(l.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                lang === l.id
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Endpoint Reference Cards */}
      <div className="space-y-5">
        {endpoints.map((ep) => {
          const test = testResults[ep.id];
          const isTesting = testingId === ep.id;
          return (
            <Card key={ep.id} className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ep.tone} label={ep.method} />
                    <code className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {ep.path}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyWithId(`url-${ep.id}`, `${baseUrl}${ep.path}`, 'Endpoint URL')}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                      title="Copy full URL"
                    >
                      {copiedId === `url-${ep.id}` ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                    <strong className="text-slate-700 dark:text-zinc-200">{ep.title}</strong> — {ep.description}
                  </p>
                </div>

                {ep.tryPath && (
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={isTesting}
                    onClick={() => runLiveGet(ep.id, ep.tryPath)}
                  >
                    <Play size={12} /> {isTesting ? 'Testing...' : 'Try It'}
                  </Button>
                )}
              </div>

              <div className="p-5 grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Request ({LANGS.find((l) => l.id === lang)?.label})
                    </div>
                    <CodeBlock
                      code={ep.snippets[lang]}
                      copied={copiedId === `code-${ep.id}`}
                      onCopy={() => copyWithId(`code-${ep.id}`, ep.snippets[lang], 'Snippet')}
                    />
                  </div>

                  {ep.params.length > 0 && (
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Parameters
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
                        {ep.params.map((p) => (
                          <div key={p.name} className="p-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <code className="font-mono font-semibold text-slate-900 dark:text-white">
                                  {p.name}
                                </code>
                                <span className="text-[10px] font-mono text-slate-400">{p.type}</span>
                                {p.required && <Badge tone="red" label="required" />}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {p.desc}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {test ? 'Live Response' : 'Sample Response (200 OK)'}
                    </div>
                    {test && (
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <Badge tone={test.ok ? 'green' : 'red'} label={String(test.status)} />
                        <span className="text-slate-400">{test.ms}ms</span>
                      </div>
                    )}
                  </div>
                  <CodeBlock
                    code={test ? JSON.stringify(test.data, null, 2) : ep.response}
                    copied={copiedId === `res-${ep.id}`}
                    onCopy={() =>
                      copyWithId(
                        `res-${ep.id}`,
                        test ? JSON.stringify(test.data, null, 2) : ep.response,
                        'Response JSON',
                      )
                    }
                  />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Webhook Payload & Error Codes */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <Webhook size={15} className="text-sky-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Incoming Webhook Payload
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              POSTed to your Account Webhook URL with 3 automatic exponential retries on failure.
            </p>
          </div>
          <CodeBlock
            code={webhookPayload}
            copied={copiedId === 'webhook-payload'}
            onCopy={() => copyWithId('webhook-payload', webhookPayload, 'Webhook payload')}
          />
        </Card>

        <Card className="p-5 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                HTTP Status &amp; Error Codes
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Standard status codes returned across all <code className="font-mono">/api/v1/*</code> endpoints.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
            {ERROR_CODES.map((err) => (
              <div key={err.code} className="px-3.5 py-2.5 flex items-start gap-3">
                <Badge tone={err.tone} label={err.code} />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-zinc-200">{err.meaning}</div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">{err.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
