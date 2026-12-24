import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  findProfileByName,
  normalizeProfileName,
  type SavedConfigProfile,
} from '../lib/savedConfigs';

interface SavedConfigsModalProps {
  open: boolean;
  profiles: readonly SavedConfigProfile[];
  activeProfileId: string | null;
  activeProfileDirty: boolean;
  currentSandboxOverrideCount: number;
  currentIniOverrideCount: number;
  currentServerName: string;
  onClose: () => void;
  onSave: (name: string) => { ok: true } | { ok: false; error: string };
  onLoad: (profile: SavedConfigProfile) => void;
  onRename: (id: string, nextName: string) => { ok: true } | { ok: false; error: string };
  onDelete: (id: string) => { ok: true } | { ok: false; error: string };
}

type RowActionState =
  | { kind: 'idle' }
  | { kind: 'renaming'; id: string; draft: string; error: string | null }
  | { kind: 'confirming-delete'; id: string };

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatCurrentSummary(
  sandboxCount: number,
  iniCount: number,
  serverName: string
): string {
  const effectiveName = serverName.trim() || 'servertest';
  if (sandboxCount === 0 && iniCount === 0) {
    return `Saving defaults only, filename "${effectiveName}"`;
  }
  return `Saving ${pluralize(sandboxCount, 'world override', 'world overrides')}, ${pluralize(iniCount, 'server override', 'server overrides')}, filename "${effectiveName}"`;
}

function formatProfileCounts(profile: SavedConfigProfile): string {
  const sandboxCount = Object.keys(profile.sandboxOverrides).length;
  const iniCount = Object.keys(profile.iniOverrides).length;
  if (sandboxCount === 0 && iniCount === 0) {
    return 'Defaults only';
  }
  return `${sandboxCount} world · ${iniCount} server`;
}

function formatUpdatedAt(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) {
    return '';
  }
  const diffMs = Date.now() - ts;
  if (diffMs >= 0 && diffMs < 60_000) {
    return 'Just now';
  }
  if (diffMs >= 0 && diffMs < 3_600_000) {
    return `${Math.floor(diffMs / 60_000)}m ago`;
  }
  if (diffMs >= 0 && diffMs < 86_400_000) {
    return `${Math.floor(diffMs / 3_600_000)}h ago`;
  }
  const date = new Date(ts);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }),
  }).format(date);
}

