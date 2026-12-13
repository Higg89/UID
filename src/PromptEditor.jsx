import React, { useId, useRef } from 'react';
import { tokenizePrompt } from './promptSyntax';

const example = '## Задача\nОбъясни {{тема}} простыми словами.\n—\n+++Format\nОпределение → пример → вопрос для самопроверки.';
const snippets = [
  ['Заголовок', '## Заголовок\n'],
  ['Переменная', '{{переменная}}'],
  ['XML-тег', '<tag></tag>'],
  ['Разделитель', '\n---\n'],
  ['MetaGlyph', '∈ ∩ ∪ ¬ → ⊕'],
  ['Формат', '+++Format'],
];

const styles = `
.prompt-editor { position: relative; display: grid; min-height: 12rem; overflow: hidden; }
.prompt-editor__overlay, .prompt-editor__input { grid-area: 1 / 1; box-sizing: border-box; width: 100%; height: 100%; min-height: 12rem; margin: 0; padding: .75rem; border: 1px solid #9ca3af; border-radius: .375rem; font: inherit; line-height: 1.5; letter-spacing: inherit; white-space: pre-wrap; overflow: auto; tab-size: 2; }
.prompt-editor__overlay { color: #1f2937; background: #fff; pointer-events: none; }
.prompt-editor__input { z-index: 1; resize: vertical; color: transparent; caret-color: #111827; background: transparent; -webkit-text-fill-color: transparent; }
.prompt-editor__input:focus { outline: 2px solid #2563eb; outline-offset: 1px; }
.prompt-editor__token--heading { color: #7c3aed; font-weight: 700; }.prompt-editor__token--operator { color: #0369a1; font-weight: 700; }.prompt-editor__token--xml { color: #b91c1c; }.prompt-editor__token--variable { color: #047857; }.prompt-editor__token--caps { color: #9d174d; font-weight: 700; }.prompt-editor__token--code { color: #92400e; }.prompt-editor__token--json-key { color: #1d4ed8; }.prompt-editor__token--json-value { color: #15803d; }.prompt-editor__token--format { color: #6d28d9; font-weight: 700; }
.prompt-editor { overflow: visible; min-width: 0; }
.prompt-editor__overlay, .form .prompt-editor__input, .prompt-editor__input { height: 12rem; padding: 12px; border: 1px solid #9ca3af; border-radius: 6px; font: inherit; font-size: 12px; line-height: 1.5; overflow-wrap: break-word; }
.form .prompt-editor__input, .prompt-editor__input { background: transparent; color: transparent; -webkit-text-fill-color: transparent; resize: none; }
.form .prompt-editor__input::placeholder, .prompt-editor__input::placeholder { color: #62675d; -webkit-text-fill-color: #62675d; opacity: 1; }
.prompt-editor__overlay span { font-weight: inherit; }
.prompt-editor__input:focus-visible { outline: 3px solid #365d1e; outline-offset: 2px; }
@media (forced-colors: active) { .prompt-editor__overlay { visibility: hidden; } .form .prompt-editor__input, .prompt-editor__input { color: CanvasText; -webkit-text-fill-color: CanvasText; background: Canvas; } }
`;

export default function PromptEditor({
  value = '', onChange, id, label = 'Prompt', description, className = '', ...props
}) {
  const generatedId = useId();
  const overlayRef = useRef(null);
  const inputRef = useRef(null);
  const inputId = id || `prompt-editor-${generatedId.replace(/:/g, '')}`;
  const descriptionId = description ? `${inputId}-description` : undefined;
  const tokens = tokenizePrompt(value);
  function insert(text) {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const next = `${value.slice(0, start)}${text}${value.slice(end)}`;
    if (props.maxLength !== undefined && next.length > props.maxLength) return;
    onChange?.(next);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + text.length, start + text.length);
    });
  }

  return (
    <div className={`prompt-editor-wrapper ${className}`}>
      <style>{styles}</style>
      <label htmlFor={inputId}>{label}</label>
      {description && <div id={descriptionId}>{description}</div>}
      <div className="prompt-toolbar" role="group" aria-label="Быстрые вставки">
        <button type="button" disabled={Boolean(value)} onClick={() => insert(example)}>Загрузить пример</button>
        {snippets.map(([name, text]) => <button type="button" key={name} onClick={() => insert(text)}>{name}</button>)}
      </div>
      <div className="prompt-editor">
        <div ref={overlayRef} className="prompt-editor__overlay" aria-hidden="true">
          {tokens.map((token, index) => (
            <span className={`prompt-editor__token--${token.type}`} key={`${index}-${token.content}`}>
              {token.content}
            </span>
          ))}
        </div>
        <textarea
          {...props}
          ref={inputRef}
          id={inputId}
          className="prompt-editor__input"
          value={value}
          onChange={(event) => onChange?.(event.target.value, event)}
          onScroll={(event) => {
            if (overlayRef.current) {
              overlayRef.current.scrollTop = event.currentTarget.scrollTop;
              overlayRef.current.scrollLeft = event.currentTarget.scrollLeft;
            }
            props.onScroll?.(event);
          }}
          aria-describedby={[props['aria-describedby'], descriptionId].filter(Boolean).join(' ') || undefined}
          spellCheck="false"
        />
      </div>
    </div>
  );
}
