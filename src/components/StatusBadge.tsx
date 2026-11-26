import { STATUS_LABELS } from '../domain/library';
import type { TrackingStatus } from '../types';

export function StatusBadge({ status }: { status: TrackingStatus }) {
  return (
    <span className={`status-badge status-${status}`}>
      <span className="status-dot" aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}
