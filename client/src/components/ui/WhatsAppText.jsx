import React from 'react';

const INLINE_RE = /```([\s\S]+?)```|`([^`\n]+)`|\*([^\s*](?:[^*\n]*?[^\s*])?)\*|_([^\s_](?:[^_\n]*?[^\s_])?)_|~([^\s~](?:[^~\n]*?[^\s~])?)~/g;

function highlightPlain(text, highlight, keyPrefix) {
  if (!highlight?.trim() || !text) return text;
  const term = highlight.trim();
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = String(text).split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === term.toLowerCase() ? (
      <mark
        key={`${keyPrefix}-h-${idx}`}
        className="bg-amber-300 dark:bg-amber-400 text-zinc-950 rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function renderInline(source, highlight, keyPrefix) {
  const nodes = [];
  let lastIndex = 0;
  let key = 0;

  INLINE_RE.lastIndex = 0;
  let match;
  while ((match = INLINE_RE.exec(source)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(highlightPlain(source.slice(lastIndex, match.index), highlight, `${keyPrefix}-${key++}`));
    }

    if (match[1] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-${key++}`}
          className="px-1.5 py-0.5 rounded bg-black/[0.07] dark:bg-black/30 font-mono text-[0.92em]"
        >
          {highlightPlain(match[1], highlight, `${keyPrefix}-cb-${key}`)}
        </code>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-${key++}`}
          className="px-1 py-0.5 rounded bg-black/[0.07] dark:bg-black/30 font-mono text-[0.92em]"
        >
          {highlightPlain(match[2], highlight, `${keyPrefix}-c-${key}`)}
        </code>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={`${keyPrefix}-${key++}`} className="font-bold">
          {highlightPlain(match[3], highlight, `${keyPrefix}-b-${key}`)}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <em key={`${keyPrefix}-${key++}`} className="italic">
          {highlightPlain(match[4], highlight, `${keyPrefix}-i-${key}`)}
        </em>,
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <del key={`${keyPrefix}-${key++}`} className="line-through">
          {highlightPlain(match[5], highlight, `${keyPrefix}-s-${key}`)}
        </del>,
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    nodes.push(highlightPlain(source.slice(lastIndex), highlight, `${keyPrefix}-${key++}`));
  }

  return nodes;
}

/**
 * Renders all official WhatsApp formatting:
 * - Inline: *bold*, _italic_, ~strike~, `inline code`, ```monospace```
 * - Blocks: - / * bulleted list, 1. numbered list, > block quote
 */
export default function WhatsAppText({ text, highlight = '' }) {
  if (!text) return null;
  const lines = String(text).split('\n');
  const blocks = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Bulleted list (- item or * item)
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      i--;
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 my-0.5 space-y-0.5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, highlight, `ul-${i}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list (1. item)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      i--;
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 my-0.5 space-y-0.5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, highlight, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Block quote (> text)
    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      i--;
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-2 border-emerald-500/70 dark:border-emerald-300/70 pl-2.5 my-0.5 opacity-90"
        >
          {quoteLines.map((qLine, idx) => (
            <React.Fragment key={idx}>
              {renderInline(qLine, highlight, `q-${i}-${idx}`)}
              {idx < quoteLines.length - 1 && '\n'}
            </React.Fragment>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Normal line
    blocks.push(
      <React.Fragment key={`l-${i}`}>
        {renderInline(line, highlight, `l-${i}`)}
        {i < lines.length - 1 && '\n'}
      </React.Fragment>,
    );
  }

  return blocks;
}
