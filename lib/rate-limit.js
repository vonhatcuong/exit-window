const IDLE_MS = 10 * 60_000;
const MAX_BUCKETS = 10_000;

export function createRateLimiter({ capacity = 30, refillPerSecond = 0.5, now = Date.now } = {}) {
  const buckets = new Map();
  function take(key) {
    const time = now();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { tokens: capacity, updated: time };
      buckets.set(key, bucket);
      if (buckets.size > MAX_BUCKETS) {
        for (const [id, item] of buckets) if (time - item.updated > IDLE_MS) buckets.delete(id);
      }
    }
    bucket.tokens = Math.min(capacity, bucket.tokens + (time - bucket.updated) / 1000 * refillPerSecond);
    bucket.updated = time;
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, retryAfter: 0 };
    }
    return { allowed: false, retryAfter: refillPerSecond > 0 ? Math.ceil((1 - bucket.tokens) / refillPerSecond) : 60 };
  }
  return { take };
}

// The service runs behind Caddy, which replaces x-forwarded-for with the connecting client address.
export function clientIp(request) {
  const forwarded = request.headers['x-forwarded-for'];
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return first || request.socket?.remoteAddress || 'unknown';
}
