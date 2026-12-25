import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  Code2,
  Eye,
  Heading2,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  PenLine,
  Quote,
  RemoveFormatting,
  Sparkles,
  Underline,
} from 'lucide-react';
import {
  normalizeNotesToHtml,
  sanitizeHref,
  sanitizeNotesHtml,
} from '../../utils/notes';
import { RichNotes } from '../common/RichNotes';

const CHAPTER_TEMPLATE_HTML = `<h3>What You&#39;ll Learn</h3><ul><li>Core idea #1 explained simply</li><li>Practical example you can follow step by step</li></ul><div data-callout="tip">Pause the video whenever you want to review the diagram or try the example yourself.</div><h3>Quick Checklist</h3><ul data-checklist="true"><li data-checked="false">Watch the section videos in order</li><li data-checked="false">Summarize the main takeaway in your own words</li></ul>`;

const LESSON_TEMPLATE_HTML = `<h3>Key Summary</h3><p>Briefly explain the main concept covered in this video story.</p><h3>Key Points</h3><ul><li>First important takeaway</li><li>Second important takeaway</li></ul><div data-callout="tip">Highlight the most common mistake students make and how to avoid it.</div><pre><code># Optional code, formula, or syntax example
example = "Put key reference notes here"</code></pre>`;

/**
 * True visual WYSIWYG study-notes editor.
 * Clicking Bold, Heading, Bullet, Checklist, Tip, etc. immediately formats
 * the text in place — no raw **bold** or ## markdown syntax is ever inserted.
 */
