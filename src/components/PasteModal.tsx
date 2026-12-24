import { useEffect, useMemo, useState } from 'react';
import { detectConfigFormat } from '../lib/configModel';

interface PasteModalProps {
  open: boolean;
  onClose: () => void;
  onLoad: (rawText: string) => void;
}

export function PasteModal({ open, onClose, onLoad }: PasteModalProps) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const detectedFormat = useMemo(() => {
    if (text.trim().length === 0) return null;
    return detectConfigFormat(text);
  }, [text]);

  if (!open) return null;

  const handleSubmit = () => {
    if (text.trim().length === 0) return;
    onLoad(text);
    setText('');
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-group">
            <h3 id="paste-modal-title">Paste Project Zomboid config</h3>
            {detectedFormat && (
              <span className="detected-badge">
                Detected:{' '}
                {detectedFormat === 'sandbox-lua'
                  ? 'World Settings (_SandboxVars.lua)'
                  : 'Server Settings (.ini)'}
              </span>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <textarea
          className="modal-textarea"
          placeholder="Paste the contents of servertest_SandboxVars.lua or servertest.ini here..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />

        <div className="modal-footer">
          <span className="modal-hint">
            Format is auto-detected. Runs 100% locally in your browser.
          </span>
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={text.trim().length === 0}
              onClick={handleSubmit}
            >
              Load config
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