export function SavedConfigsModal({
  open,
  profiles,
  activeProfileId,
  activeProfileDirty,
  currentSandboxOverrideCount,
  currentIniOverrideCount,
  currentServerName,
  onClose,
  onSave,
  onLoad,
  onRename,
  onDelete,
}: SavedConfigsModalProps) {
  const [nameInput, setNameInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [rowAction, setRowAction] = useState<RowActionState>({ kind: 'idle' });
  const wasOpenRef = useRef(false);

  const activeProfile = useMemo(
    () => (activeProfileId ? profiles.find((p) => p.id === activeProfileId) ?? null : null),
    [activeProfileId, profiles]
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setNameInput(activeProfile ? activeProfile.name : '');
      setFormError(null);
      setRowAction({ kind: 'idle' });
    }
    wasOpenRef.current = open;
  }, [open, activeProfile]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (rowAction.kind !== 'idle') {
          setRowAction({ kind: 'idle' });
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, rowAction.kind]);

  const matchingProfile = useMemo(
    () => findProfileByName(profiles, nameInput),
    [profiles, nameInput]
  );

  if (!open) {
    return null;
  }

  const handleSaveSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalized = normalizeProfileName(nameInput);
    if (normalized.length === 0) {
      setFormError('Enter a name for this config.');
      return;
    }
    const result = onSave(normalized);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setNameInput(normalized);
    setFormError(null);
  };

  const handleRenameSubmit = (e: FormEvent<HTMLFormElement>, profile: SavedConfigProfile) => {
    e.preventDefault();
    if (rowAction.kind !== 'renaming' || rowAction.id !== profile.id) {
      return;
    }
    const result = onRename(profile.id, rowAction.draft);
    if (!result.ok) {
      setRowAction({ ...rowAction, error: result.error });
      return;
    }
    if (normalizeProfileName(nameInput).toLowerCase() === profile.name.toLowerCase()) {
      setNameInput(normalizeProfileName(rowAction.draft));
    }
    setRowAction({ kind: 'idle' });
  };

  const handleDeleteConfirm = (id: string) => {
    const result = onDelete(id);
    if (!result.ok) {
      setFormError(result.error);
    } else {
      setFormError(null);
    }
    setRowAction({ kind: 'idle' });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-configs-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal-card saved-modal-card">
        <div className="modal-header">
          <div className="saved-modal-heading">
            <h3 id="saved-configs-modal-title">Saved Configs</h3>
            <p className="modal-hint">Stored locally in this browser&apos;s localStorage.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="saved-form" onSubmit={handleSaveSubmit} noValidate>
          <label className="saved-form-label" htmlFor="saved-config-name-input">
            Config name
          </label>
          <div className="saved-form-row">
            <input
              id="saved-config-name-input"
              type="text"
              className="text-input saved-name-input"
              placeholder="e.g. Chill Coop, Hardcore Sprinters"
              maxLength={80}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              autoFocus
            />
            <button type="submit" className="btn btn-primary saved-submit-btn">
              {matchingProfile ? `Update "${matchingProfile.name}"` : 'Save config'}
            </button>
          </div>
          <p className="saved-summary-line">
            {formatCurrentSummary(
              currentSandboxOverrideCount,
              currentIniOverrideCount,
              currentServerName
            )}
          </p>
          {formError && (
            <p className="error-text" role="alert">
              {formError}
            </p>
          )}
        </form>

        <div className="saved-list-section">
          <div className="saved-list-header">
            <span>Saved profiles</span>
            <span className="pill-count">{profiles.length}</span>
          </div>

          {profiles.length === 0 ? (
            <div className="saved-empty">
              No saved configs yet. Name and save your current setup above.
            </div>
          ) : (
            <ul className="saved-list">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfileId;
                const isRenaming = rowAction.kind === 'renaming' && rowAction.id === profile.id;
                const isConfirmingDelete =
                  rowAction.kind === 'confirming-delete' && rowAction.id === profile.id;

                return (
                  <li
                    key={profile.id}
                    className={`saved-item${isActive ? ' active' : ''}`}
                  >
                    {isRenaming ? (
                      <form
                        className="saved-rename-form"
                        onSubmit={(e) => handleRenameSubmit(e, profile)}
                      >
                        <div className="saved-rename-row">
                          <input
                            type="text"
                            className="text-input saved-rename-input"
                            aria-label={`Rename ${profile.name}`}
                            maxLength={80}
                            value={rowAction.draft}
                            onChange={(e) =>
                              setRowAction({
                                ...rowAction,
                                draft: e.target.value,
                                error: null,
                              })
                            }
                            autoFocus
                          />
                          <button type="submit" className="btn btn-primary btn-sm">
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setRowAction({ kind: 'idle' })}
                          >
                            Cancel
                          </button>
                        </div>
                        {rowAction.error && (
                          <p className="error-text" role="alert">
                            {rowAction.error}
                          </p>
                        )}
                      </form>
                    ) : (
                      <>
                        <div className="saved-item-main">
                          <div className="saved-item-title-row">
                            <span className="saved-item-name">{profile.name}</span>
                            {isActive && <span className="badge badge-active">Active</span>}
                            {isActive && activeProfileDirty && (
                              <span className="badge badge-mod">Unsaved</span>
                            )}
                          </div>
                          <div className="saved-item-meta">
                            <span>{formatProfileCounts(profile)}</span>
                            <span aria-hidden="true">·</span>
                            <code className="saved-meta-file">{profile.serverName}</code>
                            <span aria-hidden="true">·</span>
                            <time
                              dateTime={profile.updatedAt}
                              title={new Date(profile.updatedAt).toLocaleString()}
                            >
                              {formatUpdatedAt(profile.updatedAt)}
                            </time>
                          </div>
                        </div>

                        <div className="saved-item-actions">
                          {isConfirmingDelete ? (
                            <>
                              <span className="saved-delete-prompt">Delete?</span>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDeleteConfirm(profile.id)}
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setRowAction({ kind: 'idle' })}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => onLoad(profile)}
                              >
                                Load
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  setRowAction({
                                    kind: 'renaming',
                                    id: profile.id,
                                    draft: profile.name,
                                    error: null,
                                  })
                                }
                              >
                                Rename
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm saved-delete-btn"
                                onClick={() =>
                                  setRowAction({
                                    kind: 'confirming-delete',
                                    id: profile.id,
                                  })
                                }
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
