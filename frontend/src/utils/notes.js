/**
 * Shared helpers for visual study notes:
 * - Backward-compatible Markdown -> HTML conversion for older notes
 * - Strict DOM allowlist sanitizer (safe http/https links, zero script/style/handlers)
 * - Clean plain-text extraction for compact card/hover previews
 */

const HTML_TAG_RE = /<(h[1-4]|p|div|ul|ol|li|strong|b|em|i|u|s|blockquote|pre|code|a|hr|br)\b/i;

const ALLOWED_CALLOUTS = new Set(['tip', 'note', 'warning', 'important']);

const ALLOWED_TAGS = new Set([
  'h2',
  'h3',
  'h4',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
  'div',
]);

const SKIP_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript']);

export function looksLikeHtml(value) {
  if (!value) return false;
  return HTML_TAG_RE.test(String(value));
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHref(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^www\./i.test(trimmed)
    ? `https://${trimmed}`
    : null;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function inlineMarkdownToHtml(raw) {
  let text = escapeHtml(raw);
  // Links [label](https://...)
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, url) => `<a href="${url}">${label}</a>`,
  );
  // Inline code
  text = text.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  return text;
}

/**
 * Converts legacy Markdown-style study notes to clean semantic HTML so
 * existing notes open visually inside the WYSIWYG editor and render uniformly.
 */
export function markdownToHtml(content) {
  if (!content || !String(content).trim()) return '';
  const lines = String(content).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr>');
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const tag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4';
      out.push(`<${tag}>${inlineMarkdownToHtml(headingMatch[2].trim())}</${tag}>`);
      i += 1;
      continue;
    }

    // Callout / Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const joined = quoteLines.join('\n');
      const tipMatch = joined.match(/^(tip|note|warning|important):\s*/i);
      if (tipMatch) {
        const variant = tipMatch[1].toLowerCase();
        const body = inlineMarkdownToHtml(joined.slice(tipMatch[0].length)).replace(/\n/g, '<br>');
        out.push(`<div data-callout="${variant}">${body}</div>`);
      } else {
        out.push(`<blockquote>${inlineMarkdownToHtml(joined).replace(/\n/g, '<br>')}</blockquote>`);
      }
      continue;
    }

    // Checklist
    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+\[[ xX]\]\s+/.test(lines[i].trim())) {
        const line = lines[i].trim();
        const checked = /^[-*]\s+\[[xX]\]/.test(line);
        const text = line.replace(/^[-*]\s+\[[ xX]\]\s+/, '');
        items.push(`<li data-checked="${checked ? 'true' : 'false'}">${inlineMarkdownToHtml(text)}</li>`);
        i += 1;
      }
      out.push(`<ul data-checklist="true">${items.join('')}</ul>`);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${inlineMarkdownToHtml(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${inlineMarkdownToHtml(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${paraLines.map((l) => inlineMarkdownToHtml(l)).join('<br>')}</p>`);
  }

  return out.join('');
}

export function normalizeNotesToHtml(content) {
  if (!content || !String(content).trim()) return '';
  return looksLikeHtml(content) ? sanitizeNotesHtml(content) : markdownToHtml(content);
}

function serializeSanitizedNode(node) {
  if (node.nodeType === 3) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== 1) return '';

  const rawTag = node.tagName.toLowerCase();
  if (SKIP_TAGS.has(rawTag)) return '';

  const inner = Array.from(node.childNodes).map(serializeSanitizedNode).join('');

  if (rawTag === 'br') return '<br>';
  if (rawTag === 'hr') return '<hr>';
  if (rawTag === 'h1') return `<h2>${inner}</h2>`;
  if (rawTag === 'b') return `<strong>${inner}</strong>`;
  if (rawTag === 'i') return `<em>${inner}</em>`;
  if (rawTag === 'strike' || rawTag === 'del') return `<s>${inner}</s>`;

  if (rawTag === 'a') {
    const safeHref = sanitizeHref(node.getAttribute('href'));
    if (!safeHref) return inner;
    return `<a href="${escapeHtml(safeHref)}">${inner}</a>`;
  }

  if (rawTag === 'div') {
    const callout = node.getAttribute('data-callout');
    if (callout && ALLOWED_CALLOUTS.has(callout.toLowerCase())) {
      return `<div data-callout="${callout.toLowerCase()}">${inner}</div>`;
    }
    return inner.trim() ? `<p>${inner}</p>` : '';
  }

  if (rawTag === 'ul') {
    const isChecklist = node.getAttribute('data-checklist') === 'true';
    return isChecklist ? `<ul data-checklist="true">${inner}</ul>` : `<ul>${inner}</ul>`;
  }

  if (rawTag === 'li') {
    const checked = node.getAttribute('data-checked');
    if (checked === 'true' || checked === 'false') {
      return `<li data-checked="${checked}">${inner}</li>`;
    }
    return `<li>${inner}</li>`;
  }

  if (rawTag === 'span') {
    // Preserve simple inline formatting pasted from other editors if safe
    const weight = node.style?.fontWeight;
    const style = node.style?.fontStyle;
    const decoration = node.style?.textDecoration || node.style?.textDecorationLine || '';
    let wrapped = inner;
    if (decoration.includes('underline')) wrapped = `<u>${wrapped}</u>`;
    if (style === 'italic') wrapped = `<em>${wrapped}</em>`;
    if (weight === 'bold' || Number(weight) >= 600) wrapped = `<strong>${wrapped}</strong>`;
    return wrapped;
  }

  if (!ALLOWED_TAGS.has(rawTag)) {
    return inner;
  }

  return `<${rawTag}>${inner}</${rawTag}>`;
}

/**
 * Sanitizes HTML produced by the WYSIWYG editor (or pasted from external apps)
 * into minimal, safe semantic HTML without inline styles or event handlers.
 */
export function sanitizeNotesHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (typeof DOMParser === 'undefined') return escapeHtml(html);

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cleaned = Array.from(doc.body.childNodes).map(serializeSanitizedNode).join('').trim();

  // Treat empty editor markup (<p></p>, <p><br></p>, <br>) as empty string
  const textCheck = doc.body.textContent?.replace(/\u00a0/g, ' ').trim() || '';
  if (!textCheck && !/<hr\b/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

/**
 * Converts HTML or legacy Markdown notes into clean plain text for compact previews.
 */
export function notesToPlainText(content) {
  if (!content) return '';
  const html = looksLikeHtml(content) ? content : markdownToHtml(content);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style').forEach((el) => el.remove());
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return String(content)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
