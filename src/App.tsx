import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { EmptyTemplateState } from './components/EmptyTemplateState';
import { OptionCard } from './components/OptionCard';
import { OutputPane } from './components/OutputPane';
import { PasteModal } from './components/PasteModal';
import bundledSandboxTranslations from './data/sandbox-translations.json';
import bundledIniRaw from './data/servertest.ini?raw';
import bundledSandboxRaw from './data/servertest_SandboxVars.lua?raw';
import rawTemplateMeta from './data/template-meta.json';
import {
  createInitialValues,
  detectConfigFormat,
  mergeImportedConfig,
  parseConfig,
  parseSandboxLua,
  parseServerIni,
  serializeConfig,
  validateOption,
  type ConfigDocument,
  type ConfigFormat,
} from './lib/configModel';

interface TemplateMeta {
  status: string;
  branch?: string;
  buildId?: string | null;
  keyCount?: number;
  iniKeyCount?: number;
  sandboxKeyCount?: number;
}

interface PendingFullLoad {
  raw: string;
  label: string;
  unknownCount: number;
}

interface TabState {
  doc: ConfigDocument;
  values: Record<string, string>;
  sourceLabel: string;
  includeComments: boolean;
  search: string;
  activeCategory: string;
  onlyModified: boolean;
  notice: string | null;
  pendingFullLoad: PendingFullLoad | null;
}

const templateMeta = rawTemplateMeta as TemplateMeta;
const sandboxTranslations = bundledSandboxTranslations as Record<string, string>;

function initialSourceLabelForDoc(doc: ConfigDocument): string {
  if (doc.options.length > 0 && templateMeta.status === 'populated' && templateMeta.buildId) {
    return `Official SteamCMD · ${templateMeta.branch ?? 'public'} · build ${templateMeta.buildId}`;
  }
  return 'Official template unpopulated';
}

function createInitialTabState(doc: ConfigDocument): TabState {
  return {
    doc,
    values: createInitialValues(doc),
    sourceLabel: initialSourceLabelForDoc(doc),
    includeComments: true,
    search: '',
    activeCategory: 'all',
    onlyModified: false,
    notice: null,
    pendingFullLoad: null,
  };
}

function computeModifiedIds(doc: ConfigDocument, values: Record<string, string>): Set<string> {
  const set = new Set<string>();
  for (const opt of doc.options) {
    if (opt.readOnly) continue;
    const current = Object.prototype.hasOwnProperty.call(values, opt.id)
      ? values[opt.id]
      : opt.defaultValue;
    if (current !== opt.defaultValue) {
      set.add(opt.id);
    }
  }
  return set;
}

