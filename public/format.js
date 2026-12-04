const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const wholeUsdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const compactFormat = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
});
const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
const countFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const utc = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
});
const clock = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });

/** "$31,033" from $1,000 up, "$250" for round amounts, "$106.80" below that. */
export const money = value => value == null || !Number.isFinite(value) ? '—'
  : Math.abs(value) >= 1000 || Number.isInteger(value) ? wholeUsdFormat.format(value) : usdFormat.format(value);
export const compact = value => value == null || !Number.isFinite(value) ? '—' : compactFormat.format(value);
export const percent = value => value == null || !Number.isFinite(value) ? '—' : percentFormat.format(value);
export const count = value => value == null || !Number.isFinite(value) ? '—' : countFormat.format(value);
export const stampUtc = value => {
  const time = value ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? `${utc.format(time)} UTC` : '—';
};
export const clockUtc = value => {
  const time = value ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? clock.format(time) : '—';
};
export const shortAddress = value => typeof value === 'string' && value.length > 12
  ? `${value.slice(0, 4)}…${value.slice(-4)}` : value ?? '—';

/** Signed percentage such as "−0.63%" or "+1.20%". */
export function signedPercent(fraction, digits = 2) {
  if (fraction == null || !Number.isFinite(fraction)) return '—';
  const value = (fraction * 100).toFixed(digits);
  return fraction > 0 ? `+${value}%` : fraction < 0 ? `−${value.slice(1)}%` : `${value}%`;
}

export function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = text;
  return element;
}

/** Percentage points that are already 0–100, such as `priceImpactPct`: "0.06%". */
export const points = (value, digits = 2) => value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(digits)}%`;
/** Signed percentage points: "+0.07 pts" / "−0.30 pts". */
export const signedPoints = (value, digits = 2) => {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = Math.abs(value).toFixed(digits);
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${text} pts`;
};
/** "13:00" for a UTC hour of day. */
export const hourUtc = hour => Number.isInteger(hour) && hour >= 0 && hour < 24 ? `${String(hour).padStart(2, '0')}:00` : '—';
/** "in 12h 10m", "in 25m" or "now" for an ISO instant relative to `now`. */
export function relativeFuture(iso, now = Date.now()) {
  const target = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(target)) return '—';
  const minutes = Math.round((target - now) / 60_000);
  if (minutes <= 0) return 'now';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `in ${hours}h${rest ? ` ${rest}m` : ''}` : `in ${rest}m`;
}
