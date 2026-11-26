/** Small date/number formatting helpers shared by views. */

const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffSec = Math.round((Date.now() - then) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return 'just now';
  if (abs < 3600) return RELATIVE.format(-Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return RELATIVE.format(-Math.round(diffSec / 3600), 'hour');
  if (abs < 86400 * 30) return RELATIVE.format(-Math.round(diffSec / 86400), 'day');
  if (abs < 86400 * 365) return RELATIVE.format(-Math.round(diffSec / (86400 * 30)), 'month');
  return RELATIVE.format(-Math.round(diffSec / (86400 * 365)), 'year');
}

const DATE_FMT = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric' });

/** Format a YYYY-MM-DD date defensively (as a local calendar date, not UTC). */
export function formatDateLong(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return Number.isNaN(date.getTime()) ? dateStr : DATE_FMT.format(date);
}

export function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return DATE_FMT.format(date);
}
