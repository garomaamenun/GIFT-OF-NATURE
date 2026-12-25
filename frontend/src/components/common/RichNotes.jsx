import { Fragment } from 'react';
import { AlertTriangle, CheckSquare, Info, Lightbulb, Quote, Square } from 'lucide-react';
import { normalizeNotesToHtml, notesToPlainText, sanitizeHref } from '../../utils/notes';

const CALLOUT_STYLES = {
  tip: {
    box: 'border-accent-500/40 bg-accent-50 text-teal-950',
    icon: Lightbulb,
    iconClass: 'text-accent-700',
    label: 'Key Tip',
    labelClass: 'text-accent-700',
  },
  note: {
    box: 'border-navy-200 bg-navy-50 text-navy-950',
    icon: Info,
    iconClass: 'text-navy-700',
    label: 'Note',
    labelClass: 'text-navy-700',
  },
  warning: {
    box: 'border-amber-300 bg-amber-50 text-amber-950',
    icon: AlertTriangle,
    iconClass: 'text-amber-700',
    label: 'Watch Out',
    labelClass: 'text-amber-700',
  },
  important: {
    box: 'border-indigo-200 bg-indigo-50 text-indigo-950',
    icon: Info,
    iconClass: 'text-indigo-700',
    label: 'Important',
    labelClass: 'text-indigo-700',
  },
};

function renderDomNodes(nodes, keyPrefix, compact, parentCtx = {}) {
  return Array.from(nodes).map((node, idx) =>
    renderDomNode(node, `${keyPrefix}-${idx}`, compact, parentCtx),
  );
}

