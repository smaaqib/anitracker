import { useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Download,
  FileJson,
  FileSpreadsheet,
  Info,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import {
  applyImport,
  libraryToCsv,
  parseImportText,
  serializeExport,
  summarizeImport,
  type DuplicateStrategy,
  type ParsedImport,
} from '../domain/transfer';
import { SCHEMA_VERSION } from '../types';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';

type ImportState =
  | { phase: 'closed' }
  | { phase: 'error'; message: string }
  | { phase: 'preview'; data: ParsedImport; fileName: string; strategy: DuplicateStrategy };

function downloadTextFile(fileName: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function dateStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

export function SettingsPage() {
  const { state, setTheme, toast, replaceState, clearAllData } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState>({ phase: 'closed' });
  const [confirmClear, setConfirmClear] = useState(false);

  const theme = state.preferences.theme;
  const entryCount = Object.keys(state.entriesByAnimeId).length;
  const storageSizeKb = (() => {
    try {
      return Math.round((JSON.stringify(state).length * 2) / 1024);
    } catch {
      return null;
    }
  })();

  const exportJson = () => {
    downloadTextFile(`anitracker-backup-${dateStamp()}.json`, serializeExport(state), 'application/json');
    toast('Backup downloaded.');
  };

  const exportCsv = () => {
    downloadTextFile(`anitracker-library-${dateStamp()}.csv`, libraryToCsv(state), 'text/csv;charset=utf-8');
    toast('CSV export downloaded.');
  };

  const onImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setImportState({ phase: 'error', message: 'That file is larger than 25 MB — it does not look like an Anime Tracker backup.' });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportState({ phase: 'error', message: 'The file could not be read.' });
      return;
    }
    const parsed = parseImportText(text);
    if (!parsed.ok) {
      setImportState({ phase: 'error', message: parsed.error });
      return;
    }
    setImportState({ phase: 'preview', data: parsed.data, fileName: file.name, strategy: 'skip' });
  };

  const confirmImport = () => {
    if (importState.phase !== 'preview') return;
    const { next, added, replaced, skipped } = applyImport(state, importState.data, importState.strategy);
    replaceState(next);
    toast(`Import complete: ${added} added, ${replaced} replaced, ${skipped} skipped.`);
    setImportState({ phase: 'closed' });
  };

  const previewSummary =
    importState.phase === 'preview'
      ? summarizeImport(state, importState.data, importState.strategy)
      : null;

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">Preferences & data</p>
          <h1 className="page-title">Settings</h1>
        </div>
      </header>

      {/* Appearance */}
      <section className="panel" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading" className="panel-title">Appearance</h2>
        <div className="theme-options" role="radiogroup" aria-label="Color theme">
          <ThemeOption icon={<Sun size={20} aria-hidden="true" />} label="Light" value="light" current={theme} onSelect={setTheme} />
          <ThemeOption icon={<Moon size={20} aria-hidden="true" />} label="Dark" value="dark" current={theme} onSelect={setTheme} />
          <ThemeOption icon={<Monitor size={20} aria-hidden="true" />} label="System" value="system" current={theme} onSelect={setTheme} />
        </div>
        <p className="muted-note">System follows your device setting and updates automatically.</p>
      </section>

      {/* Backup */}
      <section className="panel" aria-labelledby="backup-heading">
        <div className="panel-head">
          <h2 id="backup-heading" className="panel-title">Library backup</h2>
          <span className="muted small">{entryCount} title{entryCount === 1 ? '' : 's'}{storageSizeKb !== null ? ` · ~${storageSizeKb} KB stored locally` : ''}</span>
        </div>
        <p className="muted-note">
          Export a versioned JSON backup (schema v{SCHEMA_VERSION}) of your library and preferences. Import it here or
          on another device. Importing validates the file first — an invalid file never touches your saved data.
        </p>
        <div className="button-row">
          <button type="button" className="btn btn-primary" onClick={exportJson}>
            <Download size={16} aria-hidden="true" /> Export JSON backup
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} aria-hidden="true" /> Import backup…
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
            onChange={onImportFile}
          />
        </div>
        <div className="button-row">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            <FileSpreadsheet size={16} aria-hidden="true" /> Export library as CSV
          </button>
        </div>
        <p className="field-hint">
          CSV includes title, status, progress, rating, favorite flag, tags and dates. It is an export only — JSON is
          the round-trippable format.
        </p>
      </section>

      {/* Privacy */}
      <section className="panel" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="panel-title">
          <Info size={16} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
          Where your data lives
        </h2>
        <p className="muted-note">
          Everything you track is stored in this browser's local storage. There is no account, no server and no
          analytics. Catalog lookups go to <code>api.tenrai.org</code> (the free, unofficial, Jikan v4-compatible
          successor to the discontinued api.jikan.moe) and never include your library. Clearing browser storage or
          using a private window will discard your data — export a
          backup regularly.
        </p>
      </section>

      {/* Danger zone */}
      <section className="panel panel-danger" aria-labelledby="danger-heading">
        <h2 id="danger-heading" className="panel-title">Danger zone</h2>
        <p className="muted-note">
          Clear all tracked anime, ratings, notes, tags and preferences from this device. This cannot be undone.
        </p>
        <button type="button" className="btn btn-danger" onClick={() => setConfirmClear(true)}>
          <Trash2 size={16} aria-hidden="true" /> Clear all data
        </button>
      </section>

      {/* About */}
      <section className="panel" aria-labelledby="about-heading">
        <h2 id="about-heading" className="panel-title">About</h2>
        <p className="muted-note">
          Anime Tracker v1.0.0 — a local-first tracker built with React. Metadata from MyAnimeList via the Tenrai API.
          Unofficial fan project; not affiliated with MyAnimeList or TV Tokyo. Scores and episode counts are provider
          data.
        </p>
      </section>

      {/* Import error dialog */}
      {importState.phase === 'error' && (
        <Modal
          title="Import failed"
          onClose={() => setImportState({ phase: 'closed' })}
          maxWidth={480}
          footer={
            <button type="button" className="btn btn-primary" onClick={() => setImportState({ phase: 'closed' })}>
              Got it
            </button>
          }
        >
          <div className="import-error">
            <TriangleAlert size={30} aria-hidden="true" className="import-error-icon" />
            <p>{importState.message}</p>
            <p className="muted-note">Your current library was not changed.</p>
          </div>
        </Modal>
      )}

      {/* Import preview + confirm */}
      {importState.phase === 'preview' && previewSummary && (
        <Modal
          title="Import backup"
          onClose={() => setImportState({ phase: 'closed' })}
          maxWidth={560}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setImportState({ phase: 'closed' })}>
                <X size={16} aria-hidden="true" /> Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmImport}>
                <Check size={16} aria-hidden="true" /> Import backup
              </button>
            </>
          }
        >
          <div className="import-summary">
            <p className="import-file">
              <FileJson size={18} aria-hidden="true" /> <strong>{importState.fileName}</strong>
            </p>
            <ul className="import-counts">
              <li>
                <span className="import-count">{previewSummary.added}</span> new title{previewSummary.added === 1 ? '' : 's'} will be added
              </li>
              <li>
                <span className="import-count">{previewSummary.duplicates}</span> duplicate{previewSummary.duplicates === 1 ? '' : 's'} already in your library
              </li>
              {(previewSummary.invalidEntries > 0 || previewSummary.invalidAnime > 0) && (
                <li className="import-invalid">
                  <span className="import-count">{previewSummary.invalidEntries + previewSummary.invalidAnime}</span> invalid record{(previewSummary.invalidEntries + previewSummary.invalidAnime) === 1 ? '' : 's'} will be ignored
                </li>
              )}
            </ul>

            <fieldset className="import-strategy">
              <legend className="field-legend">How should duplicates be handled?</legend>
              <label className="import-strategy-option">
                <input
                  type="radio"
                  name="duplicate-strategy"
                  checked={importState.strategy === 'skip'}
                  onChange={() => setImportState({ ...importState, strategy: 'skip' })}
                />
                <span>
                  <strong>Skip duplicates (default)</strong>
                  <br />
                  <span className="muted small">Keep your current entry — its progress, notes and rating stay untouched.</span>
                </span>
              </label>
              <label className="import-strategy-option">
                <input
                  type="radio"
                  name="duplicate-strategy"
                  checked={importState.strategy === 'replace'}
                  onChange={() => setImportState({ ...importState, strategy: 'replace' })}
                />
                <span>
                  <strong>Replace duplicates</strong>
                  <br />
                  <span className="muted small">Overwrite your current entry with the backup's version (progress, notes and rating included).</span>
                </span>
              </label>
            </fieldset>

            {importState.data.warnings.length > 0 && (
              <p className="field-hint">Some records needed repair: {importState.data.warnings.join(' ')}</p>
            )}
            <p className="muted-note small">Preferences in the backup (theme and view) are applied when present and valid.</p>
          </div>
        </Modal>
      )}

      {confirmClear && (
        <ConfirmDialog
          title="Clear all data?"
          body={
            <>
              <p>
                This permanently deletes all {entryCount} tracked title{entryCount === 1 ? '' : 's'}, along with your
                ratings, notes, tags, favorites and preferences.
              </p>
              <p>Export a JSON backup first if there is anything you might want later.</p>
            </>
          }
          confirmLabel="Delete everything"
          danger
          onConfirm={clearAllData}
          onClose={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}

function ThemeOption({
  icon,
  label,
  value,
  current,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  value: 'light' | 'dark' | 'system';
  current: 'light' | 'dark' | 'system';
  onSelect: (value: 'light' | 'dark' | 'system') => void;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      className={`theme-option${active ? ' active' : ''}`}
      onClick={() => onSelect(value)}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
