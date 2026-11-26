import { useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { createLocalAnimeId } from '../catalog/jikan';
import { useApp } from '../state/AppContext';
import { STATUS_LABELS, STATUS_ORDER } from '../domain/library';
import type { AnimeMetadata, TrackingStatus } from '../types';

const FORMATS = ['TV', 'Movie', 'OVA', 'ONA', 'Special', 'Music', 'Web', 'Other'];

interface ManualAddModalProps {
  onClose: () => void;
  /** Called with the new anime id after it is added to the library. */
  onAdded?: (animeId: string) => void;
}

/**
 * Manual entry path for anime the catalog can't find — or when the catalog is
 * unavailable. Creates a local-only record (id `local:<uuid>`) that can never
 * collide with a catalog id.
 */
export function ManualAddModal({ onClose, onAdded }: ManualAddModalProps) {
  const { addToLibrary, toast } = useApp();
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState('');
  const [episodes, setEpisodes] = useState('');
  const [year, setYear] = useState('');
  const [genres, setGenres] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [status, setStatus] = useState<TrackingStatus>('planned');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('A title is required.');
      return;
    }
    const totalEpisodes = Number(episodes);
    const startYear = Number(year);
    const genreList = genres
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
      .slice(0, 12);

    const anime: AnimeMetadata = {
      id: createLocalAnimeId(),
      source: 'manual',
      title: trimmedTitle,
      format: format || undefined,
      totalEpisodes: Number.isFinite(totalEpisodes) && totalEpisodes > 0 ? Math.floor(totalEpisodes) : null,
      startYear: Number.isFinite(startYear) && startYear >= 1900 && startYear <= 2200 ? Math.floor(startYear) : null,
      genres: genreList.length ? genreList : undefined,
      synopsis: synopsis.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      sourceUrl: null,
      lastFetchedAt: null,
    };
    addToLibrary(anime, status);
    toast(`Added “${anime.title}” to your library.`);
    onAdded?.(anime.id);
    onClose();
  };

  return (
    <Modal
      title="Add anime manually"
      onClose={onClose}
      maxWidth={520}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="manual-add-form" className="btn btn-primary">
            Add to library
          </button>
        </>
      }
    >
      <form id="manual-add-form" onSubmit={submit} className="form-stack">
        <p className="form-hint">
          Use this when the catalog can't find a title or is unavailable. Only the title is required;
          everything else can be filled in later.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <label htmlFor="manual-title">Title *</label>
          <input
            id="manual-title"
            className="text-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Some Obscure ONA"
            required
            autoFocus
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="manual-format">Format</label>
            <select id="manual-format" className="text-input" value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="">Unknown</option>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="manual-episodes">Total episodes</label>
            <input
              id="manual-episodes"
              className="text-input"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="Leave empty if unknown"
              value={episodes}
              onChange={(e) => setEpisodes(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="manual-year">Year</label>
            <input
              id="manual-year"
              className="text-input"
              type="number"
              inputMode="numeric"
              min={1900}
              max={2200}
              placeholder="e.g. 2024"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="manual-genres">Genres <span className="field-optional">(comma separated)</span></label>
          <input
            id="manual-genres"
            className="text-input"
            value={genres}
            onChange={(e) => setGenres(e.target.value)}
            placeholder="e.g. Slice of Life, Fantasy"
          />
        </div>
        <div className="field">
          <label htmlFor="manual-synopsis">Synopsis <span className="field-optional">(optional)</span></label>
          <textarea
            id="manual-synopsis"
            className="text-input"
            rows={3}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="manual-image">Poster URL <span className="field-optional">(optional)</span></label>
          <input
            id="manual-image"
            className="text-input"
            type="url"
            placeholder="https://…"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="manual-status">Add to list</label>
          <select
            id="manual-status"
            className="text-input"
            value={status}
            onChange={(e) => setStatus(e.target.value as TrackingStatus)}
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </form>
    </Modal>
  );
}
