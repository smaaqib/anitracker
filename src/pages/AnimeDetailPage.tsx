import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  Flame,
  RefreshCw,
  Star,
  Tv,
  TriangleAlert,
} from 'lucide-react';
import type { AnimeMetadata, TrackingStatus } from '../types';
import { CatalogError, getAnimeById } from '../catalog/jikan';
import { STATUS_LABELS, STATUS_ORDER } from '../domain/library';
import { useApp } from '../state/AppContext';
import { Poster } from '../components/Poster';
import { TrackingPanel } from '../components/TrackingPanel';
import { ManualAddModal } from '../components/ManualAddModal';
import { formatIsoDate } from '../util/dates';

export function AnimeDetailPage() {
  const { animeId = '' } = useParams<{ animeId: string }>();
  const { state, cacheAnime, addToLibrary, toast } = useApp();

  const cached = animeId ? state.animeById[animeId] : undefined;
  const [fetched, setFetched] = useState<AnimeMetadata | null>(null);
  const [fetchStatus, setFetchStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [fetchError, setFetchError] = useState<CatalogError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);

  const isCatalog = animeId.startsWith('jikan:');
  const anime = cached ?? fetched;
  const entry = animeId ? state.entriesByAnimeId[animeId] : undefined;

  useEffect(() => {
    if (cached || !isCatalog || !animeId) return;
    const controller = new AbortController();
    setFetchStatus('loading');
    setFetchError(null);
    getAnimeById(animeId, { signal: controller.signal })
      .then((meta) => {
        if (controller.signal.aborted) return;
        cacheAnime(meta);
        setFetched(meta);
        setFetchStatus('idle');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setFetchError(
          err instanceof CatalogError ? err : new CatalogError('server', 'Unexpected error contacting the catalog.'),
        );
        setFetchStatus('error');
      });
    return () => controller.abort();
  }, [animeId, isCatalog, cached, retryNonce, cacheAnime]);

  const refreshMetadata = useCallback(() => {
    if (!isCatalog) return;
    setRefreshing(true);
    getAnimeById(animeId)
      .then((meta) => {
        cacheAnime(meta);
        toast('Catalog metadata refreshed.');
      })
      .catch((err: unknown) => {
        const message = err instanceof CatalogError ? err.message : 'Refresh failed.';
        toast(`Couldn't refresh: ${message}`);
      })
      .finally(() => setRefreshing(false));
  }, [animeId, isCatalog, cacheAnime, toast]);

  /* ---------- states ---------- */

  if (!anime && fetchStatus === 'loading') {
    return (
      <div className="page">
        <div className="detail-layout">
          <div className="skeleton detail-poster-skeleton" />
          <div className="detail-body">
            <div className="skeleton line-skeleton w-70 h-34" />
            <div className="skeleton line-skeleton w-45" />
            <div className="skeleton line-skeleton w-90" />
            <div className="skeleton line-skeleton w-85" />
            <div className="skeleton line-skeleton w-60" />
          </div>
        </div>
      </div>
    );
  }

  if (!anime && fetchStatus === 'error') {
    return (
      <div className="page page-narrow">
        <Link to="/discover" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Back to Discover
        </Link>
        <div className="notice notice-error" role="alert">
          <div className="notice-icon">
            <TriangleAlert size={26} aria-hidden="true" />
          </div>
          <h1 className="notice-title">Couldn't load this title</h1>
          <p className="notice-body">
            {fetchError?.message ?? 'The catalog service is unavailable right now.'} Your library is unaffected — if
            this title is already tracked, you'll find it under My Anime.
          </p>
          <div className="notice-actions">
            {isCatalog && (
              <button type="button" className="btn btn-primary" onClick={() => setRetryNonce((n) => n + 1)}>
                <RefreshCw size={16} aria-hidden="true" /> Retry
              </button>
            )}
            <Link to="/library" className="btn btn-ghost">
              Go to My Anime
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!anime) {
    return (
      <div className="page page-narrow">
        <Link to="/discover" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Back to Discover
        </Link>
        <div className="notice" role="status">
          <h1 className="notice-title">Nothing to show</h1>
          <p className="notice-body">
            This manually-added anime is not in the local data anymore. It may have been removed with browser storage.
          </p>
          <div className="notice-actions">
            <button type="button" className="btn btn-primary" onClick={() => setManualOpen(true)}>
              Add it again manually
            </button>
          </div>
        </div>
        {manualOpen && <ManualAddModal onClose={() => setManualOpen(false)} />}
      </div>
    );
  }

  /* ---------- ready ---------- */

  const metaBits = [
    anime.format,
    anime.startYear ? String(anime.startYear) : null,
    anime.season ? capitalize(anime.season) : null,
    typeof anime.totalEpisodes === 'number' && anime.totalEpisodes > 0
      ? `${anime.totalEpisodes} episode${anime.totalEpisodes === 1 ? '' : 's'}`
      : null,
  ].filter(Boolean) as string[];

  const synopsis = anime.synopsis?.trim();
  const isAiring = anime.airingStatus === 'Currently Airing';
  const broadcastSlot = [anime.broadcastDay, anime.broadcastTime].filter(Boolean).join(' · ');
  const showBroadcast = isAiring || Boolean(broadcastSlot);

  return (
    <div className="page">
      <Link to="/discover" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to Discover
      </Link>

      <div className="detail-layout">
        <div className="detail-poster-col">
          <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} className="detail-poster" loading="eager" />
          {anime.source === 'jikan' && (
            <button
              type="button"
              className="btn btn-ghost btn-small detail-refresh"
              onClick={refreshMetadata}
              disabled={refreshing}
            >
              <RefreshCw size={14} aria-hidden="true" className={refreshing ? 'spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh metadata'}
            </button>
          )}
          {anime.lastFetchedAt && (
            <p className="muted-note center small">Last synced {formatIsoDate(anime.lastFetchedAt)}</p>
          )}
        </div>

        <div className="detail-body">
          <div className="detail-head">
            <div>
              <h1 className="detail-title">{anime.title}</h1>
              {anime.englishTitle && anime.englishTitle !== anime.title && (
                <p className="detail-subtitle">{anime.englishTitle}</p>
              )}
              {anime.nativeTitle && <p className="detail-native">{anime.nativeTitle}</p>}
            </div>
          </div>

          {metaBits.length > 0 && (
            <div className="meta-chip-row">
              {metaBits.map((bit) => (
                <span className="meta-chip" key={bit}>
                  {bit}
                </span>
              ))}
              {anime.airingStatus && <span className="meta-chip meta-chip-status">{anime.airingStatus}</span>}
              {typeof anime.score === 'number' && anime.score > 0 && (
                <span className="meta-chip meta-chip-score" title="Community score (MyAnimeList via Tenrai)">
                  <Star size={12} aria-hidden="true" fill="currentColor" /> {anime.score.toFixed(2)}
                </span>
              )}
              {anime.source === 'manual' && <span className="meta-chip meta-chip-manual">Manual entry</span>}
            </div>
          )}

          {anime.genres && anime.genres.length > 0 && (
            <div className="chip-row" aria-label="Genres">
              {anime.genres.map((genre) => (
                <span key={genre} className="chip chip-static">
                  {genre}
                </span>
              ))}
            </div>
          )}

          {anime.studios && anime.studios.length > 0 && (
            <p className="detail-studios">
              <Building2 size={14} aria-hidden="true" /> {anime.studios.join(', ')}
            </p>
          )}

          {synopsis && <p className="detail-synopsis">{synopsis}</p>}

          {/* Broadcast information — provider-supplied slot, never a fake confirmed date */}
          {showBroadcast && (
            <div className="broadcast-box" role="note">
              <div className="broadcast-head">
                <Tv size={15} aria-hidden="true" /> <strong>Broadcast slot</strong>
                <span className="broadcast-provider">MyAnimeList via Tenrai</span>
              </div>
              {broadcastSlot ? (
                <p className="broadcast-slot">
                  {broadcastSlot}
                  {anime.broadcastTimezone ? ` (${anime.broadcastTimezone})` : ''}
                </p>
              ) : (
                <p className="muted-note">No schedule information is available for this title from the provider.</p>
              )}
              <p className="broadcast-caption">
                General weekly slot as reported by the provider — not a confirmed next-episode release date. Slots can
                shift; check the source link for changes.
              </p>
            </div>
          )}

          {anime.sourceUrl && (
            <a className="text-link" href={anime.sourceUrl} target="_blank" rel="noreferrer noopener">
              View on MyAnimeList <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}

          {/* Tracking */}
          {entry ? (
            <TrackingPanel anime={anime} entry={entry} />
          ) : (
            <section className="panel add-panel" aria-labelledby="add-heading">
              <h2 id="add-heading" className="panel-title">
                Track this anime
              </h2>
              <p className="muted-note">Choose where “{anime.title}” goes. You can change it any time.</p>
              <div className="add-status-grid">
                {STATUS_ORDER.map((status: TrackingStatus) => (
                  <button
                    key={status}
                    type="button"
                    className="btn btn-ghost add-status-btn"
                    onClick={() => {
                      const { created } = addToLibrary(anime, status);
                      toast(
                        created
                          ? `Added “${anime.title}” as ${STATUS_LABELS[status]}.`
                          : `“${anime.title}” is already in your library.`,
                      );
                    }}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Source line for honesty about data provenance */}
      <p className="muted-note attribution-line">
        <Flame size={12} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 4 }} />
        {anime.source === 'manual'
          ? 'This entry was added manually — metadata shown is yours, not from a catalog.'
          : 'Catalog data belongs to MyAnimeList and may be incomplete. Episode counts and scores are the provider’s, not ours.'}
        {anime.synonyms && anime.synonyms.length > 0 && (
          <>
            <br />
            Also known as: {anime.synonyms.slice(0, 5).join(' · ')}
          </>
        )}
      </p>
    </div>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
