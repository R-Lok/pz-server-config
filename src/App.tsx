import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { EmptyTemplateState } from './components/EmptyTemplateState';
import { OptionCard } from './components/OptionCard';
import { OutputPane } from './components/OutputPane';
import { PasteModal } from './components/PasteModal';
import bundledIniRaw from './data/servertest.ini?raw';
import templateMeta from './data/template-meta.json';
import {
  createInitialValues,
  mergeImportedIni,
  parseIni,
  serializeIni,
  validateOption,
  type IniDocument,
} from './lib/iniModel';
import { CATEGORIES, type CategoryId } from './lib/optionMeta';

interface PendingFullLoad {
  raw: string;
  label: string;
  unknownCount: number;
}

function initialSourceLabel(): string {
  if (templateMeta.status === 'populated' && templateMeta.buildId) {
    return `Official SteamCMD · ${templateMeta.branch} · build ${templateMeta.buildId}`;
  }
  return 'Official template unpopulated';
}

export default function App() {
  const initialDoc = useMemo(() => parseIni(bundledIniRaw), []);

  const [doc, setDoc] = useState<IniDocument>(initialDoc);
  const [values, setValues] = useState<Record<string, string>>(() => createInitialValues(initialDoc));
  const [sourceLabel, setSourceLabel] = useState<string>(() => initialSourceLabel());
  const [serverName, setServerName] = useState('servertest');
  const [includeComments, setIncludeComments] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [onlyModified, setOnlyModified] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingFullLoad, setPendingFullLoad] = useState<PendingFullLoad | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const modifiedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const opt of doc.options) {
      const current = Object.prototype.hasOwnProperty.call(values, opt.key)
        ? values[opt.key]
        : opt.defaultValue;
      if (current !== opt.defaultValue) {
        set.add(opt.key);
      }
    }
    return set;
  }, [doc, values]);

  const errorsByKey = useMemo(() => {
    const errors: Record<string, string> = {};
    for (const opt of doc.options) {
      const current = Object.prototype.hasOwnProperty.call(values, opt.key)
        ? values[opt.key]
        : opt.defaultValue;
      const err = validateOption(opt, current);
      if (err) {
        errors[opt.key] = err;
      }
    }
    return errors;
  }, [doc, values]);

  const categoryStats = useMemo(() => {
    const stats: Record<CategoryId, { total: number; modified: number }> = {
      general: { total: 0, modified: 0 },
      pvp: { total: 0, modified: 0 },
      safehouse: { total: 0, modified: 0 },
      chat: { total: 0, modified: 0 },
      mods: { total: 0, modified: 0 },
      network: { total: 0, modified: 0 },
      backups: { total: 0, modified: 0 },
      anticheat: { total: 0, modified: 0 },
      integrations: { total: 0, modified: 0 },
      other: { total: 0, modified: 0 },
    };
    for (const opt of doc.options) {
      stats[opt.category].total += 1;
      if (modifiedKeys.has(opt.key)) {
        stats[opt.category].modified += 1;
      }
    }
    return stats;
  }, [doc, modifiedKeys]);

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return doc.options.filter((opt) => {
      if (activeCategory !== 'all' && opt.category !== activeCategory) {
        return false;
      }
      if (onlyModified && !modifiedKeys.has(opt.key)) {
        return false;
      }
      if (query.length > 0) {
        const currentVal = (values[opt.key] ?? opt.defaultValue).toLowerCase();
        return (
          opt.key.toLowerCase().includes(query) ||
          opt.description.toLowerCase().includes(query) ||
          currentVal.includes(query)
        );
      }
      return true;
    });
  }, [doc, activeCategory, onlyModified, modifiedKeys, search, values]);

  const serializedOutput = useMemo(
    () => serializeIni(doc, values, { includeComments }),
    [doc, values, includeComments]
  );

  const errorCount = Object.keys(errorsByKey).length;
  const isPopulated = doc.options.length > 0;

  const handleValueChange = (key: string, nextValue: string) => {
    setValues((prev) => ({ ...prev, [key]: nextValue }));
  };

  const handleResetOption = (key: string) => {
    const spec = doc.specsByKey[key];
    if (!spec) return;
    setValues((prev) => ({ ...prev, [key]: spec.defaultValue }));
  };

  const handleResetAll = () => {
    setValues(createInitialValues(doc));
    setNotice('Reset all options to loaded defaults.');
    setPendingFullLoad(null);
  };

  const loadRawAsDocument = (raw: string, label: string, suggestedName?: string) => {
    const parsed = parseIni(raw);
    if (parsed.options.length === 0) {
      setNotice('No valid Key=Value entries were found in the imported text.');
      return;
    }
    setDoc(parsed);
    setValues(createInitialValues(parsed));
    setSourceLabel(label);
    setActiveCategory('all');
    setOnlyModified(false);
    setSearch('');
    setPendingFullLoad(null);
    if (suggestedName) {
      setServerName(suggestedName);
    }
    setNotice(`Loaded ${parsed.options.length} options from ${label}.`);
  };

  const handleImportRaw = (raw: string, label: string, suggestedName?: string) => {
    if (doc.options.length === 0) {
      loadRawAsDocument(raw, label, suggestedName);
      return;
    }

    const merged = mergeImportedIni(doc, raw);
    if (merged.updatedCount === 0 && merged.unknownEntries.length > 0) {
      loadRawAsDocument(raw, label, suggestedName);
      return;
    }

    if (merged.updatedCount === 0 && merged.unknownEntries.length === 0) {
      setNotice('No valid Key=Value entries were found in the imported file.');
      return;
    }

    setValues(merged.values);
    if (suggestedName) {
      setServerName(suggestedName);
    }

    if (merged.unknownEntries.length > 0) {
      setNotice(
        `Applied ${merged.updatedCount} matching keys from ${label}. ${merged.unknownEntries.length} key(s) were not in the current template.`
      );
      setPendingFullLoad({ raw, label, unknownCount: merged.unknownEntries.length });
    } else {
      setNotice(`Applied ${merged.updatedCount} matching keys from ${label}.`);
      setPendingFullLoad(null);
    }
  };

  const handleFileObject = (file: File) => {
    const baseName = file.name.replace(/\.ini$/i, '').trim() || undefined;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleImportRaw(content, file.name, baseName);
    };
    reader.readAsText(file);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileObject(file);
    }
    e.target.value = '';
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const activeCategoryDef =
    activeCategory === 'all' ? null : CATEGORIES.find((c) => c.id === activeCategory) ?? null;

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".ini,.txt,text/plain"
        hidden
        onChange={handleFileInputChange}
      />

      <header className="topbar">
        <div className="topbar-brand">
          <div className="brand-mark" aria-hidden="true">PZ</div>
          <h1 className="brand-title">Project Zomboid Server Config</h1>
          <span className={`source-badge${isPopulated ? '' : ' unpopulated'}`}>
            <span className="dot" aria-hidden="true" />
            {sourceLabel}
          </span>
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn" onClick={openFilePicker}>
            Import .ini
          </button>
          <button type="button" className="btn" onClick={() => setPasteOpen(true)}>
            Paste .ini
          </button>
          {modifiedKeys.size > 0 && (
            <button type="button" className="btn btn-amber" onClick={handleResetAll}>
              Reset all ({modifiedKeys.size})
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div className="notice-bar" role="status">
          <span>{notice}</span>
          <div className="notice-bar-actions">
            {pendingFullLoad && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => loadRawAsDocument(pendingFullLoad.raw, pendingFullLoad.label)}
              >
                Use imported file as full template (+{pendingFullLoad.unknownCount})
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setNotice(null);
                setPendingFullLoad(null);
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!isPopulated ? (
        <EmptyTemplateState
          onPickFile={openFilePicker}
          onOpenPaste={() => setPasteOpen(true)}
          onDropFile={handleFileObject}
        />
      ) : (
        <div className="workspace">
          <nav className="sidebar" aria-label="Option filters and categories">
            <div className="search-box">
              <input
                type="text"
                className="search-input"
                placeholder="Search keys or descriptions..."
                aria-label="Search options"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                >
                  ×
                </button>
              )}
            </div>

            <label className={`filter-toggle${onlyModified ? ' active' : ''}`}>
              <span>Modified only ({modifiedKeys.size})</span>
              <input
                type="checkbox"
                checked={onlyModified}
                onChange={(e) => setOnlyModified(e.target.checked)}
              />
            </label>

            <div className="category-nav">
              <button
                type="button"
                className={`cat-btn${activeCategory === 'all' ? ' active' : ''}`}
                onClick={() => setActiveCategory('all')}
              >
                <span>All options</span>
                <span className="cat-counts">
                  {modifiedKeys.size > 0 && <span className="pill-mod">{modifiedKeys.size}</span>}
                  <span className="pill-count">{doc.options.length}</span>
                </span>
              </button>

              {CATEGORIES.map((cat) => {
                const stat = categoryStats[cat.id];
                if (stat.total === 0) return null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`cat-btn${activeCategory === cat.id ? ' active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    <span>{cat.label}</span>
                    <span className="cat-counts">
                      {stat.modified > 0 && <span className="pill-mod">{stat.modified}</span>}
                      <span className="pill-count">{stat.total}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          <main className="editor-pane">
            <div className="editor-header">
              <div>
                <h2>{activeCategoryDef ? activeCategoryDef.label : 'All Options'}</h2>
                <p className="editor-subtitle">
                  {activeCategoryDef
                    ? activeCategoryDef.description
                    : 'Search, edit, and export your Project Zomboid server .ini settings.'}
                </p>
              </div>
              <span className="editor-count">
                {filteredOptions.length} / {doc.options.length}
              </span>
            </div>

            {filteredOptions.length === 0 ? (
              <div className="empty-filter">
                No options match your current search or filter.
              </div>
            ) : (
              <div className="option-list">
                {filteredOptions.map((spec) => (
                  <OptionCard
                    key={spec.key}
                    spec={spec}
                    value={values[spec.key] ?? spec.defaultValue}
                    isModified={modifiedKeys.has(spec.key)}
                    error={errorsByKey[spec.key] ?? null}
                    showCategoryBadge={activeCategory === 'all'}
                    onChange={handleValueChange}
                    onReset={handleResetOption}
                  />
                ))}
              </div>
            )}
          </main>

          <OutputPane
            serverName={serverName}
            onServerNameChange={setServerName}
            includeComments={includeComments}
            onIncludeCommentsChange={setIncludeComments}
            serialized={serializedOutput}
            modifiedKeys={modifiedKeys}
            errorCount={errorCount}
          />
        </div>
      )}

      <PasteModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onLoad={(raw) => handleImportRaw(raw, 'pasted .ini')}
      />
    </div>
  );
}
