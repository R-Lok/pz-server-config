import { useEffect, useState } from 'react';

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
          <h3 id="paste-modal-title">Paste servertest.ini</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <textarea
          className="modal-textarea"
          placeholder="Paste the contents of your Project Zomboid server .ini file here..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />

        <div className="modal-footer">
          <span className="modal-hint">
            Runs 100% locally in your browser. Nothing is uploaded.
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
              Load .ini
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
