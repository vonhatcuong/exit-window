import { count } from './format.js';

const HOUR_MS = 3_600_000;
const NONE = 'Not tracked yet — history starts now';

/** One line for the overview from `/api/history`: how far back this token's stored history reaches. */
export function historyLine(summary, now = Date.now()) {
  const data = summary?.data;
  if (!data?.prices?.rows) return NONE;
  const starts = [data.prices.first, data.trades.first].map(value => Date.parse(value)).filter(Number.isFinite);
  const hours = Math.floor((now - Math.min(...starts)) / HOUR_MS);
  if (hours < 1 && !summary.tracked) return NONE;
  const span = hours < 1 ? 'under an hour' : hours < 48 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${Math.floor(hours / 24)} days`;
  return `History: ${span} · ${count(data.trades.rows)} trades · ${count(data.quotes.rows)} quotes`;
}
