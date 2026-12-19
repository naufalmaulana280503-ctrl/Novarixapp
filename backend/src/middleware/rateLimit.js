const createRateLimit = ({ windowMs, max, message = { message: 'Too many requests' }, keyGenerator } = {}) => {
  const window = Number(windowMs);
  const limit = Number(max);
  if (!Number.isFinite(window) || window < 1 || !Number.isInteger(limit) || limit < 1) {
    throw new TypeError('Rate limiter requires a positive windowMs and integer max');
  }
  const buckets = new Map();
  let lastCleanup = 0;

  return (req, res, next) => {
    const now = Date.now();
    if (now - lastCleanup > Math.min(window, 60_000)) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
      lastCleanup = now;
    }
    const key = String((keyGenerator && keyGenerator(req)) || req.ip || req.socket?.remoteAddress || 'unknown');
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= 10_000 && !buckets.has(key)) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      bucket = { count: 0, resetAt: now + window };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - bucket.count)));
    const secondsUntilReset = String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)));
    res.setHeader('RateLimit-Reset', secondsUntilReset);
    if (bucket.count > limit) {
      res.setHeader('Retry-After', secondsUntilReset);
      return res.status(429).json(message);
    }
    return next();
  };
};

module.exports = createRateLimit;
