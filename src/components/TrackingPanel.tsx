import { useEffect, useState, type KeyboardEvent } from 'react';
import { ExternalLink, Heart, Trash2, TriangleAlert, X } from 'lucide-react';
import type { AnimeMetadata, LibraryEntry, TrackingStatus } from '../types';
import {
  exceedsKnownTotal,
  STATUS_LABELS,
  STATUS_ORDER,
} from '../domain/library';
import { useApp } from '../state/AppContext';
import { ProgressStepper } from './ProgressStepper';
import { StatusBadge } from './StatusBadge';
import { ConfirmDialog } from './ConfirmDialog';

interface TrackingPanelProps {
  anime: AnimeMetadata;
  entry: LibraryEntry;
}

const RATING_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

/** Full tracking editor for an entry that is in the user's library. */
export function TrackingPanel({ anime, entry }: TrackingPanelProps) {
  const {
    setStatus,
    setProgress,
    toggleFavorite,
    setRating,
    patchEntry,
    removeEntry,
    toast,
  } = useApp();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [notesDraft, setNotesDraft] = useState(entry.notes);
  const [tagDraft, setTagDraft] = useState('');

  // Keep the local notes draft in sync if the entry changes elsewhere (e.g. import).
  useEffect(() => {
    setNotesDraft(entry.notes);
  }, [entry.notes]);

  const total = typeof anime.totalEpisodes === 'number' && anime.totalEpisodes > 0 ? anime.totalEpisodes : null;
  const pct = total ? Math.min(100, Math.round((entry.episodesWatched / total) * 100)) : null;
  const overTotal = exceedsKnownTotal(entry, anime);

  const commitTags = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    patchEntry(entry.animeId, { tags: [...entry.tags, ...incoming] });
    setTagDraft('');
  };

  const onTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitTags(tagDraft);
    } else if (event.key === 'Backspace' && tagDraft === '' && entry.tags.length > 0) {
      patchEntry(entry.animeId, { tags: entry.tags.slice(0, -1) });
    }
  };

  const startedSet = Boolean(entry.startedOn);
  const completedSet = Boolean(entry.completedOn);

  return (
    <section className="panel tracking-panel" aria-labelledby="tracking-heading">
      <div className="panel-head">
        <h2 id="tracking-heading" className="panel-title">
          Your tracking
        </h2>
        <div className="panel-head-actions">
          <button
            type="button"
            className={`icon-btn favorite-btn${entry.isFavorite ? ' is-favorite' : ''}`}
            onClick={() => toggleFavorite(entry.animeId)}
            aria-pressed={entry.isFavorite}
            aria-label={entry.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
            title={entry.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
          >
            <Heart size={19} aria-hidden="true" fill={entry.isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="icon-btn danger-ghost"
            onClick={() => setConfirmRemove(true)}
            aria-label="Remove from library"
            title="Remove from library"
          >
            <Trash2 size={19} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Status */}
      <fieldset className="status-fieldset">
        <legend className="field-legend">Status</legend>
        <div className="status-segment" role="group" aria-label="Tracking status">
          {STATUS_ORDER.map((status: TrackingStatus) => (
            <button
              key={status}
              type="button"
              className={`status-segment-btn${entry.status === status ? ' active' : ''}`}
              aria-pressed={entry.status === status}
              onClick={() => setStatus(entry.animeId, status)}
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Progress */}
      <div className="field">
        <div className="field-inline">
          <span className="field-legend" id={`progress-label-${entry.animeId}`}>
            Episodes watched
          </span>
          <StatusBadge status={entry.status} />
        </div>
        <ProgressStepper
          value={entry.episodesWatched}
          onChange={(v) => setProgress(entry.animeId, v)}
          label="Episodes watched"
          total={total}
          id={`progress-${entry.animeId}`}
        />
        {total !== null && (
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={Math.min(entry.episodesWatched, total)}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label={`Progress: ${entry.episodesWatched} of ${total} episodes`}
          >
            <div className="progress-fill" style={{ width: `${pct ?? 0}%` }} />
          </div>
        )}
        {overTotal && (
          <p className="progress-warning" role="status">
            <TriangleAlert size={14} aria-hidden="true" /> Saved progress ({entry.episodesWatched}) exceeds the known
            total of {total} episodes. It was kept — adjust it whenever you're sure.
          </p>
        )}
      </div>

      {/* Rating + rewatch */}
      <div className="field-row">
        <div className="field">
          <label htmlFor={`rating-${entry.animeId}`}>Your rating</label>
          <select
            id={`rating-${entry.animeId}`}
            className="text-input"
            value={entry.userRating ?? ''}
            onChange={(e) => setRating(entry.animeId, e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">Not rated</option>
            {RATING_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} / 10
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="field-legend" id={`rewatch-label-${entry.animeId}`}>
            Rewatches
          </span>
          <ProgressStepper
            value={entry.rewatchCount}
            onChange={(v) => patchEntry(entry.animeId, { rewatchCount: v })}
            label="Rewatches"
            id={`rewatch-${entry.animeId}`}
          />
        </div>
      </div>

      {/* Dates */}
      <div className="field-row">
        <div className="field">
          <label htmlFor={`started-${entry.animeId}`}>
            Started on {!startedSet && <span className="field-optional">(auto-set when you mark Watching)</span>}
          </label>
          <input
            id={`started-${entry.animeId}`}
            className="text-input"
            type="date"
            value={entry.startedOn ?? ''}
            onChange={(e) => patchEntry(entry.animeId, { startedOn: e.target.value === '' ? null : e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`completed-${entry.animeId}`}>
            Completed on {!completedSet && <span className="field-optional">(auto-set when you mark Completed)</span>}
          </label>
          <input
            id={`completed-${entry.animeId}`}
            className="text-input"
            type="date"
            value={entry.completedOn ?? ''}
            onChange={(e) => patchEntry(entry.animeId, { completedOn: e.target.value === '' ? null : e.target.value })}
          />
        </div>
      </div>

      {/* Tags */}
      <div className="field">
        <label htmlFor={`tags-${entry.animeId}`}>Tags</label>
        <div className="tag-editor">
          {entry.tags.map((tag) => (
            <span key={tag} className="tag-chip">
              {tag}
              <button
                type="button"
                className="tag-remove"
                aria-label={`Remove tag ${tag}`}
                onClick={() => patchEntry(entry.animeId, { tags: entry.tags.filter((t) => t !== tag) })}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ))}
          <input
            id={`tags-${entry.animeId}`}
            className="tag-input"
            value={tagDraft}
            placeholder={entry.tags.length ? '' : 'e.g. masterpiece, 2026, with-friends'}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={onTagKeyDown}
            onBlur={() => commitTags(tagDraft)}
            aria-describedby={`tags-hint-${entry.animeId}`}
          />
        </div>
        <p className="field-hint" id={`tags-hint-${entry.animeId}`}>
          Press Enter or comma to add a tag.
        </p>
      </div>

      {/* Notes */}
      <div className="field">
        <label htmlFor={`notes-${entry.animeId}`}>
          Notes <span className="field-optional">(private, saved on this device)</span>
        </label>
        <textarea
          id={`notes-${entry.animeId}`}
          className="text-input notes-area"
          rows={3}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onBlur={() => {
            if (notesDraft !== entry.notes) {
              patchEntry(entry.animeId, { notes: notesDraft });
              toast('Notes saved.');
            }
          }}
        />
      </div>

      {anime.sourceUrl && (
        <a className="text-link" href={anime.sourceUrl} target="_blank" rel="noreferrer noopener">
          View on MyAnimeList <ExternalLink size={13} aria-hidden="true" />
        </a>
      )}

      {confirmRemove && (
        <ConfirmDialog
          title="Remove from library?"
          body={
            <>
              <p>
                <strong>{anime.title}</strong> will be removed from your library, including your progress (
                {entry.episodesWatched} {entry.episodesWatched === 1 ? 'episode' : 'episodes'}), rating, notes and tags.
              </p>
              <p>This cannot be undone — export a backup from Settings first if you want to keep it.</p>
            </>
          }
          confirmLabel="Remove entry"
          danger
          onConfirm={() => removeEntry(entry.animeId)}
          onClose={() => setConfirmRemove(false)}
        />
      )}
    </section>
  );
}
