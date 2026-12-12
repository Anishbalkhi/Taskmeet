// Small in-memory request limiter for the sign-in, email and AI endpoints.
// Counts attempts per visitor and email address (or per whatever `keyBy` returns);
// resets after the window passes.
// `failuresOnly` gives the attempt back when the request succeeds, so signing in correctly never locks anyone out.
const rateLimit = ({ windowMs, max, message, keyBy, failuresOnly = false }) => {
  const hits = new Map();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs);
  sweep.unref();

  return (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const key = keyBy ? keyBy(req) : `${req.ip}|${email}`;
    const now = Date.now();

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message });
    }
    if (failuresOnly) {
      res.on('finish', () => {
        if (res.statusCode < 400 && hits.get(key) === entry) entry.count = Math.max(0, entry.count - 1);
      });
    }
    next();
  };
};

export default rateLimit;
