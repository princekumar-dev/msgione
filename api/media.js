import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { LRUCache } from 'lru-cache';
import { Post, Story, MediaAsset } from '../models.js';
import { verifySignedMediaUrl } from './mediaHelper.js';

const mediaCache = new LRUCache({
  max: 300,
  maxSize: 96 * 1024 * 1024,
  sizeCalculation: (entry) => entry.buffer.byteLength,
  ttl: 1000 * 60 * 60,
});
const pendingMedia = new Map();

export async function warmMediaAssetCache(limit = 30) {
  const assets = await MediaAsset.find({})
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select('kind recordId mediaIndex dataUrl')
    .lean();

  for (const asset of assets) {
    const cacheKey = `${asset.kind}:${asset.recordId}:${asset.mediaIndex}:1440`;
    if (mediaCache.has(cacheKey)) continue;
    const source = typeof asset.dataUrl === 'string'
      ? asset.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/)
      : null;
    if (!source) continue;
    const buf = Buffer.from(source[2], 'base64');
    if (!buf.length || buf.length > 20 * 1024 * 1024) continue;
    let buffer = buf;
    let contentType = source[1];
    if (contentType !== 'image/webp' && contentType !== 'image/gif' && contentType !== 'image/svg+xml') {
      buffer = await sharp(buf, { limitInputPixels: 40000000 })
        .rotate()
        .resize({ width: 1440, height: 1920, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78, effort: 2 })
        .toBuffer();
      contentType = 'image/webp';
    }
    mediaCache.set(cacheKey, {
      buffer,
      contentType,
      etag: `"${createHash('sha256').update(buffer).digest('hex')}"`,
    });
  }
}

export default async function mediaHandler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const match = req.path.match(/^\/(post|story)\/([a-f\d]{24})\/(\d+)$/i);
  if (!match) return res.status(404).end();

  const [, kind, recordId, rawIndex] = match;
  const mediaIndex = Number(rawIndex);
  const expiresAt = Number(req.query.expires);
  const signature = req.query.signature;
  if (!verifySignedMediaUrl(kind, recordId, mediaIndex, expiresAt, signature)) {
    return res.status(403).end();
  }

  try {
    const requestedWidth = Number(req.query.w);
    const targetWidth = Number.isFinite(requestedWidth) && requestedWidth > 0
      ? Math.min(1440, Math.max(120, Math.round(requestedWidth)))
      : 1440;
    const cacheKey = `${kind}:${recordId}:${mediaIndex}:${targetWidth}`;
    let cached = mediaCache.get(cacheKey);
    if (!cached) {
      const asset = await MediaAsset.findOne({ kind, recordId, mediaIndex }).select('dataUrl').lean();
      let dataUrl = asset?.dataUrl;
      if (!dataUrl) {
        if (kind === 'post') {
          const post = await Post.findById(recordId).select('media').lean();
          dataUrl = post?.media?.[mediaIndex]?.url;
        } else {
          if (mediaIndex !== 0) return res.status(404).end();
          const story = await Story.findById(recordId).select('mediaUrl expiresAt').lean();
          if (!story || story.expiresAt <= new Date()) return res.status(404).end();
          dataUrl = story.mediaUrl;
        }
      } else if (kind === 'story') {
        const story = await Story.findById(recordId).select('expiresAt').lean();
        if (!story || story.expiresAt <= new Date()) return res.status(404).end();
      }

      const source = typeof dataUrl === 'string'
        ? dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/)
        : null;
      if (!source) return res.status(404).end();

      const original = Buffer.from(source[2], 'base64');
      if (!original.length || original.length > 20 * 1024 * 1024) return res.status(413).end();

      const cachePromise = pendingMedia.get(cacheKey) || (async () => {
        let buffer = original;
        let contentType = source[1];
        if (contentType !== 'image/gif' && contentType !== 'image/svg+xml') {
          buffer = await sharp(original, { limitInputPixels: 40000000 })
            .rotate()
            .resize({ width: targetWidth, height: Math.round(targetWidth * 1.35), fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 78, effort: 2 })
            .toBuffer();
          contentType = 'image/webp';
        }
        return {
          buffer,
          contentType,
          etag: `"${createHash('sha256').update(buffer).digest('hex')}"`,
        };
      })();
      pendingMedia.set(cacheKey, cachePromise);
      try {
        cached = await cachePromise;
        mediaCache.set(cacheKey, cached);
      } finally {
        if (pendingMedia.get(cacheKey) === cachePromise) pendingMedia.delete(cacheKey);
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Content-Length', cached.buffer.length);
    res.setHeader('ETag', cached.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers['if-none-match'] === cached.etag) return res.status(304).end();
    return res.send(cached.buffer);
  } catch (error) {
    console.error('Media delivery error:', error);
    return res.status(500).json({ success: false, error: 'Could not load media' });
  }
}
