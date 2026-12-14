import jwt from 'jsonwebtoken';
import crypto from 'crypto';

let cachedDevSecret = null;

function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }

  if (!cachedDevSecret) {
    cachedDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn('⚠️  JWT_SECRET not set; using ephemeral dev secret for this process.');
  }
  return cachedDevSecret;
}

export function signToken(user) {
  const id = String(user.user_id || user._id);
  // Keep JWT lean (never embed base64 avatar_url inside Authorization headers)
  return jwt.sign(
    {
      user_id: id,
      email: user.email,
      name: user.name
    },
    getJwtSecret(),
    { expiresIn: '30d' }
  );
}

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = decoded;
    next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

export function createRateLimiter({ windowMs = 60_000, max = 30, keyFn = null } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = keyFn ? keyFn(req) : (req.user?.user_id || req.ip || 'anon');
    const record = hits.get(key);

    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: `Too many requests. Try again in ${retryAfterSec}s.` });
    }

    record.count += 1;
    return next();
  };
}
