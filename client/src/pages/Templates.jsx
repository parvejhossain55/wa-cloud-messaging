import React, { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, FileText, Copy } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import WhatsAppText from '../components/ui/WhatsAppText.jsx';

export default function Templates({ notify }) {
  const confirm = useConfirm();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef(null);

  function appendFormat(wrapper) {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${wrapper}text${wrapper}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || 'text';
    const next = `${body.slice(0, start)}${wrapper}${selected}${wrapper}${body.slice(end)}`;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + wrapper.length, start + wrapper.length + selected.length);
    });
  }

  function insertLinePrefix(prefix, numbered = false) {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${prefix}item`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const lineStart = body.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = body.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? body.length : lineEndIdx;
    const block = body.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const updated = lines
      .map((line, idx) => `${numbered ? `${idx + 1}. ` : prefix}${line || 'item'}`)
      .join('\n');
    const next = `${body.slice(0, lineStart)}${updated}${body.slice(lineEnd)}`;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + updated.length);
    });
  }

  async function loadTemplates() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/templates');
      setTemplates(res.templates || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTemplates();
  }, []);

  function openCreate() {
    setEditing(null);
    setName('');
    setBody('');
    setModalOpen(true);
  }

  function openEdit(tpl) {
    setEditing(tpl);
    setName(tpl.name);
    setBody(tpl.body);
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/templates/${editing.id}`, {
          method: 'PATCH',
          body: { name: name.trim(), body },
        });
        notify('Template updated.', 'success');
      } else {
        await apiRequest('/api/templates', {
          method: 'POST',
          body: { name: name.trim(), body },
        });
        notify('Template created.', 'success');
      }
      setModalOpen(false);
      loadTemplates();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(tpl) {
    const ok = await confirm({
      title: `Delete template "${tpl.name}"?`,
      description: 'This template will be permanently removed.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/templates/${tpl.id}`, { method: 'DELETE' });
      notify('Template deleted.', 'success');
      loadTemplates();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function copyBody(text) {
    navigator.clipboard.writeText(text);
    notify('Template text copied.', 'success');
  }

  const inputClass =
    'w-full px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Message Templates
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Save reusable WhatsApp messages and insert them in Quick Send or Campaigns.
          </p>
        </div>

        <Button onClick={openCreate}>
          <Plus size={16} /> New Template
        </Button>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-xs text-slate-500">Loading templates...</Card>
      ) : !templates.length ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No message templates yet"
            description="Create reusable templates for OTPs, order confirmations, reminders, or greetings."
            action={
              <Button onClick={openCreate}>
                <Plus size={15} /> Create First Template
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <Card
              key={tpl.id}
              className="overflow-hidden flex flex-col justify-between hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
            >
              <div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <FileText size={15} />
                    </div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {tpl.name}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-[10px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                    {tpl.body.length} chars
                  </span>
                </div>

                <div className="wa-wallpaper p-3.5 max-h-48 overflow-y-auto wa-scrollbar">
                  <div className="ml-auto max-w-[95%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-emerald-900/90 text-slate-900 dark:text-zinc-100 px-3 py-2 text-xs whitespace-pre-wrap break-words leading-relaxed shadow-xs">
                    <WhatsAppText text={tpl.body} />
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-white dark:bg-zinc-900">
                <div className="flex items-center gap-1.5">
                  <Button variant="secondary" size="xs" onClick={() => openEdit(tpl)}>
                    <Pencil size={12} /> Edit
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => copyBody(tpl.body)}>
                    <Copy size={12} /> Copy
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleDelete(tpl)}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  title="Delete template"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Template' : 'Create Message Template'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Template Name
            </label>
            <input
              className={`${inputClass} h-10`}
              placeholder="e.g. Order Confirmation"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Message Body
              </label>
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => appendFormat('*')}
                  title="Bold (*text*)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('_')}
                  title="Italic (_text_)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 italic hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('~')}
                  title="Strikethrough (~text~)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 line-through hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  S
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('`')}
                  title="Inline Code (`text`)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-mono hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  &lt;/&gt;
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('- ')}
                  title="Bulleted List (- item)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  • List
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('1. ', true)}
                  title="Numbered List (1. item)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  1.
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('> ')}
                  title="Quote (> text)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  &gt;
                </button>
                <span className="text-slate-400 dark:text-zinc-500 ml-1 tabular-nums">
                  {body.length} chars
                </span>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              rows={5}
              className={`${inputClass} py-2.5 resize-y`}
              placeholder="Assalamu Alaikum! *Thank you* for reaching out to us."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={4000}
              required
            />
          </div>

          {body.trim() && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-800 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                Preview
              </div>
              <WhatsAppText text={body} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Template'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
