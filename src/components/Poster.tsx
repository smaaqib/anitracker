import { useState } from 'react';
import { Clapperboard } from 'lucide-react';
import { placeholderHue } from '../domain/library';

interface PosterProps {
  imageUrl?: string | null;
  title: string;
  /** Stable id used to derive a deterministic placeholder hue. */
  seed: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

/**
 * Poster image with a local, deterministic placeholder when the image is
 * missing or fails to load. Alt text is always meaningful.
 */
export function Poster({ imageUrl, title, seed, className, loading = 'lazy' }: PosterProps) {
  const [failed, setFailed] = useState(false);
  const showImage = imageUrl && !failed;
  const hue = placeholderHue(seed || title);

  if (showImage) {
    return (
      <img
        src={imageUrl}
        alt={`Poster for ${title}`}
        className={`poster ${className ?? ''}`}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div
      className={`poster poster-placeholder ${className ?? ''}`}
      role="img"
      aria-label={`No poster available for ${title}`}
      style={{
        background: `linear-gradient(160deg, hsl(${hue} 32% 30%) 0%, hsl(${hue} 30% 16%) 100%)`,
      }}
    >
      <Clapperboard size={30} aria-hidden="true" strokeWidth={1.5} />
      <span className="poster-placeholder-title">{title}</span>
    </div>
  );
}
