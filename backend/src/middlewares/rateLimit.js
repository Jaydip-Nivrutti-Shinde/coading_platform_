const redisClient = require('../config/redis');

function rateLimit({ name, limit, windowSeconds, byUser = false }) {
  return async (req, res, next) => {
    if (!redisClient.isReady)
      return res.status(503).json({ message: 'Request protection is temporarily unavailable.' });
    const identity = byUser && req.user?._id
      ? `user:${req.user._id}`
      : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const key = `rate:${name}:${identity}`;
    try {
      const count = await redisClient.incr(key);
      if (count === 1) await redisClient.expire(key, windowSeconds);
      const ttl = Math.max(1, await redisClient.ttl(key));
      res.setHeader('RateLimit-Limit', String(limit));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - count)));
      if (count > limit) {
        res.setHeader('Retry-After', String(ttl));
        return res.status(429).json({ message: 'Too many requests. Please wait before trying again.' });
      }
      return next();
    } catch {
      return res.status(503).json({ message: 'Request protection is temporarily unavailable.' });
    }
  };
}

module.exports = rateLimit;
