import { useState, type DragEvent } from 'react';
import type { ConfigFormat } from '../lib/configModel';

interface EmptyTemplateStateProps {
  format: ConfigFormat;
  otherTabPopulated?: boolean;
  onSwitchOtherTab?: () => void;
  onPickFile: () => void;
  onOpenPaste: () => void;
  onDropFile: (file: File) => void;
}

export function EmptyTemplateState({
  format,
  otherTabPopulated = false,
  onSwitchOtherTab,
  onPickFile,
  onOpenPaste,
  onDropFile,
}: EmptyTemplateStateProps) {
  const [dragging, setDragging] = useState(false);

  const isSandbox = format === 'sandbox-lua';
  const fileName = isSandbox ? 'servertest_SandboxVars.lua' : 'servertest.ini';
  const otherLabel = isSandbox ? 'Server Settings (.ini)' : 'World Settings (_SandboxVars.lua)';

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onDropFile(file);
    }
  };

  return (
    <main className="empty-shell">
      <section className="empty-card">
        <div>
          <h2>No official {fileName} template bundled yet</h2>
          <p>
            Default templates are synced exclusively from Valve SteamCMD (Project Zomboid Dedicated
            Server, App ID <code>380870</code>). Load your own official <code>{fileName}</code> now,
            or run the template sync workflow to populate the built-in defaults.
          </p>
        </div>

        <div
          className={`dropzone${dragging ? ' dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div>
            Drop a Project Zomboid <code>_SandboxVars.lua</code> or <code>.ini</code> file here
          </div>
          <div className="dropzone-actions">
            <button type="button" className="btn btn-primary" onClick={onPickFile}>
              Upload {fileName}
            </button>
            <button type="button" className="btn" onClick={onOpenPaste}>
              Paste config text
            </button>
            {otherTabPopulated && onSwitchOtherTab && (
              <button type="button" className="btn btn-ghost" onClick={onSwitchOtherTab}>
                Open {otherLabel}
              </button>
            )}
          </div>
        </div>

        <div className="info-panel">
          <h3>Where to find your official {fileName}</h3>
          <ul>
            <li>
              Linux / Steam Deck: <code>~/Zomboid/Server/{fileName}</code>
            </li>
            <li>
              Windows: <code>%USERPROFILE%\Zomboid\Server\{fileName}</code>
            </li>
          </ul>
        </div>

        <div className="info-panel">
          <h3>Auto-populate bundled official templates</h3>
          <ul>
            <li>
              GitHub Actions: run the <code>Update Official PZ Template</code> workflow (
              <code>.github/workflows/update-template.yml</code>) to pull both{' '}
              <code>servertest_SandboxVars.lua</code> and <code>servertest.ini</code> directly from
              Valve SteamCMD and open a PR.
            </li>
            <li>
              Local Linux host with 32-bit SteamCMD support:{' '}
              <code>./scripts/fetch-official-template.sh</code>
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