function renderDomNode(node, key, compact, parentCtx = {}) {
  if (node.nodeType === 3) {
    return node.textContent;
  }
  if (node.nodeType !== 1) return null;

  const tag = node.tagName.toLowerCase();
  const children = () => renderDomNodes(node.childNodes, key, compact, parentCtx);

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} className="border-slate-200 my-2" />;
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-bold text-slate-900">
          {children()}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic text-slate-800">
          {children()}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children()}
        </u>
      );
    case 's':
    case 'strike':
    case 'del':
      return (
        <s key={key} className="line-through text-slate-500">
          {children()}
        </s>
      );
    case 'code':
      if (parentCtx.inPre) {
        return <code key={key}>{children()}</code>;
      }
      return (
        <code
          key={key}
          className="rounded-md bg-navy-50 border border-navy-100 px-1.5 py-0.5 text-[0.85em] font-mono text-navy-900"
        >
          {children()}
        </code>
      );
    case 'a': {
      const safeHref = sanitizeHref(node.getAttribute('href'));
      if (!safeHref) return <Fragment key={key}>{children()}</Fragment>;
      return (
        <a
          key={key}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-accent-700 underline decoration-accent-500/50 underline-offset-2 hover:text-accent-600"
        >
          {children()}
        </a>
      );
    }
    case 'h1':
    case 'h2':
      return (
        <h3
          key={key}
          className={`${compact ? 'text-sm' : 'text-lg'} font-extrabold text-navy-950 pt-1`}
        >
          {children()}
        </h3>
      );
    case 'h3':
      return (
        <h4
          key={key}
          className={`${
            compact ? 'text-[13px]' : 'text-base'
          } font-bold text-navy-900 flex items-center gap-2 pt-1`}
        >
          <span className="h-3.5 w-1 rounded-full bg-accent-600 shrink-0" />
          <span>{children()}</span>
        </h4>
      );
    case 'h4':
      return (
        <h5
          key={key}
          className="text-xs font-bold uppercase tracking-wider text-accent-700 pt-0.5"
        >
          {children()}
        </h5>
      );
    case 'p':
      return (
        <p key={key} className="whitespace-pre-line">
          {children()}
        </p>
      );
    case 'ul': {
      const isChecklist = node.getAttribute('data-checklist') === 'true';
      const liNodes = Array.from(node.childNodes).filter(
        (c) => c.nodeType === 1 && c.tagName.toLowerCase() === 'li',
      );
      if (isChecklist) {
        return (
          <ul key={key} className="space-y-1.5 pl-0.5">
            {liNodes.map((li, iIdx) => {
              const checked = li.getAttribute('data-checked') === 'true';
              return (
                <li key={`${key}-cl-${iIdx}`} className="flex items-start gap-2">
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-accent-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span className={checked ? 'text-slate-500 line-through' : 'text-slate-700'}>
                    {renderDomNodes(li.childNodes, `${key}-cl-${iIdx}`, compact)}
                  </span>
                </li>
              );
            })}
          </ul>
        );
      }
      return (
        <ul key={key} className="space-y-1.5 pl-1">
          {liNodes.map((li, iIdx) => (
            <li key={`${key}-ul-${iIdx}`} className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-accent-600 shrink-0" />
              <span className="flex-1">
                {renderDomNodes(li.childNodes, `${key}-ul-${iIdx}`, compact)}
              </span>
            </li>
          ))}
        </ul>
      );
    }
    case 'ol': {
      const liNodes = Array.from(node.childNodes).filter(
        (c) => c.nodeType === 1 && c.tagName.toLowerCase() === 'li',
      );
      return (
        <ol key={key} className="space-y-1.5 pl-1">
          {liNodes.map((li, iIdx) => (
            <li key={`${key}-ol-${iIdx}`} className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-navy-50 text-[11px] font-bold text-navy-800 shrink-0">
                {iIdx + 1}
              </span>
              <span className="flex-1">
                {renderDomNodes(li.childNodes, `${key}-ol-${iIdx}`, compact)}
              </span>
            </li>
          ))}
        </ol>
      );
    }
    case 'li':
      return <Fragment key={key}>{children()}</Fragment>;
    case 'div': {
      const callout = node.getAttribute('data-callout')?.toLowerCase();
      if (callout && CALLOUT_STYLES[callout]) {
        const style = CALLOUT_STYLES[callout];
        const Icon = style.icon;
        return (
          <div
            key={key}
            className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 ${style.box}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconClass}`} />
            <div className="min-w-0 flex-1">
              <p
                className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${style.labelClass}`}
              >
                {style.label}
              </p>
              <div className="whitespace-pre-line text-[0.95em]">{children()}</div>
            </div>
          </div>
        );
      }
      return <div key={key}>{children()}</div>;
    }
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="rounded-r-xl border-l-4 border-accent-500 bg-slate-50 px-3.5 py-2.5 text-slate-700 italic flex items-start gap-2"
        >
          <Quote className="w-3.5 h-3.5 text-accent-600 shrink-0 mt-1" />
          <div className="whitespace-pre-line flex-1">{children()}</div>
        </blockquote>
      );
    case 'pre':
      return (
        <div key={key} className="rounded-xl overflow-hidden border border-slate-800 bg-navy-950">
          <pre className="p-3 overflow-x-auto text-xs font-mono text-slate-100 leading-relaxed whitespace-pre-wrap">
            {renderDomNodes(node.childNodes, key, compact, { inPre: true })}
          </pre>
        </div>
      );
    default:
      return <Fragment key={key}>{children()}</Fragment>;
  }
}

/**
 * Safely renders rich study notes (sanitized HTML or legacy Markdown) as React elements
 * with zero dangerouslySetInnerHTML.
 */
export function RichNotes({ content, className = '', compact = false }) {
  const safeHtml = normalizeNotesToHtml(content);
  if (!safeHtml) return null;

  const doc =
    typeof DOMParser !== 'undefined' ? new DOMParser().parseFromString(safeHtml, 'text/html') : null;
  if (!doc) return null;

  const spacing = compact ? 'space-y-2 text-[13px]' : 'space-y-3 text-sm sm:text-[15px]';

  return (
    <div className={`${spacing} text-slate-700 leading-relaxed ${className}`}>
      {renderDomNodes(doc.body.childNodes, 'rn', compact)}
    </div>
  );
}

/**
 * Extracts clean plain text for compact single-line or two-line previews.
 */
export function stripMarkdownPreview(content) {
  return notesToPlainText(content);
}
