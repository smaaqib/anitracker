import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  Heart,
  Star,
  Repeat,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { computeStats, STATUS_ORDER } from '../domain/stats';
import { STATUS_LABELS } from '../domain/library';
import { EmptyState } from '../components/EmptyState';

export function StatisticsPage() {
  const { state } = useApp();
  const stats = useMemo(() => computeStats(state), [state]);

  if (stats.tracked === 0) {
    return (
      <div className="page">
        <header className="page-header">
          <div>
            <p className="eyebrow">Your numbers</p>
            <h1 className="page-title">Statistics</h1>
          </div>
        </header>
        <EmptyState
          icon={<BarChart3 size={40} strokeWidth={1.4} />}
          title="No statistics yet"
          body="Once you track some anime, this page shows your counts, episodes, ratings and completion trend — computed from your saved library, never invented."
        >
          <Link to="/discover" className="btn btn-primary">
            <Compass size={16} aria-hidden="true" /> Discover anime
          </Link>
        </EmptyState>
      </div>
    );
  }

  const maxStatus = Math.max(...STATUS_ORDER.map((s) => stats.byStatus[s]), 1);
  const maxGenre = Math.max(...stats.genreBreakdown.map((g) => g.count), 1);
  const maxTrend = Math.max(...stats.completionTrend.map((m) => m.count), 1);
  const maxRatingBucket = Math.max(...stats.ratingDistribution.map((b) => b.count), 1);
  const completionPct = Math.round((stats.byStatus.completed / stats.tracked) * 100);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Computed from your saved library</p>
          <h1 className="page-title">Statistics</h1>
        </div>
      </header>

      {/* Headline tiles */}
      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="tile-icon"><BarChart3 size={18} aria-hidden="true" /></span>
          <span className="tile-value">{stats.tracked}</span>
          <span className="tile-label">Titles tracked</span>
        </div>
        <div className="stat-tile">
          <span className="tile-icon"><BookOpenCheck size={18} aria-hidden="true" /></span>
          <span className="tile-value">{stats.episodesWatched.toLocaleString()}</span>
          <span className="tile-label">Episodes watched</span>
        </div>
        <div className="stat-tile">
          <span className="tile-icon"><Star size={18} aria-hidden="true" /></span>
          <span className="tile-value">{stats.averageRating !== null ? stats.averageRating.toFixed(1) : '—'}</span>
          <span className="tile-label">
            Avg rating {stats.ratingCount > 0 ? `(${stats.ratingCount} rated)` : '(no ratings yet)'}
          </span>
        </div>
        <div className="stat-tile">
          <span className="tile-icon"><CheckCircle2 size={18} aria-hidden="true" /></span>
          <span className="tile-value">{completionPct}%</span>
          <span className="tile-label">Completion rate</span>
        </div>
        <div className="stat-tile">
          <span className="tile-icon"><Heart size={18} aria-hidden="true" /></span>
          <span className="tile-value">{stats.favorites}</span>
          <span className="tile-label">Favorites</span>
        </div>
        <div className="stat-tile">
          <span className="tile-icon"><Repeat size={18} aria-hidden="true" /></span>
          <span className="tile-value">{stats.rewatches}</span>
          <span className="tile-label">Rewatches</span>
        </div>
      </div>

      <div className="stats-grid">
        {/* Status breakdown */}
        <section className="panel" aria-labelledby="status-breakdown-heading">
          <h2 id="status-breakdown-heading" className="panel-title">By status</h2>
          <ul className="bar-rows">
            {STATUS_ORDER.map((status) => (
              <li key={status} className="bar-row">
                <span className="bar-label">{STATUS_LABELS[status]}</span>
                <div className="bar-track" role="img" aria-label={`${STATUS_LABELS[status]}: ${stats.byStatus[status]}`}>
                  <div
                    className={`bar-fill bar-fill-${status}`}
                    style={{ width: `${(stats.byStatus[status] / maxStatus) * 100}%` }}
                  />
                </div>
                <span className="bar-value">{stats.byStatus[status]}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Genre breakdown */}
        <section className="panel" aria-labelledby="genre-heading">
          <h2 id="genre-heading" className="panel-title">Genres in your library</h2>
          {stats.genreBreakdown.length === 0 ? (
            <p className="muted-note">
              No genre data available — manual entries default to no genres, and the catalog didn't supply any for
              the rest.
            </p>
          ) : (
            <ul className="bar-rows">
              {stats.genreBreakdown.slice(0, 8).map(({ genre, count }) => (
                <li key={genre} className="bar-row">
                  <span className="bar-label" title={genre}>{genre}</span>
                  <div className="bar-track" role="img" aria-label={`${genre}: ${count}`}>
                    <div className="bar-fill bar-fill-genre" style={{ width: `${(count / maxGenre) * 100}%` }} />
                  </div>
                  <span className="bar-value">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Completion trend */}
        <section className="panel" aria-labelledby="trend-heading">
          <h2 id="trend-heading" className="panel-title">Completions by month</h2>
          {stats.completionTrend.length === 0 ? (
            <p className="muted-note">
              No completion dates yet. When an entry moves to Completed it gets today's date automatically — this chart
              fills in from then on.
            </p>
          ) : (
            <div className="trend-chart" role="img" aria-label="Completions per month">
              {stats.completionTrend.slice(-12).map((m) => (
                <div key={m.key} className="trend-col" title={`${m.label}: ${m.count} completed`}>
                  <span className="trend-count">{m.count}</span>
                  <div className="trend-bar-wrap">
                    <div className="trend-bar" style={{ height: `${(m.count / maxTrend) * 100}%` }} />
                  </div>
                  <span className="trend-label">{m.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Rating distribution */}
        <section className="panel" aria-labelledby="rating-heading">
          <h2 id="rating-heading" className="panel-title">Your ratings</h2>
          {stats.ratingCount === 0 ? (
            <p className="muted-note">No ratings yet. Rate a few titles and your distribution will appear here.</p>
          ) : (
            <div className="rating-chart" role="img" aria-label="Distribution of your ratings from 1 to 10">
              {stats.ratingDistribution.map(({ rating, count }) => (
                <div key={rating} className="rating-col" title={`Rating ${rating}: ${count} title${count === 1 ? '' : 's'}`}>
                  <span className="trend-count">{count}</span>
                  <div className="trend-bar-wrap">
                    <div className="trend-bar rating-bar" style={{ height: `${(count / maxRatingBucket) * 100}%` }} />
                  </div>
                  <span className="trend-label">{rating}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <p className="muted-note stats-foot">
        Episodes watched and ratings are your own inputs; counts by status, genres and trends are derived from your
        saved library on this device. Watch time is not estimated — it would be a guess, and Anime Tracker doesn't
        invent numbers.
      </p>
    </div>
  );
}
