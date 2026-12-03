import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { connectToDatabase } from './lib/mongo.js';
import cron from 'node-cron';
import { cleanupExpiredDemoBatches } from './lib/demoDataLifecycle.js';
import mongoose from 'mongoose';
import { authenticate } from './lib/auth.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Render terminates HTTPS in a single reverse-proxy hop.
app.set('trust proxy', 1);

// Security headers via helmet
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Gzip compression for API JSON & text responses
app.use(compression());

// Rate limiting - 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 500 : 2000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later.' },
});

// CORS configuration
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : []),
];

const allowedOriginSuffixes = [
  '.vercel.app',
  '.onrender.com',
  '.devtunnels.ms',
  '.app.github.dev',
  '.github.dev',
  '.ngrok-free.app',
  '.ngrok.io',
  '.trycloudflare.com',
  '.loca.lt',
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) return callback(null, true);
    try {
      const url = new URL(origin);
      if (allowedOriginSuffixes.some((suffix) => url.hostname.endsWith(suffix))) {
        return callback(null, true);
      }
      if (
        url.hostname === 'localhost' ||
        url.hostname === '127.0.0.1' ||
        url.hostname.startsWith('192.168.') ||
        url.hostname.startsWith('10.') ||
        url.hostname.startsWith('172.')
      ) {
        return callback(null, true);
      }
    } catch (e) { /* invalid URL */ }
    return callback(new Error(`CORS not allowed for origin: ${origin}`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-User-Id', 'X-User-Role', 'X-User-Email'],
  maxAge: 86400
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Request timing & slow request logging
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  const origWriteHead = res.writeHead;
  res.writeHead = function (...args) {
    if (!res.headersSent) {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      res.setHeader('Server-Timing', `app;dur=${ms.toFixed(1)}`);
      if (ms > 1000) console.warn(`Slow request: ${req.method} ${req.originalUrl} - ${ms.toFixed(0)}ms`);
    }
    return origWriteHead.apply(this, args);
  };
  next();
});

// JWT authentication middleware — applied to all /api routes except login/signup/health & public media
app.use('/api', async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  if ((req.path === '/auth/login' || req.path === '/auth/signup') && req.method === 'POST') return next();
  if (req.path === '/health') return next();
  if (req.method === 'GET' && req.path.startsWith('/media/')) return next();
  if (req.method === 'GET' && (req.path.startsWith('/users/avatar/') || req.path.startsWith('/users/cover/'))) return next();
  authenticate(req, res, next);
});

// Security headers
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' data: https:; img-src 'self' data: https:; connect-src 'self' https: ws: wss:;");
  next();
});

// Health check
app.get('/', (req, res) => {
  res.send('msgione Backend API Server is running!');
});

// API routes
import authHandler from './api/auth.js';
import usersHandler, { warmUserMediaCache } from './api/users.js';
import postsHandler from './api/posts.js';
import connectionsHandler from './api/connections.js';
import messagesHandler from './api/messages.js';
import notificationsHandler from './api/notifications.js';
import birthdayHandler from './api/birthday.js';
import storiesHandler from './api/stories.js';
import campusHandler from './api/campus.js';
import mediaHandler, { warmMediaAssetCache } from './api/media.js';

app.get('/api/debug', (req, res) => {
  res.json({ message: 'msgione Server is running!', timestamp: new Date().toISOString(), version: '1.0.0' });
});

app.get('/api/health', (req, res) => {
  const dbState = mongoose?.connection?.readyState ?? 0;
  res.json({ ok: true, timestamp: new Date().toISOString(), dbState });
});

app.use('/api/auth', authLimiter, authHandler);
app.use('/api/users', usersHandler);
app.use('/api/posts', postsHandler);
app.use('/api/connections', connectionsHandler);
app.use('/api/messages', messagesHandler);
app.use('/api/notifications', notificationsHandler);
app.use('/api/birthday', birthdayHandler);
app.use('/api/stories', storiesHandler);
app.use('/api/campus', campusHandler);
app.use('/api/media', mediaHandler);

// Serve static files after API routes so /api/* never hits disk stat()
import path from 'path';
const publicDir = path.join(process.cwd(), 'public');
app.use(express.static(publicDir));

// Connect to MongoDB and start server
connectToDatabase()
  .then(() => {
    console.log('📊 MongoDB connected successfully');
    Promise.allSettled([warmUserMediaCache(40), warmMediaAssetCache(40)]).catch(() => {});
    const cleanupDemoBatches = async () => {
      try {
        const cleaned = await cleanupExpiredDemoBatches();
        if (cleaned > 0) console.log(`🧹 Removed ${cleaned} expired demo data batch(es)`);
      } catch (error) {
        console.error('Demo data cleanup error:', error);
      }
    };
    cleanupDemoBatches();
    cron.schedule('*/5 * * * *', cleanupDemoBatches);
  })
  .catch((err) => {
    console.error('❌ Failed to connect to MongoDB:', err.message);
  });

import fs from 'fs';
if (process.env.SSL_KEY_PATH && process.env.SSL_CERT_PATH && fs.existsSync(process.env.SSL_KEY_PATH) && fs.existsSync(process.env.SSL_CERT_PATH)) {
  const https = await import('https');
  const key = fs.readFileSync(process.env.SSL_KEY_PATH);
  const cert = fs.readFileSync(process.env.SSL_CERT_PATH);
  https.createServer({ key, cert }, app).listen(PORT, () => {
    console.log(`🚀 msgione API Server (HTTPS) listening on https://localhost:${PORT}`);
  });
} else {
  app.listen(PORT, () => {
    console.log(`🚀 msgione API Server listening on http://localhost:${PORT}`);
    console.log(`🎓 Campus network endpoints ready`);
    console.log(`👥 Student • Faculty • Alumni network live`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});
