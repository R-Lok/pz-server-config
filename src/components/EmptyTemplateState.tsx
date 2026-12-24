import { useState, type DragEvent } from 'react';

interface EmptyTemplateStateProps {
  onPickFile: () => void;
  onOpenPaste: () => void;
  onDropFile: (file: File) => void;
}

export function EmptyTemplateState({
  onPickFile,
  onOpenPaste,
  onDropFile,
}: EmptyTemplateStateProps) {
  const [dragging, setDragging] = useState(false);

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
          <h2>No official template bundled yet</h2>
          <p>
            Default templates are synced exclusively from Valve SteamCMD (Project Zomboid Dedicated
            Server, App ID <code>380870</code>). Load your own official <code>servertest.ini</code>{' '}
            now, or run the template sync job to populate the built-in defaults.
          </p>
        </div>

        <div
          className={`dropzone${dragging ? ' dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div>Drop a Project Zomboid <code>.ini</code> file here</div>
          <div className="dropzone-actions">
            <button type="button" className="btn btn-primary" onClick={onPickFile}>
              Upload servertest.ini
            </button>
            <button type="button" className="btn" onClick={onOpenPaste}>
              Paste .ini text
            </button>
          </div>
        </div>

        <div className="info-panel">
          <h3>Where to find your official servertest.ini</h3>
          <ul>
            <li>
              Linux / Steam Deck: <code>~/Zomboid/Server/servertest.ini</code>
            </li>
            <li>
              Windows: <code>%USERPROFILE%\Zomboid\Server\servertest.ini</code>
            </li>
          </ul>
        </div>

        <div className="info-panel">
          <h3>Auto-populate the bundled official template</h3>
          <ul>
            <li>
              GitHub Actions: run the <code>Update Official PZ Template</code> workflow (
              <code>.github/workflows/update-template.yml</code>) to pull directly from Valve
              SteamCMD and open a PR.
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
