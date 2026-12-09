/** Display dates are stored as noon US Eastern on that day, so the day never shifts in any reader's time zone. */
export const EFFECTIVE_DATE = `CASE WHEN display_date IS NOT NULL THEN (display_date + time '12:00') AT TIME ZONE 'America/New_York' ELSE posted_at END`;
/** Today's date in US Eastern, as YYYY-MM-DD. */
export function todayEastern() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); }
/** Accepts 'YYYY-MM-DD' up to today (with a day of slack for time zones); anything else means "no custom date". */
export function parseDisplayDate(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(v + 'T12:00:00Z'); if (isNaN(d.getTime()) || d.getUTCFullYear() < 1990) return null;
  const max = new Date(todayEastern() + 'T12:00:00Z'); max.setUTCDate(max.getUTCDate() + 1);
  return d <= max ? v : null;
}
/** A post is backdated when its display date is before today. Backdated posts never send email or push. */
export const isBackdated = (d: string | null) => !!d && d < todayEastern();
