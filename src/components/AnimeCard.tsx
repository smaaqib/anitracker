import { Link } from 'react-router-dom';
import { Check, Plus, Star } from 'lucide-react';
import type { AnimeMetadata } from '../types';
import { Poster } from './Poster';

interface AnimeCardProps {
  anime: AnimeMetadata;
  /** When true, show an "In library" chip instead of the add button. */
  tracked: boolean;
  onQuickAdd?: (anime: AnimeMetadata) => void;
}

/** Card used in Discover results and recommendation shelves. */
export function AnimeCard({ anime, tracked, onQuickAdd }: AnimeCardProps) {
  const meta = [anime.format, anime.startYear ? String(anime.startYear) : null].filter(Boolean).join(' · ');
  return (
    <article className="anime-card">
      <Link to={`/anime/${anime.id}`} className="anime-card-poster-link" aria-label={`Open details for ${anime.title}`}>
        <Poster imageUrl={anime.imageUrl} title={anime.title} seed={anime.id} />
      </Link>
      <div className="anime-card-body">
        <Link to={`/anime/${anime.id}`} className="anime-card-title" title={anime.title}>
          {anime.title}
        </Link>
        <div className="anime-card-meta">{meta || 'Format unknown'}</div>
        <div className="anime-card-foot">
          {typeof anime.score === 'number' && anime.score > 0 ? (
            <span className="score-chip" title="Community score (MyAnimeList via Tenrai)">
              <Star size={13} aria-hidden="true" fill="currentColor" /> {anime.score.toFixed(2)}
            </span>
          ) : (
            <span className="score-chip score-chip-empty">No score yet</span>
          )}
          {tracked ? (
            <span className="tracked-chip">
              <Check size={13} aria-hidden="true" /> In library
            </span>
          ) : (
            onQuickAdd && (
              <button
                type="button"
                className="btn btn-small btn-primary"
                onClick={() => onQuickAdd(anime)}
                aria-label={`Add ${anime.title} to library as Plan to Watch`}
              >
                <Plus size={14} aria-hidden="true" /> Add
              </button>
            )
          )}
        </div>
      </div>
    </article>
  );
}
