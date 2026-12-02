import mongoose from 'mongoose';
import { User } from '../models.js';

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
