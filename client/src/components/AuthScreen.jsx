import React, { useState } from 'react';
import {
  MessageSquare,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Zap,
  Webhook,
  CheckCheck,
  Sun,
  Moon,
} from 'lucide-react';
import { apiRequest, setToken } from '../lib/api.js';
import { useTheme } from '../context/ThemeContext.jsx';
import Button from './ui/Button.jsx';

const HIGHLIGHTS = [
  {
    icon: Zap,
    title: 'Multi-Device QR Gateway',
    desc: 'Link multiple WhatsApp numbers with PostgreSQL-persisted sessions.',
  },
  {
    icon: Webhook,
    title: 'BullMQ Campaigns & Webhooks',
    desc: 'Anti-ban random delays, S3 media delivery, and automatic webhook retries.',
  },
  {
    icon: ShieldCheck,
    title: 'Developer-First REST API',
    desc: 'Send OTPs, invoices, and alerts from Node.js, PHP, Laravel, or WooCommerce.',
  },
];

export default function AuthScreen({ allowSignups = true, onSuccess }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { theme, toggleTheme } = useTheme();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body = mode === 'register' ? { name, email, password } : { email, password };
      const data = await apiRequest(endpoint, { method: 'POST', body });
      setToken(data.token);
      onSuccess({ user: data.user, billing: data.billing });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'w-full h-11 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all';

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50 dark:bg-[#09090b]">
      {/* Left Showcase Panel (Desktop) */}
      <div className="hidden lg:flex flex-col justify-between p-12 xl:p-14 bg-[#070b0a] text-white relative overflow-hidden lg:border-r lg:border-white/[0.06]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_10%_10%,_rgba(16,185,129,0.2),_transparent_60%),radial-gradient(ellipse_60%_50%_at_90%_95%,_rgba(20,184,166,0.14),_transparent_60%)] pointer-events-none" />
        <div
          className="absolute inset-0 opacity-[0.18] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/25">
            <MessageSquare size={20} strokeWidth={2.2} />
          </div>
          <div>
            <div className="font-display font-bold text-lg leading-tight">WA Plus</div>
            <div className="text-xs text-emerald-400 font-medium">WhatsApp Messaging Platform</div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg w-full lg:mx-auto space-y-8 my-auto">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Stateless SaaS Infrastructure
            </span>
            <h2 className="font-display text-3xl xl:text-4xl font-bold tracking-tight leading-tight">
              Automate WhatsApp messaging at scale.
            </h2>
            <p className="text-zinc-400 text-sm mt-3 leading-relaxed">
              Connect multiple WhatsApp numbers in seconds, run personalized bulk campaigns,
              and power real-time OTP & webhook workflows from one unified dashboard.
            </p>
          </div>

          <div className="space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon size={17} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{title}</div>
                  <div className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Mini Live Bubble Mock */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-sm shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-2.5">
              <span className="font-mono flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                POST /api/v1/send
              </span>
              <span className="text-emerald-400 font-semibold font-mono">200 OK · 142ms</span>
            </div>
            <div className="bg-emerald-500/[0.12] border border-emerald-500/25 rounded-xl rounded-tr-sm p-3 text-xs text-zinc-100 leading-relaxed">
              Hi Rahim! Your order <strong>#1042</strong> has been confirmed and is ready for dispatch.
              <div className="flex items-center justify-end gap-1 mt-1.5 text-[10px] text-emerald-300">
                <span>10:24 AM</span>
                <CheckCheck size={13} />
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-zinc-500">
          Powered by The Premium IT Ltd.
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col justify-center items-center p-5 sm:p-8 relative overflow-hidden">
        <div className="hidden dark:block absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,_rgba(16,185,129,0.08),_transparent_65%)] pointer-events-none" />
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10">
          <Button
            variant="secondary"
            size="icon-sm"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </Button>
        </div>

        <div className="w-full max-w-[440px] relative z-10">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-7">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
              <MessageSquare size={20} />
            </div>
            <div>
              <div className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight">
                WA Plus
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                WhatsApp Messaging Platform
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900/85 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-sm dark:shadow-2xl dark:shadow-black/50">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
                {mode === 'login'
                  ? 'Sign in to manage your WhatsApp devices and campaigns.'
                  : 'Start free with 1 WhatsApp device and 500 monthly messages.'}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            {allowSignups ? (
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200/60 dark:border-zinc-800 mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200'
                  }`}
                >
                  Create Account
                </button>
              </div>
            ) : (
              <div className="mb-5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400">
                Invite-only mode is enabled. Sign in with an admin-provisioned account.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    className={inputClass}
                    placeholder="e.g. Parvej Hossain"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={2}
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Work Email
                </label>
                <input
                  className={inputClass}
                  type="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    className={`${inputClass} pr-10`}
                    type={showPassword ? 'text' : 'password'}
                    placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading
                  ? mode === 'register'
                    ? 'Creating workspace...'
                    : 'Signing in...'
                  : mode === 'register'
                  ? 'Create Free Account'
                  : 'Sign In to Workspace'}
                {!loading && <ArrowRight size={16} />}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
