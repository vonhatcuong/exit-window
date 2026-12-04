/** Pure helpers for the settings page: read the defaults form, and describe a key row. */

export const BUILT_IN = Object.freeze({ defaultSizeUsd: 5000, maxLossPct: 3, participationPct: 5, horizonHours: 24, webhookUrl: '' });

/** `{ ok: true, value }` with the payload for `PUT /api/settings`, or `{ ok: false, field, error }`. */
export function readDefaults({ size, loss, share, hours, webhook }) {
  const raw = String(size ?? '').trim();
  const amount = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) ? Number(raw.replaceAll(',', '')) : NaN;
  if (!(amount >= 100 && amount <= 10_000_000)) return { ok: false, field: 'size', error: 'Enter a position from $100 to $10,000,000.' };
  const maxLossPct = Number(loss);
  if (String(loss ?? '').trim() === '' || !(maxLossPct >= 0.5 && maxLossPct <= 20)) return { ok: false, field: 'loss', error: 'Enter a loss budget from 0.5% to 20%.' };
  const participationPct = Number(share);
  if (!Number.isInteger(participationPct) || participationPct < 1 || participationPct > 20) return { ok: false, field: 'share', error: 'Choose a participation rate from 1% to 20%.' };
  const horizonHours = Number(hours);
  if (![1, 6, 24, 72].includes(horizonHours)) return { ok: false, field: 'hours', error: 'Choose a deadline of 1, 6, 24 or 72 hours.' };
  const webhookUrl = String(webhook ?? '').trim();
  if (webhookUrl && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(webhookUrl)) return { ok: false, field: 'webhook', error: 'The webhook URL must start with https:// and name a public host.' };
  return { ok: true, value: { defaultSizeUsd: amount, maxLossPct, participationPct, horizonHours, webhookUrl } };
}

/** "today", "3 days ago" or a date, for a key's created and last-used columns. */
export function agoText(iso, now = Date.now()) {
  const time = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(time)) return 'never';
  const days = Math.floor((now - time) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(time);
}
