import { useEffect, useMemo, useRef, useState } from 'react';
import { classifyPreviewLines, type ConfigFormat } from '../lib/configModel';

interface OutputPaneProps {
  format: ConfigFormat;
  serverName: string;
  onServerNameChange: (name: string) => void;
  includeComments: boolean;
  onIncludeCommentsChange: (include: boolean) => void;
  serialized: string;
  modifiedIds: ReadonlySet<string>;
  errorCount: number;
}

function copyWithTextarea(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } finally {
    document.body.removeChild(textarea);
  }
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return copyWithTextarea(text);
    }
  }

  return copyWithTextarea(text);
}

function safeFileBase(name: string): string {
  const cleaned = name
    .trim()
    .replace(/_SandboxVars\.lua$/i, '')
    .replace(/\.(?:lua|ini)$/i, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_');
  return cleaned || 'servertest';
}

export function OutputPane({
  format,
  serverName,
  onServerNameChange,
  includeComments,
  onIncludeCommentsChange,
  serialized,
  modifiedIds,
  errorCount,
}: OutputPaneProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const fileSuffix = format === 'sandbox-lua' ? '_SandboxVars.lua' : '.ini';
  const fileName = `${safeFileBase(serverName)}${fileSuffix}`;

  const handleCopy = async () => {
    const ok = await copyText(serialized);
    setCopyStatus(ok ? 'copied' : 'failed');
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([serialized], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const previewLines = useMemo(
    () => classifyPreviewLines(format, serialized, modifiedIds),
    [format, serialized, modifiedIds]
  );

  const outputAriaLabel =
    format === 'sandbox-lua' ? 'Generated SandboxVars Lua output' : 'Generated INI output';
  const previewAriaLabel =
    format === 'sandbox-lua' ? 'SandboxVars Lua file preview' : 'INI file preview';

  return (
    <aside className="output-pane" aria-label={outputAriaLabel}>
      <div className="output-header">
        <div className="filename-row">
          <label htmlFor="server-name-input">Filename</label>
          <div className="filename-input-wrap">
            <input
              id="server-name-input"
              type="text"
              value={serverName}
              spellCheck={false}
              onChange={(e) => onServerNameChange(e.target.value)}
            />
            <span className="filename-ext">{fileSuffix}</span>
          </div>
        </div>

        <div className="output-options">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={includeComments}
              onChange={(e) => onIncludeCommentsChange(e.target.checked)}
            />
            Include comments
          </label>

          <div className="output-stats">
            <span className={modifiedIds.size > 0 ? 'stat-mod' : ''}>
              {modifiedIds.size} modified
            </span>
            {errorCount > 0 && (
              <span className="stat-err">{errorCount} invalid</span>
            )}
          </div>
        </div>

        <div className="output-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCopy}
            disabled={serialized.length === 0}
          >
            {copyStatus === 'copied'
              ? 'Copied'
              : copyStatus === 'failed'
                ? 'Copy failed'
                : 'Copy config'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleDownload}
            disabled={serialized.length === 0}
          >
            Download {fileName}
          </button>
        </div>
      </div>

      <pre className="preview-box" aria-label={previewAriaLabel}>
        {previewLines.map((entry, idx) => {
          const cls = [
            'preview-line',
            entry.isComment ? 'comment' : '',
            entry.isModified ? 'modified' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <span className={cls} key={idx}>
              {entry.line || ' '}
            </span>
          );
        })}
      </pre>
    </aside>
  );
}
