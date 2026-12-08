import { Bold, Heading2, Italic, List, ListOrdered } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';

const descriptionLimit = 5000;
const formatting = [
  { key: 'bold', label: 'Bold', Icon: Bold },
  { key: 'italic', label: 'Italic', Icon: Italic },
  { key: 'heading', label: 'Heading', Icon: Heading2 },
  { key: 'bullets', label: 'Bulleted list', Icon: List },
  { key: 'numbers', label: 'Numbered list', Icon: ListOrdered },
] as const;
type Format = typeof formatting[number]['key'];

function formatSelection(value: string, start: number, end: number, kind: Format) {
  if (kind === 'bold' || kind === 'italic') {
    const marker = kind === 'bold' ? '**' : '*';
    const selected = value.slice(start, end) || (kind === 'bold' ? 'bold text' : 'italic text');
    const alreadyFormatted = value.slice(0, start).endsWith(marker) && value.slice(end).startsWith(marker);
    if (alreadyFormatted) {
      const selectionStart = start - marker.length;
      return { value: value.slice(0, selectionStart) + selected + value.slice(end + marker.length),
        selectionStart, selectionEnd: selectionStart + selected.length };
    }
    const selectionStart = start + marker.length;
    return { value: value.slice(0, start) + marker + selected + marker + value.slice(end),
      selectionStart, selectionEnd: selectionStart + selected.length };
  }

  const lineStart = value.slice(0, start).lastIndexOf('\n') + 1;
  const lastSelectedPosition = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const followingLine = value.indexOf('\n', lastSelectedPosition);
  const lineEnd = followingLine === -1 ? value.length : followingLine;
  const lines = value.slice(lineStart, lineEnd).split('\n');
  const prefixFor = (index: number) => kind === 'heading' ? '## ' : kind === 'bullets' ? '- ' : `${index + 1}. `;
  const isFormatted = (line: string) => kind === 'heading' ? /^#{1,6}\s/.test(line)
    : kind === 'bullets' ? /^[-+*]\s/.test(line) : /^\d+\.\s/.test(line);
  const removeFormatting = lines.every(isFormatted);
  const formatted = lines.map((line, index) => {
    const text = line.replace(/^(?:#{1,6}|[-+*]|\d+\.)\s/, '');
    return removeFormatting ? text : prefixFor(index) + text;
  }).join('\n');

  const empty = lineStart === lineEnd;
  const selectionStart = empty ? lineStart + formatted.length : lineStart;
  return {
    value: value.slice(0, lineStart) + formatted + value.slice(lineEnd),
    selectionStart, selectionEnd: lineStart + formatted.length,
  };
}

export function TaskDescriptionEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<{ start: number; end: number } | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    if (!selection.current || !input.current) return;
    const { start, end } = selection.current;
    selection.current = null;
    input.current.focus();
    input.current.setSelectionRange(start, end);
  }, [value]);

  function applyFormat(kind: Format) {
    const textarea = input.current;
    if (!textarea) return;
    const next = formatSelection(value, textarea.selectionStart, textarea.selectionEnd, kind);
    if (next.value.length > descriptionLimit) {
      setError('Shorten the description before adding more formatting.');
      return;
    }
    setError('');
    selection.current = { start: next.selectionStart, end: next.selectionEnd };
    onChange(next.value);
  }

  return (
    <div className="board-field task-description-field">
      <label id={id + '-label'} htmlFor={preview ? undefined : id}>Description</label>
      <div className="task-description">
        <div className="task-description-toolbar">
          <div className="task-description-modes" role="group" aria-label="Description mode">
            <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Write</button>
            <button type="button" aria-pressed={preview} onClick={() => { setPreview(true); setError(''); }}>Preview</button>
          </div>
          {!preview && (
            <div className="task-description-tools" role="group" aria-label="Description formatting">
              {formatting.map(({ key, label, Icon }) => (
                <button key={key} type="button" aria-label={label} title={label} onClick={() => applyFormat(key)}>
                  <Icon size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
        {preview ? (
          <div className="task-description-preview" aria-label="Description preview" role="region" tabIndex={0}>
            {value.trim() ? <Markdown skipHtml disallowedElements={['img']}>{value}</Markdown> : <p className="text-app-muted">No description yet.</p>}
          </div>
        ) : (
          <textarea ref={input} id={id} className="task-description-input" placeholder="Add a description"
            aria-describedby={id + '-length'} value={value} maxLength={descriptionLimit}
            onChange={event => { setError(''); onChange(event.target.value); }} />
        )}
      </div>
      <p id={id + '-length'} className="text-right text-xs font-normal text-app-muted">{value.length} / {descriptionLimit}</p>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
    </div>
  );
}
