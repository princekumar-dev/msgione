import { createHmac, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { User } from '../models.js';

const MEDIA_URL_BUCKET_SECONDS = 24 * 60 * 60;

function mediaSignature(kind, recordId, mediaIndex, expiresAt) {
  const secret = process.env.JWT_SECRET || 'msgione-default-secret-change-in-production';
  return createHmac('sha256', secret)
    .update(`${kind}:${recordId}:${mediaIndex}:${expiresAt}`)
    .digest('hex');
}

function toSignedMediaUrl(kind, recordId, mediaIndex, value) {
  if (!recordId || typeof value !== 'string' || !value.startsWith('data:image/')) return value;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = Math.floor(now / MEDIA_URL_BUCKET_SECONDS) * MEDIA_URL_BUCKET_SECONDS + MEDIA_URL_BUCKET_SECONDS * 2;
  const signature = mediaSignature(kind, recordId, mediaIndex, expiresAt);
  return `/api/media/${kind}/${recordId}/${mediaIndex}?expires=${expiresAt}&signature=${signature}`;
}

export function verifySignedMediaUrl(kind, recordId, mediaIndex, expiresAt, signature) {
  if (
    !['post', 'story'].includes(kind) ||
    !/^[a-f\d]{24}$/i.test(recordId) ||
    !Number.isInteger(mediaIndex) ||
    mediaIndex < 0 ||
    !Number.isInteger(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000) ||
    typeof signature !== 'string' ||
    !/^[a-f\d]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = Buffer.from(mediaSignature(kind, recordId, mediaIndex, expiresAt), 'hex');
  const provided = Buffer.from(signature, 'hex');
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function sanitizePostMedia(post) {
  if (!post || typeof post !== 'object') return post;
  const record = typeof post.toObject === 'function' ? post.toObject() : post;
  const recordId = record._id || record.id;
  if (!Array.isArray(record.media)) return record;
  return {
    ...record,
    media: record.media.map((item, index) => ({
      ...item,
      url: toSignedMediaUrl('post', recordId, index, item.url),
    })),
  };
}

export function sanitizeStoryMedia(story) {
  if (!story || typeof story !== 'object') return story;
  const record = typeof story.toObject === 'function' ? story.toObject() : story;
  return {
    ...record,
    mediaUrl: toSignedMediaUrl('story', record._id || record.id, 0, record.mediaUrl),
  };
}

function toUserMediaUrl(kind, userId, mediaValue, versionDate) {
  const mediaPath = `/api/users/${kind}/${userId}`;
  if (!mediaValue || !userId) return '';
  if (
    mediaValue.startsWith('http://') ||
    mediaValue.startsWith('https://') ||
    mediaValue.startsWith(`/api/users/${kind}/`)
  ) {
    return mediaValue;
  }
  const v = versionDate ? new Date(versionDate).getTime() : 1;
  return `${mediaPath}?v=${Number.isFinite(v) ? v : 1}`;
}

export function toAvatarUrl(userId, photoValue, versionDate) {
  return toUserMediaUrl('avatar', userId, photoValue, versionDate);
}

export function toCoverUrl(userId, coverValue, versionDate) {
  return toUserMediaUrl('cover', userId, coverValue, versionDate);
}

function mediaUrlExpression(field, kind) {
  const source = `$${field}`;
  const hasMedia = {
    $and: [
      { $eq: [{ $type: source }, 'string'] },
      { $ne: [source, ''] },
    ],
  };
  const isUrl = {
    $regexMatch: {
      input: source,
      regex: '^(https?://|/api/users/(avatar|cover)/)',
    },
  };

  return {
    $cond: [
      hasMedia,
      {
        $cond: [
          isUrl,
          source,
          {
            $concat: [
              `/api/users/${kind}/`,
              { $toString: '$_id' },
              '?v=',
              { $toString: { $toLong: { $ifNull: ['$updatedAt', '$createdAt'] } } },
            ],
          },
        ],
      },
      '',
    ],
  };
}

export function userMediaProjectionStages() {
  return [
    {
      $set: {
        profilePhoto: mediaUrlExpression('profilePhoto', 'avatar'),
        coverPhoto: mediaUrlExpression('coverPhoto', 'cover'),
      },
    },
    { $unset: 'password' },
  ];
}

export async function fetchUserMediaProfiles(userIds) {
  const ids = [...new Set(userIds.map((id) => String(id)).filter((id) => mongoose.Types.ObjectId.isValid(id)))]
    .map((id) => new mongoose.Types.ObjectId(id));
  if (ids.length === 0) return new Map();

  const users = await User.aggregate([
    { $match: { _id: { $in: ids } } },
    ...userMediaProjectionStages(),
    { $project: { _id: 1, name: 1, role: 1, department: 1, batch: 1, updatedAt: 1, profilePhoto: 1, e2eePublicKey: 1 } },
  ]);
  return new Map(users.map((user) => [String(user._id), user]));
}

export function attachPostUserMedia(post, userProfiles) {
  const authorId = post.authorId?._id || post.authorId;
  const author = userProfiles.get(String(authorId));
  return {
    ...post,
    authorId: author || post.authorId,
    authorPhoto: author?.profilePhoto || '',
    comments: Array.isArray(post.comments)
      ? post.comments.map((comment) => ({
          ...comment,
          userPhoto: userProfiles.get(String(comment.userId))?.profilePhoto || '',
        }))
      : post.comments,
  };
}

export function sanitizeUserMedia(user) {
  if (!user || typeof user !== 'object') return user;
  const record = typeof user.toObject === 'function' ? user.toObject() : user;
  const userId = record._id || record.id;
  if (!userId) return user;
  const versionDate = record.updatedAt || record.createdAt;
  const next = { ...record };
  if (record.profilePhoto) {
    next.profilePhoto = toAvatarUrl(userId, record.profilePhoto, versionDate);
  }
  if (record.coverPhoto) {
    next.coverPhoto = toCoverUrl(userId, record.coverPhoto, versionDate);
  }
  return next;
}

export function sanitizeAuthorAvatar(doc) {
  if (!doc) return doc;
  const authorObj = typeof doc.authorId === 'object' && doc.authorId !== null ? doc.authorId : null;
  const authorId = authorObj?._id || doc.authorId;
  const versionDate = authorObj?.updatedAt || doc.updatedAt || doc.createdAt;
  const next = { ...doc };
  if (authorObj) {
    next.authorId = sanitizeUserMedia(authorObj);
    if (authorObj.name) next.authorName = authorObj.name;
  }
  if (next.authorPhoto) {
    next.authorPhoto = toAvatarUrl(authorId, next.authorPhoto, versionDate);
  }
  if (Array.isArray(next.comments)) {
    next.comments = next.comments.map((comment) => ({
      ...comment,
      userPhoto: toAvatarUrl(comment.userId, comment.userPhoto, comment.createdAt),
    }));
  }
  return next;
}

export async function compressImageDataUrl(dataUrl, { width = 1440, height = 1920, quality = 80 } = {}) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return dataUrl;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return dataUrl;
  const mime = match[1];
  if (mime === 'image/gif' || mime === 'image/svg+xml') return dataUrl;
  try {
    const input = Buffer.from(match[2], 'base64');
    if (!input.length || input.length > 20 * 1024 * 1024) return dataUrl;
    const out = await sharp(input, { limitInputPixels: 40000000 })
      .rotate()
      .resize({ width, height, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 2 })
      .toBuffer();
    if (mime === 'image/webp' && out.length >= input.length) return dataUrl;
    return `data:image/webp;base64,${out.toString('base64')}`;
  } catch {
    return dataUrl;
  }
}
