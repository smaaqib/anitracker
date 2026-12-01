import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Compass,
  Clock3,
  ListPlus,
  Minus,
  Plus,
  Play,
  Sparkles,
  Star,
  Tv,
  TriangleAlert,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Poster } from '../components/Poster';
import { StatusBadge } from '../components/StatusBadge';
import { ManualAddModal } from '../components/ManualAddModal';
import { computeStats } from '../domain/stats';
import { getRecommendations } from '../catalog/jikan';
import { timeAgo } from '../util/dates';
import type { AnimeMetadata } from '../types';

export function DashboardPage() {
  const { state, stepProgress } = useApp();
  const navigate = useNavigate();
  const [manualOpen, setManualOpen] = useState(false);

  const entries = useMemo(() => Object.values(state.entriesByAnimeId), [state.entriesByAnimeId]);
  const stats = useMemo(() => computeStats(state), [state]);
  const tracked = stats.tracked;

  const continueWatching = useMemo(
    () =>
      entries
        .filter((e) => e.status === 'watching')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 12),
    [entries],
  );

  const recentlyUpdated = useMemo(
    () => [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
    [entries],
  );

  const airingEntries = useMemo(
    () =>
      entries.filter((e) => state.animeById[e.animeId]?.airingStatus === 'Currently Airing'),
    [entries, state.animeById],
  );

  if (tracked === 0) {
    return (
      <div className="page page-narrow">
        <div className="hero-first-use">
          <p className="hero-eyebrow">Local-first · No account needed</p>
          <h1 className="hero-title">
            Your anime,<br />
            <em>all in one shelf.</em>
          </h1>
          <p className="hero-sub">
            Search the MyAnimeList catalog, build your watchlist, log episodes, rate what you finish —
            everything is saved privately in this browser.
          </p>
          <div className="hero-actions">
            <Link to="/discover" className="btn btn-primary btn-large">
              <Compass size={18} aria-hidden="true" /> Discover anime
            </Link>
            <button type="button" className="btn btn-ghost btn-large" onClick={() => setManualOpen(true)}>
              <ListPlus size={18} aria-hidden="true" /> Add manually
            </button>
          </div>
          <ol className="hero-steps">
            <li>
              <span className="hero-step-num">1</span>
              <div>
                <strong>Search</strong>
                <span>Find any show, movie or OVA.</span>
              </div>
            </li>
            <li>
              <span className="hero-step-num">2</span>
              <div>
                <strong>Track</strong>
                <span>Log episodes, notes, ratings and tags.</span>
              </div>
            </li>
            <li>
              <span className="hero-step-num">3</span>
              <div>
                <strong>Understand</strong>
                <span>See your stats grow as you watch.</span>
              </div>
            </li>
          </ol>
        </div>
        {manualOpen && <ManualAddModal onClose={() => setManualOpen(false)} onAdded={(id) => navigate(`/anime/${id}`)} />}
      </div>
    );
  }

  const today = new Date();
  const dateLine = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(today);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{dateLine}</p>
          <h1 className="page-title">Dashboard</h1>
        </div>
        <Link to="/discover" className="btn btn-primary">
          <Compass size={16} aria-hidden="true" /> Find something to watch
        </Link>
      </header>

      {/* Status tiles */}
      <div className="stat-tiles">
        <TileLink to="/library?status=watching" icon={<Play size={18} aria-hidden="true" />} value={stats.byStatus.watching} label="Watching" />
        <TileLink to="/library?status=planned" icon={<Clock3 size={18} aria-hidden="true" />} value={stats.byStatus.planned} label="Plan to Watch" />
        <TileLink to="/library?status=completed" icon={<CheckCircle2 size={18} aria-hidden="true" />} value={stats.byStatus.completed} label="Completed" />
        <TileLink to="/statistics" icon={<BookOpenCheck size={18} aria-hidden="true" />} value={stats.episodesWatched} label="Episodes watched" />
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-main">
          {/* Continue watching */}
          <section aria-labelledby="continue-heading" className="panel">
            <div className="panel-head">
              <h2 id="continue-heading" className="panel-title">
                Continue watching
              </h2>
              <Link to="/library?status=watching" className="text-link">
                All watching →
              </Link>
            </div>
            {continueWatching.length === 0 ? (
              <p className="muted-note">
                Nothing in progress. <Link to="/library?status=planned">Pick something from your plan to watch.</Link>
              </p>
            ) : (
              <div className="shelf" role="list">
                {continueWatching.map((entry) => {
                  const anime = state.animeById[entry.animeId];
                  if (!anime) return null;
                  const total =
                    typeof anime.totalEpisodes === 'number' && anime.totalEpisodes > 0 ? anime.totalEpisodes : null;
                  const pct = total ? Math.min(100, (entry.episodesWatched / total) * 100) : null;
                  return (
                    <article className="shelf-card" role="listitem" key={entry.animeId}>
                      <Link to={`/anime/${entry.animeId}`} className="shelf-poster" aria-label={`Open ${anime.title}`}>
                        <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
                      </Link>
                      <div className="shelf-body">
                        <Link to={`/anime/${entry.animeId}`} className="shelf-title" title={anime.title}>
                          {anime.title}
                        </Link>
                        <p className="shelf-progress">
                          {entry.episodesWatched}
                          {total ? ` / ${total}` : ''} {entry.episodesWatched === 1 ? 'episode' : 'episodes'}
                        </p>
                        {pct !== null && (
                          <div className="progress-track slim" aria-hidden="true">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        )}
                        <div className="shelf-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Decrease episode count"
                            onClick={() => stepProgress(entry.animeId, -1)}
                            disabled={entry.episodesWatched <= 0}
                          >
                            <Minus size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-small btn-primary"
                            onClick={() => stepProgress(entry.animeId, 1)}
                          >
                            <Plus size={14} aria-hidden="true" /> 1 ep
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recently updated */}
          <section aria-labelledby="recent-heading" className="panel">
            <div className="panel-head">
              <h2 id="recent-heading" className="panel-title">
                Recently updated
              </h2>
              <Link to="/library" className="text-link">
                Open library →
              </Link>
            </div>
            <ul className="recent-list">
              {recentlyUpdated.map((entry) => {
                const anime = state.animeById[entry.animeId];
                if (!anime) return null;
                return (
                  <li key={entry.animeId} className="recent-row">
                    <div className="recent-poster">
                      <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
                    </div>
                    <div className="recent-meta">
                      <Link to={`/anime/${entry.animeId}`} className="recent-title" title={anime.title}>
                        {anime.title}
                      </Link>
                      <div className="recent-sub">
                        <StatusBadge status={entry.status} />
                        <span className="muted">·</span>
                        <span className="muted">ep {entry.episodesWatched}</span>
                        {entry.userRating !== null && (
                          <>
                            <span className="muted">·</span>
                            <span className="muted inline-flex">
                              <Star size={12} aria-hidden="true" fill="currentColor" /> {entry.userRating}/10
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="recent-time">{timeAgo(entry.updatedAt)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="dashboard-side">
          {/* Airing now */}
          <section aria-labelledby="airing-heading" className="panel">
            <div className="panel-head">
              <h2 id="airing-heading" className="panel-title">
                <Tv size={17} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-3px' }} />
                Currently airing
              </h2>
            </div>
            {airingEntries.length === 0 ? (
              <p className="muted-note">
                None of your tracked anime are currently airing (as far as the catalog knows).
              </p>
            ) : (
              <>
                <ul className="airing-list">
                  {airingEntries.map((entry) => {
                    const anime = state.animeById[entry.animeId];
                    if (!anime) return null;
                    const hasSlot = Boolean(anime.broadcastDay || anime.broadcastTime);
                    return (
                      <li key={entry.animeId} className="airing-row">
                        <Link to={`/anime/${entry.animeId}`} className="airing-title">
                          {anime.title}
                        </Link>
                        {hasSlot ? (
                          <span className="airing-slot">
                            <CalendarClock size={13} aria-hidden="true" />
                            {[anime.broadcastDay, anime.broadcastTime].filter(Boolean).join(' ')}
                            {anime.broadcastTimezone && (
                              <span className="muted"> ({anime.broadcastTimezone})</span>
                            )}
                          </span>
                        ) : (
                          <span className="muted small">No schedule info from provider</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="panel-foot-note">
                  <TriangleAlert size={12} aria-hidden="true" /> Provider-supplied weekly broadcast slots (MyAnimeList
                  via Tenrai), shown in the timezone the provider reports. Not confirmed next-episode dates — they can
                  shift.
                </p>
              </>
            )}
          </section>

          <Recommendations />
        </aside>
      </div>
    </div>
  );
}

function TileLink({
  to,
  icon,
  value,
  label,
}: {
  to: string;
  icon: React.ReactNode;
  value: number;
  label: string;
}) {
  return (
    <Link to={to} className="tile-link">
      <span className="tile-icon">{icon}</span>
      <span className="tile-value">{value}</span>
      <span className="tile-label">{label}</span>
    </Link>
  );
}

/**
 * P2: very basic recommendations from MyAnimeList members' lists (via Tenrai),
 * seeded by the user's highest-rated tracked titles. Clearly labeled, never
 * presented as AI insight, hidden entirely on failure.
 */
function Recommendations() {
  const { state, addToLibrary, toast } = useApp();
  const trackedIds = useMemo(() => new Set(Object.keys(state.entriesByAnimeId)), [state.entriesByAnimeId]);
  const seeds = useMemo(
    () =>
      Object.values(state.entriesByAnimeId)
        .filter((e) => e.userRating !== null && state.animeById[e.animeId]?.source === 'jikan')
        .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0))
        .slice(0, 2)
        .map((e) => e.animeId),
    [state.entriesByAnimeId, state.animeById],
  );

  const seedKey = seeds.join('|');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [items, setItems] = useState<AnimeMetadata[]>([]);

  useEffect(() => {
    if (seeds.length === 0) {
      setStatus('idle');
      setItems([]);
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    Promise.allSettled(seeds.map((seed) => getRecommendations(seed, { signal: controller.signal }))).then(
      (settled) => {
        if (controller.signal.aborted) return;
        const lists = settled
          .filter((r): r is PromiseFulfilledResult<AnimeMetadata[]> => r.status === 'fulfilled')
          .map((r) => r.value);
        if (lists.length === 0) {
          // Every request failed — that's the catalog being unavailable, not "nothing to suggest".
          setStatus('error');
          return;
        }
        const seen = new Set<string>();
        const merged: AnimeMetadata[] = [];
        for (const list of lists) {
          for (const anime of list) {
            if (trackedIds.has(anime.id) || seen.has(anime.id)) continue;
            seen.add(anime.id);
            merged.push(anime);
          }
        }
        setItems(merged.slice(0, 6));
        setStatus('ready');
      },
    );
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  if (status === 'idle') return null;
  if (status === 'error') {
    return (
      <section className="panel" aria-label="Recommendations">
        <p className="muted-note small">Basic recommendations are unavailable right now — the catalog service didn't respond.</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="recs-heading" className="panel">
      <div className="panel-head">
        <h2 id="recs-heading" className="panel-title">
          <Sparkles size={17} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-3px' }} />
          Basic recommendations
        </h2>
      </div>
      {status === 'loading' ? (
        <div className="rec-shimmer" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rec-shimmer-row" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="muted-note small">No new titles to suggest yet — rate more of what you watch and check back.</p>
      ) : (
        <ul className="rec-list">
          {items.map((anime) => (
            <li key={anime.id} className="rec-row">
              <Link to={`/anime/${anime.id}`} className="rec-poster" aria-label={`Open ${anime.title}`}>
                <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
              </Link>
              <div className="rec-meta">
                <Link to={`/anime/${anime.id}`} className="rec-title" title={anime.title}>
                  {anime.title}
                </Link>
                <span className="muted small">
                  {[anime.format, anime.startYear].filter(Boolean).join(' · ') || 'Format unknown'}
                  {typeof anime.score === 'number' && anime.score > 0 ? ` · ${anime.score.toFixed(1)} ★` : ''}
                </span>
                <button
                  type="button"
                  className="btn btn-small btn-ghost rec-add"
                  onClick={() => {
                    const { created } = addToLibrary(anime, 'planned');
                    toast(created ? `Added “${anime.title}” as Plan to Watch.` : `“${anime.title}” is already in your library.`);
                  }}
                >
                  <Plus size={13} aria-hidden="true" /> Add
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="panel-foot-note">
        Basic recommendations from MyAnimeList members' lists via Tenrai, seeded by your highest-rated titles. Not
        AI-generated, and not personalized beyond that.
      </p>
    </section>
  );
}
