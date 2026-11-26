import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ClipboardList,
  Compass,
  Heart,
  LayoutGrid,
  List,
  ListPlus,
  Search,
  Star,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { TrackingStatus } from '../types';
import { STATUS_LABELS, STATUS_ORDER, exceedsKnownTotal } from '../domain/library';
import { useApp } from '../state/AppContext';
import { Poster } from '../components/Poster';
import { StatusBadge } from '../components/StatusBadge';
import { ProgressStepper } from '../components/ProgressStepper';
import { EmptyState } from '../components/EmptyState';
import { ManualAddModal } from '../components/ManualAddModal';

const SORT_OPTIONS = [
  { id: 'updated', label: 'Recently updated' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'rating', label: 'Your rating' },
  { id: 'progress', label: 'Episodes watched' },
  { id: 'added', label: 'Date added' },
] as const;

type SortId = (typeof SORT_OPTIONS)[number]['id'];

export function LibraryPage() {
  const { state, setProgress, toggleFavorite, setLibraryView } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortId>('updated');
  const [manualOpen, setManualOpen] = useState(false);

  const statusParam = searchParams.get('status') as TrackingStatus | null;
  const statusFilter: TrackingStatus | 'all' =
    statusParam && STATUS_ORDER.includes(statusParam) ? statusParam : 'all';
  const favoritesOnly = searchParams.get('fav') === '1';

  const updateParams = (next: { status?: TrackingStatus | 'all'; fav?: boolean }) => {
    const params = new URLSearchParams(searchParams);
    const status = next.status !== undefined ? next.status : statusFilter;
    const fav = next.fav !== undefined ? next.fav : favoritesOnly;
    if (status === 'all') params.delete('status');
    else params.set('status', status);
    if (fav) params.set('fav', '1');
    else params.delete('fav');
    setSearchParams(params, { replace: true });
  };

  const entries = useMemo(() => Object.values(state.entriesByAnimeId), [state.entriesByAnimeId]);
  const counts = useMemo(() => {
    const c: Record<TrackingStatus, number> = { planned: 0, watching: 0, completed: 0, on_hold: 0, dropped: 0 };
    for (const e of entries) c[e.status] += 1;
    return c;
  }, [entries]);
  const favoriteCount = useMemo(() => entries.filter((e) => e.isFavorite).length, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (favoritesOnly && !entry.isFavorite) return false;
      if (!q) return true;
      const anime = state.animeById[entry.animeId];
      const haystack = [
        anime?.title ?? '',
        anime?.englishTitle ?? '',
        anime?.nativeTitle ?? '',
        ...(anime?.synonyms ?? []),
        ...entry.tags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
    const byTitle = (a: (typeof list)[number], b: (typeof list)[number]) =>
      (state.animeById[a.animeId]?.title ?? '').localeCompare(state.animeById[b.animeId]?.title ?? '', undefined, {
        sensitivity: 'base',
      });
    switch (sort) {
      case 'title':
        list = [...list].sort(byTitle);
        break;
      case 'rating':
        list = [...list].sort((a, b) => (b.userRating ?? -1) - (a.userRating ?? -1) || byTitle(a, b));
        break;
      case 'progress':
        list = [...list].sort((a, b) => b.episodesWatched - a.episodesWatched || byTitle(a, b));
        break;
      case 'added':
        list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      case 'updated':
      default:
        list = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return list;
  }, [entries, query, statusFilter, favoritesOnly, sort, state.animeById]);

  const totalCount = entries.length;
  const filteredOut = filtered.length !== totalCount;

  const clearFilters = () => {
    setQuery('');
    updateParams({ status: 'all', fav: false });
  };

  const view = state.preferences.libraryView;

  if (totalCount === 0) {
    return (
      <div className="page">
        <header className="page-header">
          <div>
            <p className="eyebrow">Your collection</p>
            <h1 className="page-title">My Anime</h1>
          </div>
        </header>
        <EmptyState
          icon={<ClipboardList size={40} strokeWidth={1.4} />}
          title="Your library is empty"
          body="Search the catalog for something you're watching, or add a title manually — your list stays on this device."
        >
          <Link to="/discover" className="btn btn-primary">
            <Compass size={16} aria-hidden="true" /> Discover anime
          </Link>
          <button type="button" className="btn btn-ghost" onClick={() => setManualOpen(true)}>
            <ListPlus size={16} aria-hidden="true" /> Add manually
          </button>
        </EmptyState>
        {manualOpen && (
          <ManualAddModal onClose={() => setManualOpen(false)} onAdded={(id) => navigate(`/anime/${id}`)} />
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{totalCount} tracked title{totalCount === 1 ? '' : 's'}</p>
          <h1 className="page-title">My Anime</h1>
        </div>
        <div className="view-toggle" role="group" aria-label="Toggle library view">
          <button
            type="button"
            className={`icon-btn${view === 'grid' ? ' toggled' : ''}`}
            aria-pressed={view === 'grid'}
            aria-label="Grid view"
            onClick={() => setLibraryView('grid')}
          >
            <LayoutGrid size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`icon-btn${view === 'list' ? ' toggled' : ''}`}
            aria-pressed={view === 'list'}
            aria-label="List view"
            onClick={() => setLibraryView('list')}
          >
            <List size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Controls */}
      <div className="library-controls">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="library-search">
          <Search size={17} aria-hidden="true" className="search-icon" />
          <label htmlFor="library-search" className="sr-only">
            Search your library
          </label>
          <input
            id="library-search"
            className="search-input"
            type="search"
            placeholder="Search your library…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          {query && (
            <button type="button" className="icon-btn search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </form>

        <div className="library-filter-row">
          <div className="chip-row" role="group" aria-label="Filter by status">
            <button
              type="button"
              className={`chip${statusFilter === 'all' && !favoritesOnly ? ' chip-active' : ''}`}
              aria-pressed={statusFilter === 'all'}
              onClick={() => updateParams({ status: 'all' })}
            >
              All · {totalCount}
            </button>
            {STATUS_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                className={`chip${statusFilter === status ? ' chip-active' : ''}`}
                aria-pressed={statusFilter === status}
                onClick={() => updateParams({ status: statusFilter === status ? 'all' : status })}
              >
                {STATUS_LABELS[status]} · {counts[status]}
              </button>
            ))}
            <button
              type="button"
              className={`chip chip-fav${favoritesOnly ? ' chip-active' : ''}`}
              aria-pressed={favoritesOnly}
              onClick={() => updateParams({ fav: !favoritesOnly })}
            >
              <Heart size={13} aria-hidden="true" fill={favoritesOnly ? 'currentColor' : 'none'} /> Favorites · {favoriteCount}
            </button>
          </div>

          <label className="sort-select-wrap">
            <span className="sr-only">Sort library</span>
            <ChevronDown size={14} aria-hidden="true" className="sort-chevron" />
            <select className="text-input sort-select" value={sort} onChange={(e) => setSort(e.target.value as SortId)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  Sort: {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {filteredOut && (
        <p className="results-count" role="status">
          Showing {filtered.length} of {totalCount} ·{' '}
          <button type="button" className="text-link as-button" onClick={clearFilters}>
            Clear filters
          </button>
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={34} strokeWidth={1.4} />}
          title={favoritesOnly ? 'No favorites match' : 'No entries match'}
          body={
            query
              ? `Nothing in your library matches “${query}”${statusFilter !== 'all' ? ` under ${STATUS_LABELS[statusFilter]}` : ''}.`
              : 'No entries match the selected filters.'
          }
        >
          <button type="button" className="btn btn-primary" onClick={clearFilters}>
            Clear filters
          </button>
        </EmptyState>
      ) : view === 'grid' ? (
        <div className="library-grid">
          {filtered.map((entry) => {
            const anime = state.animeById[entry.animeId];
            if (!anime) return null;
            const total =
              typeof anime.totalEpisodes === 'number' && anime.totalEpisodes > 0 ? anime.totalEpisodes : null;
            const pct = total ? Math.min(100, (entry.episodesWatched / total) * 100) : null;
            const overTotal = exceedsKnownTotal(entry, anime);
            return (
              <article className="lib-card" key={entry.animeId}>
                <Link to={`/anime/${entry.animeId}`} className="lib-card-poster" aria-label={`Open ${anime.title}`}>
                  <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
                  {entry.isFavorite && (
                    <span className="lib-fav-badge" title="Favorite">
                      <Heart size={13} aria-hidden="true" fill="currentColor" />
                    </span>
                  )}
                </Link>
                <div className="lib-card-body">
                  <Link to={`/anime/${entry.animeId}`} className="lib-card-title" title={anime.title}>
                    {anime.title}
                  </Link>
                  <div className="lib-card-sub">
                    <StatusBadge status={entry.status} />
                    {entry.userRating !== null && (
                      <span className="lib-rating" title="Your rating">
                        <Star size={12} aria-hidden="true" fill="currentColor" /> {entry.userRating}/10
                      </span>
                    )}
                  </div>
                  <p className="lib-progress-text">
                    {entry.episodesWatched}
                    {total ? ` / ${total}` : ''} ep{entry.episodesWatched === 1 ? '' : 's'}
                    {overTotal && (
                      <span className="over-total" title="Saved progress exceeds the known catalog total">
                        <TriangleAlert size={11} aria-hidden="true" /> over
                      </span>
                    )}
                  </p>
                  {pct !== null && (
                    <div className="progress-track slim" aria-hidden="true">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  <div className="lib-card-actions">
                    <ProgressStepper
                      value={entry.episodesWatched}
                      onChange={(v) => setProgress(entry.animeId, v)}
                      label={`Episodes watched for ${anime.title}`}
                      id={`lib-progress-${entry.animeId}`}
                    />
                    <button
                      type="button"
                      className={`icon-btn favorite-btn${entry.isFavorite ? ' is-favorite' : ''}`}
                      aria-pressed={entry.isFavorite}
                      aria-label={entry.isFavorite ? `Unmark ${anime.title} as favorite` : `Mark ${anime.title} as favorite`}
                      onClick={() => toggleFavorite(entry.animeId)}
                    >
                      <Heart size={17} aria-hidden="true" fill={entry.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <ul className="library-list">
          {filtered.map((entry) => {
            const anime = state.animeById[entry.animeId];
            if (!anime) return null;
            const total =
              typeof anime.totalEpisodes === 'number' && anime.totalEpisodes > 0 ? anime.totalEpisodes : null;
            const overTotal = exceedsKnownTotal(entry, anime);
            return (
              <li key={entry.animeId} className="lib-row">
                <Link to={`/anime/${entry.animeId}`} className="lib-row-poster" aria-label={`Open ${anime.title}`}>
                  <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
                </Link>
                <div className="lib-row-meta">
                  <Link to={`/anime/${entry.animeId}`} className="lib-card-title" title={anime.title}>
                    {anime.title}
                  </Link>
                  <div className="lib-card-sub">
                    <StatusBadge status={entry.status} />
                    <span className="muted">
                      {entry.episodesWatched}
                      {total ? ` / ${total}` : ''} ep
                    </span>
                    {overTotal && (
                      <span className="over-total" title="Saved progress exceeds the known catalog total">
                        <TriangleAlert size={11} aria-hidden="true" /> over
                      </span>
                    )}
                    {entry.userRating !== null && (
                      <span className="lib-rating">
                        <Star size={12} aria-hidden="true" fill="currentColor" /> {entry.userRating}/10
                      </span>
                    )}
                    {entry.isFavorite && <Heart size={13} aria-label="Favorite" fill="currentColor" className="lib-fav-inline" />}
                  </div>
                </div>
                <div className="lib-row-actions">
                  <ProgressStepper
                    value={entry.episodesWatched}
                    onChange={(v) => setProgress(entry.animeId, v)}
                    label={`Episodes watched for ${anime.title}`}
                    id={`row-progress-${entry.animeId}`}
                  />
                  <button
                    type="button"
                    className={`icon-btn favorite-btn${entry.isFavorite ? ' is-favorite' : ''}`}
                    aria-pressed={entry.isFavorite}
                    aria-label={entry.isFavorite ? `Unmark ${anime.title} as favorite` : `Mark ${anime.title} as favorite`}
                    onClick={() => toggleFavorite(entry.animeId)}
                  >
                    <Heart size={17} aria-hidden="true" fill={entry.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {manualOpen && (
        <ManualAddModal onClose={() => setManualOpen(false)} onAdded={(id) => navigate(`/anime/${id}`)} />
      )}
    </div>
  );
}
