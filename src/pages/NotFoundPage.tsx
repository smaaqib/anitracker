import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="page page-narrow">
      <div className="notice" role="status">
        <p className="eyebrow">404</p>
        <h1 className="notice-title">That page drifted off the seasonal chart</h1>
        <p className="notice-body">The link you followed doesn't match anything in Anime Tracker.</p>
        <div className="notice-actions">
          <Link to="/" className="btn btn-primary">
            Back to Dashboard
          </Link>
          <Link to="/discover" className="btn btn-ghost">
            <Compass size={16} aria-hidden="true" /> Discover anime
          </Link>
        </div>
      </div>
    </div>
  );
}
