import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CloudOff,
  ListPlus,
  RefreshCw,
  Search,
  SearchX,
  Timer,
  TriangleAlert,
  Wifi,
  X,
} from 'lucide-react';
import type { AnimeMetadata } from '../types';
import { CatalogError, searchAnime } from '../catalog/jikan';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useApp } from '../state/AppContext';
import { AnimeCard } from '../components/AnimeCard';
import { ManualAddModal } from '../components/ManualAddModal';

const SUGGESTIONS = [
  'Frieren',
  'One Piece',
  'Gundam',
  'Chainsaw Man',
  'Spy x Family',
  'Mobile Suit Gundam',
  'The Apothecary Diaries',
  'Dungeon Meshi',
];

type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

function errorContent(error: CatalogError | null, query: string) {
  if (!error) return { title: 'Search failed', hint: 'Something went wrong. Retry shortly.' };
  switch (error.kind) {
    case 'rate_limited':
      return {
        title: 'Rate limited by the catalog',
        hint: 'The catalog service rate-limits requests (public tier: 4 per second). Wait a few seconds and retry — or add the title manually.',
      };
    case 'timeout':
      return { title: 'The catalog took too long', hint: 'Check your connection and retry — or add the title manually.' };
    case 'network':
      return { title: 'Catalog unreachable', hint: 'You may be offline. Your saved library still works — retry, or add the title manually.' };
    case 'not_found':
      return { title: 'Not found', hint: 'The catalog has no match for that request.' };
    default:
      return { title: 'Catalog error', hint: `${error.message} You can retry, or add “${query}” manually.` };
  }
}

export function DiscoverPage() {
  const { state, addToLibrary, toast } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 350);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [results, setResults] = useState<AnimeMetadata[]>([]);
  const [error, setError] = useState<CatalogError | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);

  const trimmed = debounced.trim();

  useEffect(() => {
    if (!trimmed) {
      setStatus('idle');
      setResults([]);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    searchAnime(trimmed, { signal: controller.signal })
      .then((items) => {
        if (controller.signal.aborted) return;
        setResults(items);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof CatalogError ? err : new CatalogError('server', 'Unexpected error.'));
        setStatus('error');
      });
    return () => controller.abort();
  }, [trimmed, retryNonce]);

  const trackedIds = useMemo(() => new Set(Object.keys(state.entriesByAnimeId)), [state.entriesByAnimeId]);

  const quickAdd = (anime: AnimeMetadata) => {
    const { created } = addToLibrary(anime, 'planned');
    toast(
      created
        ? `Added “${anime.title}” as Plan to Watch.`
        : `“${anime.title}” is already in your library.`,
    );
  };

  const errView = errorContent(error, trimmed);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Catalog · MyAnimeList via Tenrai</p>
          <h1 className="page-title">Discover</h1>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setManualOpen(true)}>
          <ListPlus size={16} aria-hidden="true" /> Add manually
        </button>
      </header>

      <form role="search" onSubmit={(e) => e.preventDefault()} className="search-bar">
        <Search size={19} aria-hidden="true" className="search-icon" />
        <label htmlFor="discover-search" className="sr-only">
          Search anime by title
        </label>
        <input
          id="discover-search"
          className="search-input"
          type="search"
          placeholder="Search anime by title…"
          value={query}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          aria-describedby="discover-attribution"
        />
        {query && (
          <button type="button" className="icon-btn search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </form>

      <div aria-live="polite" className="sr-only">
        {status === 'loading' && trimmed ? `Searching for ${trimmed}…` : ''}
        {status === 'ready' ? `${results.length} results for ${trimmed}` : ''}
      </div>

      {status === 'idle' && (
        <section className="discover-idle" aria-labelledby="suggest-heading">
          <h2 id="suggest-heading" className="panel-title">Try searching for</h2>
          <div className="chip-row">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => setQuery(s)}>
                {s}
              </button>
            ))}
          </div>
          <p id="discover-attribution" className="muted-note">
            Search results come live from MyAnimeList via the free Tenrai API — no account or key needed. If the
            catalog is unavailable, you can always add titles manually.
          </p>
        </section>
      )}

      {status === 'loading' && (
        <div className="results-grid" aria-busy="true" aria-label="Loading results">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="card-skeleton">
              <div className="skeleton poster-skeleton" />
              <div className="skeleton line-skeleton w-80" />
              <div className="skeleton line-skeleton w-55" />
            </div>
          ))}
        </div>
      )}

      {status === 'error' && (
        <div className="notice notice-error" role="alert">
          <div className="notice-icon">
            {error?.kind === 'network' ? (
              <Wifi size={26} aria-hidden="true" />
            ) : error?.kind === 'timeout' ? (
              <Timer size={26} aria-hidden="true" />
            ) : (
              <TriangleAlert size={26} aria-hidden="true" />
            )}
          </div>
          <h2 className="notice-title">{errView.title}</h2>
          <p className="notice-body">{errView.hint}</p>
          <div className="notice-actions">
            <button type="button" className="btn btn-primary" onClick={() => setRetryNonce((n) => n + 1)}>
              <RefreshCw size={16} aria-hidden="true" /> Retry
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setManualOpen(true)}>
              <ListPlus size={16} aria-hidden="true" /> Add manually
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && results.length === 0 && (
        <div className="notice" role="status">
          <div className="notice-icon muted">
            <SearchX size={26} aria-hidden="true" />
          </div>
          <h2 className="notice-title">No results for “{trimmed}”</h2>
          <p className="notice-body">
            Check the spelling, try the Japanese or English title — or add it to your library manually.
          </p>
          <div className="notice-actions">
            <button type="button" className="btn btn-primary" onClick={() => setManualOpen(true)}>
              <ListPlus size={16} aria-hidden="true" /> Add “{trimmed}” manually
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && results.length > 0 && (
        <>
          <p className="results-count" role="status">
            {results.length} result{results.length === 1 ? '' : 's'} for “{trimmed}” · ordered by popularity
          </p>
          <div className="results-grid">
            {results.map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                tracked={trackedIds.has(anime.id)}
                onQuickAdd={quickAdd}
              />
            ))}
          </div>
          <p id="discover-attribution" className="muted-note center">
            <CloudOff size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Data from MyAnimeList via Tenrai. Scores and episode counts belong to the provider and may be incomplete.
          </p>
        </>
      )}

      {manualOpen && (
        <ManualAddModal
          onClose={() => setManualOpen(false)}
          onAdded={(id) => navigate(`/anime/${id}`)}
        />
      )}
    </div>
  );
}
