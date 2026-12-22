import React, { useState } from 'react';
import { Copy, ExternalLink, Terminal, Check } from 'lucide-react';
import { Card, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';

export default function ApiDocs({ devices, notify }) {
  const [selectedId, setSelectedId] = useState(devices[0]?.id || '');
  const [lang, setLang] = useState('curl');
  const [copied, setCopied] = useState(false);

  const device = devices.find((d) => d.id === selectedId) || devices[0];
  const apiKey = device?.apiKey || 'YOUR_DEVICE_API_KEY';
  const baseUrl = window.location.origin;

  const snippets = {
    curl: {
      label: 'cURL (Worldwide)',
      code: `curl -X POST ${baseUrl}/api/v1/send \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{
    "to": "+1 415 555 2671",
    "message": "Hello! Your OTP is 482910"
  }'`,
    },
    check: {
      label: 'Verify Number',
      code: `curl -X POST ${baseUrl}/api/v1/check-number \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{
    "phone": "+44 7911 123456"
  }'`,
    },
    media: {
      label: 'Media Upload',
      code: `curl -X POST ${baseUrl}/api/v1/send \\
  -H "x-api-key: ${apiKey}" \\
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Developer REST API
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Integrate WhatsApp OTPs, order alerts, and PDF invoices into any backend in minutes.
          </p>
        </div>

        <a href="/api/docs" target="_blank" rel="noreferrer">
          <Button variant="secondary" size="sm">
            <ExternalLink size={14} /> Open Swagger UI
          </Button>
        </a>
      </div>

      {/* Device & Endpoint Strip */}
      <Card className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Select Device (Auto-fills API Key)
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
              Authentication Header
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Include your per-device key in the{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                x-api-key
              </code>{' '}
              header (or as{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                Authorization: Bearer &lt;key&gt;
              </code>
              ). Every API send automatically counts toward your plan&apos;s monthly message quota.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Incoming Webhook Verification
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              When a webhook secret is configured on a device, every POST delivery includes an
              HMAC-SHA256 hex digest in the{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                X-Webhook-Signature
              </code>{' '}
              header computed over the raw JSON request body.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