export function NotesEditor({
  label = 'Study Notes',
  helperText = 'Format directly with the toolbar — bold, headings, lists, checklists, tips, and links appear immediately.',
  value = '',
  onChange,
  placeholder = 'Start typing your notes here. Select text and click Bold, Heading, or any tool above...',
  maxLength = 10000,
  rows = 8,
  templateKind = 'chapter',
}) {
  const editorRef = useRef(null);
  const lastEmittedRef = useRef(null);
  const savedRangeRef = useRef(null);

  const [mode, setMode] = useState('edit'); // 'edit' | 'preview'
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [activeFormats, setActiveFormats] = useState({});

  // Sync external value into the contentEditable only when it changed externally
  // (e.g. opening a different chapter/lesson in the modal), preserving caret while typing.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastEmittedRef.current) return;

    const normalized = normalizeNotesToHtml(value);
    if (el.innerHTML !== normalized) {
      el.innerHTML = normalized;
    }
    lastEmittedRef.current = value;
  }, [value]);

  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (sel && sel.anchorNode && editorRef.current?.contains(sel.anchorNode)) {
        refreshActiveFormats();
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const cleaned = sanitizeNotesHtml(el.innerHTML);
    const finalHtml = cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
    lastEmittedRef.current = finalHtml;
    onChange(finalHtml);
  };

  const refreshActiveFormats = () => {
    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
      });
    } catch {
      // ignore unsupported selection contexts
    }
  };

  const focusEditor = () => {
    const el = editorRef.current;
    if (el && document.activeElement !== el) {
      el.focus();
    }
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const range = savedRangeRef.current;
    if (!range) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  };

  const execCommand = (command, commandValue = null) => {
    if (mode !== 'edit') setMode('edit');
    focusEditor();
    document.execCommand(command, false, commandValue);
    emitChange();
    refreshActiveFormats();
  };

  const toggleHeading = () => {
    if (mode !== 'edit') setMode('edit');
    focusEditor();
    const current = (document.queryCommandValue('formatBlock') || '').toLowerCase();
    document.execCommand('formatBlock', false, current === 'h3' ? '<p>' : '<h3>');
    emitChange();
  };

  const insertHtmlAtCursor = (html) => {
    if (mode !== 'edit') setMode('edit');
    focusEditor();
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const toggleChecklist = () => {
    if (mode !== 'edit') setMode('edit');
    focusEditor();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : 'Task to complete';
    const lines = selectedText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const items = (lines.length ? lines : ['Task to complete'])
      .map((l) => `<li data-checked="false">${l.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</li>`)
      .join('');
    insertHtmlAtCursor(`<ul data-checklist="true">${items}</ul><p><br></p>`);
  };

  const insertCallout = () => {
    const sel = window.getSelection();
    const text =
      sel && !sel.isCollapsed ? sel.toString().trim() : 'Write a helpful study tip here.';
    insertHtmlAtCursor(
      `<div data-callout="tip">${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div><p><br></p>`,
    );
  };

  const insertQuote = () => {
    const sel = window.getSelection();
    const text = sel && !sel.isCollapsed ? sel.toString().trim() : 'Important quote or highlight.';
    insertHtmlAtCursor(
      `<blockquote>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</blockquote><p><br></p>`,
    );
  };

  const insertCodeBlock = () => {
    const sel = window.getSelection();
    const text = sel && !sel.isCollapsed ? sel.toString() : 'example = "code or formula here"';
    insertHtmlAtCursor(
      `<pre><code>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code></pre><p><br></p>`,
    );
  };

  const openLinkPopover = () => {
    saveSelection();
    setLinkUrl('https://');
    setLinkError('');
    setLinkPopoverOpen((prev) => !prev);
  };

  const applyLink = (e) => {
    e.preventDefault();
    const safe = sanitizeHref(linkUrl);
    if (!safe) {
      setLinkError('Please enter a valid https:// or http:// URL.');
      return;
    }
    if (mode !== 'edit') setMode('edit');
    focusEditor();
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      document.execCommand('createLink', false, safe);
    } else {
      insertHtmlAtCursor(`<a href="${safe}">${safe}</a>`);
    }
    setLinkPopoverOpen(false);
    setLinkUrl('');
    setLinkError('');
    emitChange();
  };

  const insertTemplate = () => {
    const tpl = templateKind === 'lesson' ? LESSON_TEMPLATE_HTML : CHAPTER_TEMPLATE_HTML;
    setMode('edit');
    requestAnimationFrame(() => {
      const el = editorRef.current;
      if (!el) return;
      const hasContent = (el.textContent || '').trim().length > 0;
      el.innerHTML = hasContent ? `${el.innerHTML}${tpl}` : tpl;
      el.focus();
      emitChange();
    });
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const html = e.clipboardData?.getData('text/html');
    const text = e.clipboardData?.getData('text/plain') || '';
    if (html) {
      const clean = sanitizeNotesHtml(html);
      document.execCommand('insertHTML', false, clean || text);
    } else {
      document.execCommand('insertText', false, text);
    }
    emitChange();
  };

  // Allow clicking the checkbox square inside a visual checklist item to toggle it
  const handleEditorClick = (e) => {
    const li = e.target.closest?.('li[data-checked]');
    if (li && editorRef.current?.contains(li)) {
      const rect = li.getBoundingClientRect();
      if (e.clientX - rect.left < 24) {
        const next = li.getAttribute('data-checked') === 'true' ? 'false' : 'true';
        li.setAttribute('data-checked', next);
        emitChange();
      }
    }
    refreshActiveFormats();
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      execCommand('bold');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      execCommand('italic');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      execCommand('underline');
    }
  };

  const tools = [
    {
      title: 'Heading',
      icon: Heading2,
      active: false,
      action: toggleHeading,
    },
    {
      title: 'Bold (Ctrl+B)',
      icon: Bold,
      active: activeFormats.bold,
      action: () => execCommand('bold'),
    },
    {
      title: 'Italic (Ctrl+I)',
      icon: Italic,
      active: activeFormats.italic,
      action: () => execCommand('italic'),
    },
    {
      title: 'Underline (Ctrl+U)',
      icon: Underline,
      active: activeFormats.underline,
      action: () => execCommand('underline'),
    },
    {
      title: 'Bullet list',
      icon: List,
      active: activeFormats.ul,
      action: () => execCommand('insertUnorderedList'),
    },
    {
      title: 'Numbered list',
      icon: ListOrdered,
      active: activeFormats.ol,
      action: () => execCommand('insertOrderedList'),
    },
    {
      title: 'Checklist',
      icon: CheckSquare,
      active: false,
      action: toggleChecklist,
    },
    {
      title: 'Tip callout',
      icon: Lightbulb,
      active: false,
      action: insertCallout,
    },
    {
      title: 'Quote',
      icon: Quote,
      active: false,
      action: insertQuote,
    },
    {
      title: 'Code block',
      icon: Code2,
      active: false,
      action: insertCodeBlock,
    },
    {
      title: 'Insert link',
      icon: Link2,
      active: linkPopoverOpen,
      action: openLinkPopover,
    },
    {
      title: 'Clear formatting',
      icon: RemoveFormatting,
      active: false,
      action: () => execCommand('removeFormat'),
    },
  ];

  const minHeightPx = Math.max(170, rows * 24);
  const remaining = maxLength - value.length;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-sm font-semibold text-slate-800">{label}</label>
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
          {[
            { id: 'edit', label: 'Edit', icon: PenLine },
            { id: 'preview', label: 'Student View', icon: Eye },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-accent-600 focus-within:ring-2 focus-within:ring-accent-500/20 transition-all">
        {/* Visual formatting toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-0.5">
            {tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.title}
                  type="button"
                  title={tool.title}
                  aria-label={tool.title}
                  onMouseDown={(e) => {
                    // Keep text selection alive when clicking toolbar buttons
                    e.preventDefault();
                  }}
                  onClick={tool.action}
                  className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                    tool.active
                      ? 'bg-navy-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-navy-900 hover:shadow-xs'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={insertTemplate}
            className="inline-flex items-center gap-1 rounded-lg border border-accent-500/30 bg-accent-50 px-2.5 py-1 text-[11px] font-bold text-accent-700 hover:bg-accent-100 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3" /> Insert Template
          </button>
        </div>

        {/* Inline link bar (avoids browser prompt popups) */}
        {linkPopoverOpen && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-accent-50/50 px-3 py-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError('');
              }}
              placeholder="https://example.com"
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-accent-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={applyLink}
              className="rounded-lg bg-accent-600 px-3 py-1 text-xs font-semibold text-white hover:bg-accent-500 cursor-pointer"
            >
              Add Link
            </button>
            <button
              type="button"
              onClick={() => {
                setLinkPopoverOpen(false);
                setLinkError('');
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            {linkError && <p className="w-full text-[11px] font-medium text-red-600">{linkError}</p>}
          </div>
        )}

        {/* Direct visual editor (kept mounted so switching to Student View never loses edits) */}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          data-placeholder={placeholder}
          onInput={emitChange}
          onBlur={emitChange}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onKeyUp={refreshActiveFormats}
          onClick={handleEditorClick}
          style={{ minHeight: `${minHeightPx}px` }}
          className={`notes-wysiwyg w-full px-4 py-3 overflow-y-auto max-h-[380px] bg-white ${
            mode === 'edit' ? '' : 'hidden'
          }`}
        />
        {mode === 'preview' && (
          <div
            style={{ minHeight: `${minHeightPx}px` }}
            className="bg-gradient-to-br from-slate-50/80 to-white px-4 py-3 overflow-y-auto max-h-[380px]"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-accent-700 mb-2">
              Student View Preview
            </p>
            {value.trim() ? (
              <RichNotes content={value} compact />
            ) : (
              <p className="text-xs italic text-slate-400">
                Nothing yet — switch to Edit and start typing directly.
              </p>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[11px] text-slate-500">
          <span>{helperText}</span>
          <span className={remaining < 300 ? 'font-semibold text-amber-700' : ''}>
            {value.length.toLocaleString()} / {maxLength.toLocaleString()}
          </span>
        </div>
      </div>
    </div>
  );
}