function extractSuggestedServerName(filename: string, format: ConfigFormat): string | undefined {
  const base =
    format === 'sandbox-lua'
      ? filename.replace(/_SandboxVars\.lua$/i, '').replace(/\.lua$/i, '')
      : filename.replace(/\.ini$/i, '');
  const trimmed = base.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export default function App() {
  const initialTabs = useMemo<Record<ConfigFormat, TabState>>(() => {
    const sandboxDoc = parseSandboxLua(bundledSandboxRaw, sandboxTranslations);
    const iniDoc = parseServerIni(bundledIniRaw);
    return {
      'sandbox-lua': createInitialTabState(sandboxDoc),
      'server-ini': createInitialTabState(iniDoc),
    };
  }, []);

  const [activeTab, setActiveTab] = useState<ConfigFormat>('sandbox-lua');
  const [tabs, setTabs] = useState<Record<ConfigFormat, TabState>>(initialTabs);
  const [serverName, setServerName] = useState('servertest');
  const [pasteOpen, setPasteOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sandboxModifiedIds = useMemo(
    () => computeModifiedIds(tabs['sandbox-lua'].doc, tabs['sandbox-lua'].values),
    [tabs]
  );
  const iniModifiedIds = useMemo(
    () => computeModifiedIds(tabs['server-ini'].doc, tabs['server-ini'].values),
    [tabs]
  );

  const currentTab = tabs[activeTab];
  const modifiedIds = activeTab === 'sandbox-lua' ? sandboxModifiedIds : iniModifiedIds;

  const updateTab = (format: ConfigFormat, updater: (prev: TabState) => TabState) => {
    setTabs((prev) => ({
      ...prev,
      [format]: updater(prev[format]),
    }));
  };

  const editableOptions = useMemo(
    () => currentTab.doc.options.filter((opt) => !opt.readOnly),
    [currentTab.doc]
  );

  const errorsById = useMemo(() => {
    const errors: Record<string, string> = {};
    for (const opt of editableOptions) {
      const current = Object.prototype.hasOwnProperty.call(currentTab.values, opt.id)
        ? currentTab.values[opt.id]
        : opt.defaultValue;
      const err = validateOption(opt, current);
      if (err) {
        errors[opt.id] = err;
      }
    }
    return errors;
  }, [editableOptions, currentTab.values]);

  const categoryLabelById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of currentTab.doc.categories) {
      map[cat.id] = cat.label;
    }
    return map;
  }, [currentTab.doc.categories]);

  const categoryStats = useMemo(() => {
    const stats: Record<string, { total: number; modified: number }> = {};
    for (const cat of currentTab.doc.categories) {
      stats[cat.id] = { total: 0, modified: 0 };
    }
    for (const opt of editableOptions) {
      if (!stats[opt.category]) {
        stats[opt.category] = { total: 0, modified: 0 };
      }
      stats[opt.category].total += 1;
      if (modifiedIds.has(opt.id)) {
        stats[opt.category].modified += 1;
      }
    }
    return stats;
  }, [currentTab.doc.categories, editableOptions, modifiedIds]);

  const filteredOptions = useMemo(() => {
    const query = currentTab.search.trim().toLowerCase();
    return editableOptions.filter((opt) => {
      if (currentTab.activeCategory !== 'all' && opt.category !== currentTab.activeCategory) {
        return false;
      }
      if (currentTab.onlyModified && !modifiedIds.has(opt.id)) {
        return false;
      }
      if (query.length > 0) {
        const currentVal = (currentTab.values[opt.id] ?? opt.defaultValue).toLowerCase();
        const choiceMatch = opt.choices?.some((c) => c.label.toLowerCase().includes(query)) ?? false;
        return (
          opt.label.toLowerCase().includes(query) ||
          opt.id.toLowerCase().includes(query) ||
          opt.description.toLowerCase().includes(query) ||
          currentVal.includes(query) ||
          choiceMatch
        );
      }
      return true;
    });
  }, [
    editableOptions,
    currentTab.activeCategory,
    currentTab.onlyModified,
    currentTab.search,
    currentTab.values,
    modifiedIds,
  ]);

  const serializedOutput = useMemo(
    () =>
      serializeConfig(currentTab.doc, currentTab.values, {
        includeComments: currentTab.includeComments,
      }),
    [currentTab.doc, currentTab.values, currentTab.includeComments]
  );

  const errorCount = Object.keys(errorsById).length;
  const isPopulated = editableOptions.length > 0;
  const otherFormat: ConfigFormat = activeTab === 'sandbox-lua' ? 'server-ini' : 'sandbox-lua';
  const otherTabPopulated = tabs[otherFormat].doc.options.some((opt) => !opt.readOnly);

  const handleValueChange = (id: string, nextValue: string) => {
    updateTab(activeTab, (prev) => ({
      ...prev,
      values: { ...prev.values, [id]: nextValue },
    }));
  };

  const handleResetOption = (id: string) => {
    const spec = currentTab.doc.specsById[id];
    if (!spec || spec.readOnly) return;
    updateTab(activeTab, (prev) => ({
      ...prev,
      values: { ...prev.values, [id]: spec.defaultValue },
    }));
  };

  const handleResetAll = () => {
    updateTab(activeTab, (prev) => ({
      ...prev,
      values: createInitialValues(prev.doc),
      notice: 'Reset all options on this tab to loaded defaults.',
      pendingFullLoad: null,
    }));
  };

  const loadRawAsDocument = (
    targetFormat: ConfigFormat,
    raw: string,
    label: string,
    suggestedName?: string
  ) => {
    const parsed = parseConfig(
      targetFormat,
      raw,
      targetFormat === 'sandbox-lua' ? sandboxTranslations : undefined
    );
    const count = parsed.options.filter((opt) => !opt.readOnly).length;
    if (count === 0) {
      updateTab(targetFormat, (prev) => ({
        ...prev,
        notice:
          targetFormat === 'sandbox-lua'
            ? 'No valid SandboxVars entries were found in the imported text.'
            : 'No valid Key=Value entries were found in the imported text.',
      }));
      return;
    }

    updateTab(targetFormat, (prev) => ({
      ...prev,
      doc: parsed,
      values: createInitialValues(parsed),
      sourceLabel: label,
      activeCategory: 'all',
      onlyModified: false,
      search: '',
      pendingFullLoad: null,
      notice: `Loaded ${count} options from ${label}.`,
    }));
    if (suggestedName) {
      setServerName(suggestedName);
    }
  };

  const handleImportRaw = (raw: string, label: string, filename?: string) => {
    const detected = detectConfigFormat(raw, filename);
    const suggestedName = filename ? extractSuggestedServerName(filename, detected) : undefined;
    setActiveTab(detected);

    const targetTab = tabs[detected];
    const targetEditableCount = targetTab.doc.options.filter((opt) => !opt.readOnly).length;

    if (targetEditableCount === 0) {
      loadRawAsDocument(detected, raw, label, suggestedName);
      return;
    }

    const merged = mergeImportedConfig(
      targetTab.doc,
      raw,
      detected === 'sandbox-lua' ? sandboxTranslations : undefined
    );

    if (merged.updatedCount === 0 && merged.unknownEntries.length > 0) {
      loadRawAsDocument(detected, raw, label, suggestedName);
      return;
    }

    if (merged.updatedCount === 0 && merged.unknownEntries.length === 0) {
      updateTab(detected, (prev) => ({
        ...prev,
        notice:
          detected === 'sandbox-lua'
            ? 'No valid SandboxVars entries were found in the imported file.'
            : 'No valid Key=Value entries were found in the imported file.',
      }));
      return;
    }

    if (suggestedName) {
      setServerName(suggestedName);
    }

    if (merged.unknownEntries.length > 0) {
      updateTab(detected, (prev) => ({
        ...prev,
        values: merged.values,
        notice: `Applied ${merged.updatedCount} matching options from ${label}. ${merged.unknownEntries.length} option(s) were not in the current template.`,
        pendingFullLoad: { raw, label, unknownCount: merged.unknownEntries.length },
      }));
    } else {
      updateTab(detected, (prev) => ({
        ...prev,
        values: merged.values,
        notice: `Applied ${merged.updatedCount} matching options from ${label}.`,
        pendingFullLoad: null,
      }));
    }
  };

  const handleFileObject = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleImportRaw(content, file.name, file.name);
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
    currentTab.activeCategory === 'all'
      ? null
      : currentTab.doc.categories.find((c) => c.id === currentTab.activeCategory) ?? null;

  const defaultSubtitle =
    activeTab === 'sandbox-lua'
      ? 'Configure world rules, zombie lore, population, loot rarity, weather, and multipliers (_SandboxVars.lua).'
      : 'Search, edit, and export your Project Zomboid server settings (.ini).';

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".lua,.ini,.txt,text/plain"
        hidden
        onChange={handleFileInputChange}
      />

      <header className="topbar">
        <div className="topbar-brand">
          <div className="brand-mark" aria-hidden="true">PZ</div>
          <h1 className="brand-title">Project Zomboid Server Config</h1>
          <div className="tab-switcher" role="tablist" aria-label="Configuration file type">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sandbox-lua'}
              className={`tab-btn${activeTab === 'sandbox-lua' ? ' active' : ''}`}
              onClick={() => setActiveTab('sandbox-lua')}
            >
              <span>World Settings</span>
              <code className="tab-ext">_SandboxVars.lua</code>
              {sandboxModifiedIds.size > 0 && (
                <span className="tab-pill-mod">{sandboxModifiedIds.size}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'server-ini'}
              className={`tab-btn${activeTab === 'server-ini' ? ' active' : ''}`}
              onClick={() => setActiveTab('server-ini')}
            >
              <span>Server Settings</span>
              <code className="tab-ext">.ini</code>
              {iniModifiedIds.size > 0 && (
                <span className="tab-pill-mod">{iniModifiedIds.size}</span>
              )}
            </button>
          </div>
          <span className={`source-badge${isPopulated ? '' : ' unpopulated'}`}>
            <span className="dot" aria-hidden="true" />
            {currentTab.sourceLabel}
          </span>
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn" onClick={openFilePicker}>
            Import file
          </button>
          <button type="button" className="btn" onClick={() => setPasteOpen(true)}>
            Paste config
          </button>
          {modifiedIds.size > 0 && (
            <button type="button" className="btn btn-amber" onClick={handleResetAll}>
              Reset all ({modifiedIds.size})
            </button>
          )}
        </div>
      </header>

      {currentTab.notice && (
        <div className="notice-bar" role="status">
          <span>{currentTab.notice}</span>
          <div className="notice-bar-actions">
            {currentTab.pendingFullLoad && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const pending = currentTab.pendingFullLoad;
                  if (pending) {
                    loadRawAsDocument(activeTab, pending.raw, pending.label);
                  }
                }}
              >
                Use imported file as full template (+{currentTab.pendingFullLoad.unknownCount})
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                updateTab(activeTab, (prev) => ({
                  ...prev,
                  notice: null,
                  pendingFullLoad: null,
                }))
              }
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!isPopulated ? (
        <EmptyTemplateState
          format={activeTab}
          otherTabPopulated={otherTabPopulated}
          onSwitchOtherTab={() => setActiveTab(otherFormat)}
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
                placeholder="Search options, keys, or descriptions..."
                aria-label="Search options"
                value={currentTab.search}
                onChange={(e) =>
                  updateTab(activeTab, (prev) => ({ ...prev, search: e.target.value }))
                }
              />
              {currentTab.search && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() =>
                    updateTab(activeTab, (prev) => ({ ...prev, search: '' }))
                  }
                >
                  ×
                </button>
              )}
            </div>

            <label className={`filter-toggle${currentTab.onlyModified ? ' active' : ''}`}>
              <span>Modified only ({modifiedIds.size})</span>
              <input
                type="checkbox"
                checked={currentTab.onlyModified}
                onChange={(e) =>
                  updateTab(activeTab, (prev) => ({
                    ...prev,
                    onlyModified: e.target.checked,
                  }))
                }
              />
            </label>

            <div className="category-nav">
              <button
                type="button"
                className={`cat-btn${currentTab.activeCategory === 'all' ? ' active' : ''}`}
                onClick={() =>
                  updateTab(activeTab, (prev) => ({ ...prev, activeCategory: 'all' }))
                }
              >
                <span>All options</span>
                <span className="cat-counts">
                  {modifiedIds.size > 0 && <span className="pill-mod">{modifiedIds.size}</span>}
                  <span className="pill-count">{editableOptions.length}</span>
                </span>
              </button>

              {currentTab.doc.categories.map((cat) => {
                const stat = categoryStats[cat.id];
                if (!stat || stat.total === 0) return null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`cat-btn${currentTab.activeCategory === cat.id ? ' active' : ''}`}
                    onClick={() =>
                      updateTab(activeTab, (prev) => ({ ...prev, activeCategory: cat.id }))
                    }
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
                  {activeCategoryDef ? activeCategoryDef.description : defaultSubtitle}
                </p>
              </div>
              <span className="editor-count">
                {filteredOptions.length} / {editableOptions.length}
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
                    key={spec.id}
                    spec={spec}
                    categoryLabel={categoryLabelById[spec.category]}
                    value={currentTab.values[spec.id] ?? spec.defaultValue}
                    isModified={modifiedIds.has(spec.id)}
                    error={errorsById[spec.id] ?? null}
                    showCategoryBadge={currentTab.activeCategory === 'all'}
                    onChange={handleValueChange}
                    onReset={handleResetOption}
                  />
                ))}
              </div>
            )}
          </main>

          <OutputPane
            format={activeTab}
            serverName={serverName}
            onServerNameChange={setServerName}
            includeComments={currentTab.includeComments}
            onIncludeCommentsChange={(includeComments) =>
              updateTab(activeTab, (prev) => ({ ...prev, includeComments }))
            }
            serialized={serializedOutput}
            modifiedIds={modifiedIds}
            errorCount={errorCount}
          />
        </div>
      )}

      <PasteModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onLoad={(raw) => handleImportRaw(raw, 'pasted config')}
      />
    </div>
  );
}
