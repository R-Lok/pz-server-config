import { useState } from 'react';
import { generateOptionValue, type OptionSpec } from '../lib/configModel';

interface OptionCardProps {
  spec: OptionSpec;
  categoryLabel?: string;
  value: string;
  isModified: boolean;
  error: string | null;
  showCategoryBadge: boolean;
  onChange: (id: string, nextValue: string) => void;
  onReset: (id: string) => void;
}

export function OptionCard({
  spec,
  categoryLabel,
  value,
  isModified,
  error,
  showCategoryBadge,
  onChange,
  onReset,
}: OptionCardProps) {
  const [revealSecret, setRevealSecret] = useState(false);
  const [newListItem, setNewListItem] = useState('');

  const cardClass = [
    'option-card',
    error ? 'invalid' : isModified ? 'modified' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderBounds = () => {
    if (spec.min === undefined && spec.max === undefined) {
      return null;
    }
    const parts: string[] = [];
    if (spec.min !== undefined) parts.push(`min ${spec.min}`);
    if (spec.max !== undefined) parts.push(`max ${spec.max}`);
    return <span className="badge badge-bounds">{parts.join(' / ')}</span>;
  };

  const handleGenerate = () => {
    if (!spec.generatable || spec.readOnly) return;
    onChange(spec.id, generateOptionValue(spec.generatable));
  };

  const renderControl = () => {
    if (spec.readOnly) {
      return (
        <input
          type="text"
          className="text-input num-input"
          aria-label={spec.id}
          value={value}
          readOnly
          disabled
        />
      );
    }

    if (spec.kind === 'boolean') {
      const checked = value === 'true';
      return (
        <label className="toggle-wrap">
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={spec.label}
            className="toggle-btn"
            onClick={() => onChange(spec.id, checked ? 'false' : 'true')}
          >
            <span className="toggle-thumb" />
          </button>
          <span className="toggle-label">{checked ? 'true' : 'false'}</span>
        </label>
      );
    }

    if (spec.kind === 'enum' && spec.choices) {
      const hasCurrent = spec.choices.some((c) => c.value === value);
      return (
        <select
          className="select-input"
          aria-label={spec.label}
          value={value}
          onChange={(e) => onChange(spec.id, e.target.value)}
        >
          {!hasCurrent && (
            <option value={value}>{value} (current custom value)</option>
          )}
          {spec.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.value} - {choice.label}
            </option>
          ))}
        </select>
      );
    }

    if (spec.kind === 'password') {
      return (
        <>
          <input
            type={revealSecret ? 'text' : 'password'}
            className="text-input"
            aria-label={spec.label}
            value={value}
            autoComplete="off"
            spellCheck={false}
            placeholder="(empty)"
            onChange={(e) => onChange(spec.id, e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setRevealSecret((v) => !v)}
          >
            {revealSecret ? 'Hide' : 'Show'}
          </button>
        </>
      );
    }

    if (spec.kind === 'list' && spec.separator) {
      const sep = spec.separator;
      const items = value
        .split(sep)
        .map((part) => part.trim())
        .filter((part) => part.length > 0);

      const addItem = () => {
        const trimmed = newListItem.trim();
        if (!trimmed) return;
        const next = [...items, trimmed].join(sep);
        onChange(spec.id, next);
        setNewListItem('');
      };

      const removeItem = (idx: number) => {
        const next = items.filter((_, i) => i !== idx).join(sep);
        onChange(spec.id, next);
      };

      return (
        <div className="list-control">
          {items.length > 0 && (
            <div className="chip-list">
              {items.map((item, idx) => (
                <span className="chip" key={`${item}-${idx}`}>
                  <span>{item}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() => removeItem(idx)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="control-row">
            <input
              type="text"
              className="text-input"
              aria-label={`Add item to ${spec.label}`}
              placeholder={`Add entry (separator: "${sep}")`}
              value={newListItem}
              onChange={(e) => setNewListItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem();
                }
              }}
            />
            <button type="button" className="btn btn-sm" onClick={addItem}>
              + Add
            </button>
          </div>
          <input
            type="text"
            className="text-input"
            aria-label={`${spec.label} raw value`}
            value={value}
            spellCheck={false}
            placeholder={`Raw "${sep}"-separated list`}
            onChange={(e) => onChange(spec.id, e.target.value)}
          />
        </div>
      );
    }

    if (spec.kind === 'integer' || spec.kind === 'float') {
      return (
        <>
          <input
            type="text"
            inputMode={spec.kind === 'integer' ? 'numeric' : 'decimal'}
            className="text-input num-input"
            aria-label={spec.label}
            value={value}
            spellCheck={false}
            onChange={(e) => onChange(spec.id, e.target.value)}
          />
          {spec.generatable && (
            <button type="button" className="btn btn-sm" onClick={handleGenerate}>
              Generate
            </button>
          )}
        </>
      );
    }

    return (
      <>
        <input
          type="text"
          className="text-input"
          aria-label={spec.label}
          value={value}
          spellCheck={false}
          placeholder="(empty)"
          onChange={(e) => onChange(spec.id, e.target.value)}
        />
        {spec.generatable && (
          <button type="button" className="btn btn-sm" onClick={handleGenerate}>
            Generate
          </button>
        )}
      </>
    );
  };

  const showKeyPill = spec.label !== spec.id;

  return (
    <article className={cardClass}>
      <div className="option-top">
        <div className="option-title-group">
          {showKeyPill ? (
            <>
              <span className="option-label">{spec.label}</span>
              <code className="option-id-pill">{spec.id}</code>
            </>
          ) : (
            <span className="option-key">{spec.id}</span>
          )}
          {showCategoryBadge && categoryLabel && (
            <span className="badge badge-cat">{categoryLabel}</span>
          )}
          {renderBounds()}
          {spec.readOnly && <span className="badge badge-cat">Read-only</span>}
          {isModified && !spec.readOnly && <span className="badge badge-mod">Modified</span>}
        </div>
        {isModified && !spec.readOnly && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onReset(spec.id)}
            title={`Reset to default (${spec.defaultValue || 'empty'})`}
          >
            Reset
          </button>
        )}
      </div>

      {spec.description && <p className="option-desc">{spec.description}</p>}

      <div className="control-row">{renderControl()}</div>

      {error && <p className="error-text" role="alert">{error}</p>}
    </article>
  );
}
