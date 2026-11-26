import { describe, expect, it } from 'vitest';
import {
  applyImport,
  libraryToCsv,
  parseImportText,
  serializeExport,
  summarizeImport,
} from '../domain/transfer';
import { addAnimeToLibrary, createEntry } from '../domain/library';
import { createDefaultState, SCHEMA_VERSION, type AppState } from '../types';

function stateWithEntry(animeId = 'jikan:1', episodes = 4): AppState {
  const state = createDefaultState();
  state.animeById[animeId] = {
    id: animeId,
    source: 'jikan',
    sourceId: animeId.replace('jikan:', ''),
    title: 'Sample Series',
    totalEpisodes: 12,
    genres: ['Action'],
  };
  state.entriesByAnimeId[animeId] = {
    ...createEntry(animeId, 'watching'),
    episodesWatched: episodes,
    userRating: 8,
    tags: ['favorite-season'],
    notes: 'Loved it',
    startedOn: '2026-01-05',
  };
  return state;
}

describe('export → import roundtrip', () => {
  it('parses a serializeExport file back into an equivalent library', () => {
    const state = stateWithEntry();
    const text = serializeExport(state);
    const parsed = parseImportText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.entriesByAnimeId['jikan:1'].episodesWatched).toBe(4);
    expect(parsed.data.entriesByAnimeId['jikan:1'].userRating).toBe(8);
    expect(parsed.data.animeById['jikan:1'].title).toBe('Sample Series');
  });

  it('roundtrip preserves schema version', () => {
    const text = serializeExport(stateWithEntry());
    expect(JSON.parse(text).schemaVersion).toBe(SCHEMA_VERSION);
    expect(JSON.parse(text).app).toBe('anitracker');
  });
});

describe('parseImportText validation', () => {
  it('rejects non-JSON input', () => {
    const parsed = parseImportText('{not json');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/not valid JSON/i);
  });

  it('rejects a backup from a newer schema version', () => {
    const text = JSON.stringify({ app: 'anitracker', schemaVersion: SCHEMA_VERSION + 1, entriesByAnimeId: {} });
    const parsed = parseImportText(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/newer/i);
  });

  it('rejects files with no library data at all', () => {
    const parsed = parseImportText(JSON.stringify({ app: 'anitracker', schemaVersion: 1 }));
    expect(parsed.ok).toBe(false);
  });

  it('rejects files where every entry is invalid', () => {
    const text = JSON.stringify({
      app: 'anitracker',
      schemaVersion: 1,
      animeById: {},
      entriesByAnimeId: { 'x:1': { animeId: 'x:1', status: 'watchng' } },
    });
    const parsed = parseImportText(text);
    expect(parsed.ok).toBe(false);
  });

  it('drops invalid entries but keeps valid ones', () => {
    const state = stateWithEntry();
    const good = buildLooseExport(state);
    (good.entriesByAnimeId as Record<string, unknown>)['bad:1'] = { animeId: 'bad:1', status: 'nope' };
    const parsed = parseImportText(JSON.stringify(good));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(Object.keys(parsed.data.entriesByAnimeId)).toEqual(['jikan:1']);
    expect(parsed.data.invalidEntries).toBe(1);
  });
});

function buildLooseExport(state: AppState) {
  return JSON.parse(serializeExport(state)) as {
    animeById: Record<string, unknown>;
    entriesByAnimeId: Record<string, unknown>;
  };
}

describe('duplicate handling', () => {
  it('summarizes new vs duplicate entries', () => {
    const current = stateWithEntry('jikan:1', 4);
    const incoming = stateWithEntry('jikan:1', 9);
    incoming.entriesByAnimeId['jikan:2'] = { ...createEntry('jikan:2', 'planned') };
    incoming.animeById['jikan:2'] = { id: 'jikan:2', source: 'jikan', title: 'Other', genres: [] };
    const text = serializeExport(incoming);
    const parsed = parseImportText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const summary = summarizeImport(current, parsed.data, 'skip');
    expect(summary.added).toBe(1);
    expect(summary.duplicates).toBe(1);
    expect(summary.toSkip).toBe(1);
  });

  it('skip strategy keeps the current entry on duplicates', () => {
    const current = stateWithEntry('jikan:1', 4);
    const backup = stateWithEntry('jikan:1', 9);
    const parsed = parseImportText(serializeExport(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { next, skipped, replaced } = applyImport(current, parsed.data, 'skip');
    expect(next.entriesByAnimeId['jikan:1'].episodesWatched).toBe(4);
    expect(skipped).toBe(1);
    expect(replaced).toBe(0);
  });

  it('replace strategy overwrites the current entry with the backup', () => {
    const current = stateWithEntry('jikan:1', 4);
    const backup = stateWithEntry('jikan:1', 9);
    const parsed = parseImportText(serializeExport(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { next, replaced, skipped } = applyImport(current, parsed.data, 'replace');
    expect(next.entriesByAnimeId['jikan:1'].episodesWatched).toBe(9);
    expect(replaced).toBe(1);
    expect(skipped).toBe(0);
  });

  it('adds new anime for duplicates not in current library and never mutates input state', () => {
    const current = stateWithEntry('jikan:1', 4);
    const snapshot = JSON.stringify(current);
    const backup = stateWithEntry('jikan:2', 1);
    const parsed = parseImportText(serializeExport(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    applyImport(current, parsed.data, 'skip');
    expect(JSON.stringify(current)).toBe(snapshot);
  });

  it('applies valid preferences from the backup', () => {
    const current = stateWithEntry('jikan:1', 4);
    const backup = stateWithEntry('jikan:1', 9);
    backup.preferences.theme = 'dark';
    const parsed = parseImportText(serializeExport(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { next } = applyImport(current, parsed.data, 'skip');
    expect(next.preferences.theme).toBe('dark');
  });
});

describe('CSV export', () => {
  it('escapes quotes, commas and newlines', () => {
    const state = stateWithEntry();
    state.animeById['jikan:1'].title = 'Comma, "Quoted" Title';
    state.entriesByAnimeId['jikan:1'].notes = 'line one\nline two';
    const csv = libraryToCsv(state);
    expect(csv).toContain('"Comma, ""Quoted"" Title"');
    expect(csv).toContain('line one line two');
    expect(csv.split('\r\n')[0]).toContain('title,status,episodes_watched');
  });

  it('exports one row per tracked entry', () => {
    const state = stateWithEntry();
    const { state: withSecond } = addAnimeToLibrary(state, { id: 'local:x', source: 'manual', title: 'Manual Show' }, 'planned');
    const csv = libraryToCsv(withSecond);
    expect(csv.split('\r\n')).toHaveLength(3); // header + 2 rows
  });
});
