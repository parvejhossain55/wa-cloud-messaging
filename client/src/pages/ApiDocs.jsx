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
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { Card, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';

export default function ApiDocs({ user, devices, onUserUpdate, notify }) {
  const confirm = useConfirm();
  const [selectedId, setSelectedId] = useState(devices[0]?.id || '');
  const [lang, setLang] = useState('curl');
  const [copied, setCopied] = useState(false);
  const [keyRevealed, setKeyRevealed] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(user?.webhookUrl || '');
  const [savingWebhook, setSavingWebhook] = useState(false);

  useEffect(() => {
    setWebhookUrl(user?.webhookUrl || '');
  }, [user?.webhookUrl]);

  const device = devices.find((d) => d.id === selectedId) || devices[0];
  const deviceId = device?.id || 'YOUR_DEVICE_ID';
  const apiKey = user?.apiKey || 'YOUR_ACCOUNT_API_KEY';
  const maskedKey = user?.apiKey
    ? `${user.apiKey.slice(0, 12)}••••••••${user.apiKey.slice(-4)}`
    : 'Not generated';
  const baseUrl = window.location.origin;

  const snippets = {
    curl: {
      label: 'cURL (Send)',
      code: `curl -X POST ${baseUrl}/api/v1/send \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{
    "deviceId": "${deviceId}",
    "to": "+1 415 555 2671",
    "message": "Hello! Your OTP is 482910"
  }'`,
    },
    devices: {
      label: 'List Devices',
      code: `curl -X GET ${baseUrl}/api/v1/devices \\
  -H "x-api-key: ${apiKey}"`,
    },
    check: {
      label: 'Verify Number',
      code: `curl -X POST ${baseUrl}/api/v1/check-number \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{
    "deviceId": "${deviceId}",
    "phone": "+44 7911 123456"
  }'`,
    },
    media: {
      label: 'Media Upload',
      code: `curl -X POST ${baseUrl}/api/v1/send \\
  -H "x-api-key: ${apiKey}" \\
  -F "deviceId=${deviceId}" \\
  -F "to=+8801712345678" \\
  -F "message=Here is your invoice PDF" \\
  -F "media=@invoice.pdf"`,
    },
    node: {
      label: 'Node.js',
      code: `const res = await fetch('${baseUrl}/api/v1/send', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': '${apiKey}',
  },
  body: JSON.stringify({
    deviceId: '${deviceId}',
    to: '+447911123456', // Any E.164 international number
    message: 'Order #1024 confirmed!',
  }),
});
const data = await res.json();
console.log(data);`,
    },
    php: {
      label: 'PHP / Laravel',
      code: `$ch = curl_init('${baseUrl}/api/v1/send');
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    'Content-Type: application/json',
    'x-api-key: ${apiKey}',
  ],
  CURLOPT_POSTFIELDS => json_encode([
    'deviceId' => '${deviceId}',
    'to' => '+971501234567',
    'message' => 'Your verification code is 123456',
  ]),
]);
$response = curl_exec($ch);
curl_close($ch);`,
    },
    python: {
      label: 'Python',
      code: `import requests

res = requests.post(
    "${baseUrl}/api/v1/send",
    headers={"x-api-key": "${apiKey}"},
    json={
        "deviceId": "${deviceId}",
        "to": "+919876543210",
        "message": "Hello from Python!",
    },
)
print(res.json())`,
    },
  };

  function copyCode(text) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    notify('Copied to clipboard.', 'success');
    setTimeout(() => setCopied(false), 1800);
  }

  function copyText(text, label) {
    navigator.clipboard.writeText(text);
    notify(`${label} copied to clipboard.`, 'success');
  }

  async function handleRotateKey() {
    const ok = await confirm({
      title: 'Rotate Account API Key?',
      description:
        'Existing REST API integrations using the current account key will immediately stop working.',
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
        res.webhookUrl
          ? 'Account webhook URL saved.'
          : 'Account webhook disabled.',
        'success',
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingWebhook(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Developer REST API &amp; Webhook
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            One account API key for all your devices, and one account webhook for all incoming updates.
          </p>
        </div>

        <a href="/api/docs" target="_blank" rel="noreferrer">
          <Button variant="secondary" size="sm">
            <ExternalLink size={14} /> Open Swagger UI
          </Button>
        </a>
      </div>

      {/* Account API Key & Account Webhook */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <KeyRound size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Account API Key
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Works across all added devices on this account
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setKeyRevealed((v) => !v)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                title={keyRevealed ? 'Hide key' : 'Reveal key'}
              >
                {keyRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                type="button"
                onClick={() => user?.apiKey && copyText(user.apiKey, 'Account API Key')}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                title="Copy API key"
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                onClick={handleRotateKey}
                disabled={rotatingKey}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer disabled:opacity-50"
                title="Rotate API key"
              >
                <RefreshCw size={14} className={rotatingKey ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 font-mono text-xs text-slate-800 dark:text-zinc-200 truncate">
            {keyRevealed ? apiKey : maskedKey}
          </div>
        </Card>

        <Card className="p-5">
          <form onSubmit={handleSaveWebhook} className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Webhook size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Account Webhook URL
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Pushes incoming message updates from all devices on this account
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-app.com/webhooks/whatsapp"
                className="flex-1 h-10 px-3.5 rounded-xl text-xs font-mono bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              <Button type="submit" size="sm" disabled={savingWebhook}>
                {savingWebhook ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Device & Endpoint Strip */}
      <Card className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Select Device (Pre-fills deviceId in snippets)
            </label>
            <select
              className="w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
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

          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono">
              <Badge tone="blue" label="GET" />
              <span className="text-slate-700 dark:text-zinc-300">/api/v1/devices</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono">
              <Badge tone="green" label="POST" />
              <span className="text-slate-700 dark:text-zinc-300">/api/v1/send</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono">
              <Badge tone="purple" label="POST" />
              <span className="text-slate-700 dark:text-zinc-300">/api/v1/check-number</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono">
              <Badge tone="blue" label="GET" />
              <span className="text-slate-700 dark:text-zinc-300">/api/v1/status</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Tabbed Code Playground Card */}
      <div className="rounded-2xl overflow-hidden border border-slate-800 bg-zinc-950 text-zinc-100 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-zinc-900/90 border-b border-zinc-800">
          <div className="flex items-center gap-1 overflow-x-auto">
            <Terminal size={15} className="text-emerald-400 mr-1.5 shrink-0" />
            {Object.entries(snippets).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLang(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  lang === key
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => copyCode(snippets[lang].code)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <pre className="p-5 overflow-x-auto text-xs sm:text-[13px] leading-relaxed font-mono text-zinc-200">
          <code>{snippets[lang].code}</code>
        </pre>
      </div>

      {/* Authentication & Webhook Reference */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardBody className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Authentication &amp; Device Selection
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Send your account key in the{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                x-api-key
              </code>{' '}
              header (or{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                Authorization: Bearer &lt;key&gt;
              </code>
              ). Specify{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                deviceId
              </code>{' '}
              in the body, query string, or{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                x-device-id
              </code>{' '}
              header to target any device on your account.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Account Webhook Payload
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Incoming messages from every device on your account are POSTed as JSON to your
              account webhook URL (with 3 automatic exponential retries via BullMQ). Each payload
              includes{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                deviceId
              </code>
              ,{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                deviceName
              </code>
              , and{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                devicePhone
              </code>{' '}
              so you can identify which device received the message.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
