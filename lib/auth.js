import jwt from 'jsonwebtoken';
import { LRUCache } from 'lru-cache';
import { User } from '../models.js';

const JWT_SECRET = process.env.JWT_SECRET || 'msgione-default-secret-change-in-production';
const JWT_EXPIRY = '7d';
const authUserLookups = new Map();
const authUserCache = new LRUCache({ max: 500, ttl: 1000 * 30 });

async function findAuthUser(userId) {
  const cached = authUserCache.get(userId);
  if (cached !== undefined) return cached;

  let lookup = authUserLookups.get(userId);
  if (!lookup) {
    lookup = User.findById(userId)
      .select('_id name role isActive')
      .lean()
      .exec();
    authUserLookups.set(userId, lookup);
  }

  try {
    const user = await lookup;
    if (user) authUserCache.set(userId, user);
    return user;
  } finally {
    if (authUserLookups.get(userId) === lookup) authUserLookups.delete(userId);
  }
}

export function generateToken(user, options = {}) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      ...(options.scanPortal ? { scanPortal: options.scanPortal } : {}),
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const queryToken =
    req.method === 'GET' && req.path === '/messages/stream' && typeof req.query?.token === 'string'
      ? req.query.token
      : '';
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : queryToken;
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  try {
    const decoded = verifyToken(token);
    const user = await findAuthUser(decoded.id);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'User not found or deactivated' });
    }
    req.user = {
      id: user._id.toString(),
      name: user.name,
      role: user.role,
      isActive: user.isActive,
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'Token expired' });
    }
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    }
    next();
  };
}
