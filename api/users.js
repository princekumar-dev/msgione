import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { LRUCache } from 'lru-cache';
import { User, UserMedia, Connection, Birthday, Post, Story, SkillEndorsement } from '../models.js';
import { getAlumniBadgeSummaries } from './campus.js';
import {
  attachPostUserMedia,
  compressImageDataUrl,
  fetchUserMediaProfiles,
  sanitizeAuthorAvatar,
  sanitizePostMedia,
  sanitizeUserMedia,
  toAvatarUrl,
  userMediaProjectionStages,
} from './mediaHelper.js';

// In-memory LRU cache for decoded avatar/cover images (Instagram/CDN style)
const mediaCache = new LRUCache({
  max: 300,
  maxSize: 64 * 1024 * 1024,
  sizeCalculation: (entry) => entry.buf.byteLength,
  ttl: 1000 * 60 * 15,
});
const searchCache = new LRUCache({ max: 400, ttl: 1000 * 45 });

export function clearUserSearchCache() {
  searchCache.clear();
}

export async function warmUserMediaCache(limit = 40) {
  const docs = await UserMedia.find({})
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select('userId field dataUrl updatedAt')
    .lean();

  for (const doc of docs) {
    const defaultWidth = doc.field === 'profilePhoto' ? 512 : 1800;
    const fallbackKey = `${doc.field}:${doc.userId}:latest:${defaultWidth}`;
    if (mediaCache.has(fallbackKey)) continue;
    const match = typeof doc.dataUrl === 'string'
      ? doc.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/)
      : null;
    if (!match) continue;
    const buf = Buffer.from(match[2], 'base64');
    if (!buf.length || buf.length > 20 * 1024 * 1024) continue;
    const etag = `"${createHash('sha256').update(buf).digest('hex')}"`;
    const entry = { mime: match[1], buf, etag };
    mediaCache.set(fallbackKey, entry);
    if (doc.updatedAt) {
      mediaCache.set(`${doc.field}:${doc.userId}:${new Date(doc.updatedAt).getTime()}:${defaultWidth}`, entry);
    }
  }
}

export default async function usersHandler(req, res) {
  if (req.method === 'GET' && req.path.match(/\/avatar\/([^\/]+)$/)) return serveUserMedia(req, res, 'profilePhoto');
  if (req.method === 'GET' && req.path.match(/\/cover\/([^\/]+)$/)) return serveUserMedia(req, res, 'coverPhoto');
  if (req.method === 'GET' && req.path.endsWith('/me')) return getMe(req, res);
  if (req.method === 'GET' && req.path.endsWith('/search')) return searchUsers(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)\/posts$/)) return getUserPosts(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)$/)) return getUserById(req, res);
  if (req.method === 'PUT' && req.path.endsWith('/profile')) return updateProfile(req, res);
  if (req.method === 'POST' && req.path.endsWith('/e2ee-key')) return saveE2eePublicKey(req, res);
  if (req.method === 'GET' && req.path.endsWith('/birthdays')) return getBirthdays(req, res);
  return res.status(404).json({ success: false, error: 'User endpoint not found' });
}

async function serveUserMedia(req, res, field) {
  try {
    const userId = req.path.split('/').pop();
    const version = typeof req.query.v === 'string' && req.query.v ? req.query.v : 'current';
    const requestedWidth = Number(req.query.w);
    const defaultDim = field === 'profilePhoto' ? { width: 512, height: 512 } : { width: 1800, height: 1200 };
    const targetWidth = Number.isFinite(requestedWidth) && requestedWidth > 0
      ? Math.min(defaultDim.width, Math.max(64, Math.round(requestedWidth)))
      : defaultDim.width;
    const cacheKey = `${field}:${userId}:${version}:${targetWidth}`;
    const fallbackKey = `${field}:${userId}:latest:${targetWidth}`;
    let cached = mediaCache.get(cacheKey) || (version === 'current' ? mediaCache.get(fallbackKey) : null);

    if (!cached) {
      const mediaDoc = await UserMedia.findOne({ userId, field }).select('dataUrl updatedAt').lean();
      let raw = mediaDoc?.dataUrl;
      if (!raw) {
        const user = await User.findById(userId).select(`${field} updatedAt`).lean();
        raw = user?.[field];
      }
      if (!raw) return res.status(404).end();

      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        return res.redirect(302, raw);
      }

      const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
      if (!match) return res.status(404).end();

      const mime = match[1];
      const original = Buffer.from(match[2], 'base64');
      if (!original.length || original.length > 20 * 1024 * 1024) return res.status(413).end();

      let buf = original;
      let contentType = mime;
      if (mime === 'image/webp' && targetWidth === defaultDim.width && original.length < 60 * 1024) {
        // Already pre-compressed WebP at target size — skip redundant sharp encode
      } else if (mime !== 'image/gif' && mime !== 'image/svg+xml') {
        const dimensions = field === 'profilePhoto'
          ? { width: targetWidth, height: targetWidth }
          : { width: targetWidth, height: Math.round(targetWidth * 0.67) };
        buf = await sharp(original, { limitInputPixels: 40000000 })
          .rotate()
          .resize({ ...dimensions, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 78, effort: 4 })
          .toBuffer();
        contentType = 'image/webp';
      }

      const etag = `"${createHash('sha256').update(buf).digest('hex')}"`;
      cached = { mime: contentType, buf, etag };
      mediaCache.set(cacheKey, cached);
      mediaCache.set(fallbackKey, cached);
    }

    res.setHeader(
      'Cache-Control',
      version === 'current'
        ? 'public, max-age=300, stale-while-revalidate=600'
        : 'public, max-age=31536000, immutable'
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('ETag', cached.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.headers['if-none-match'] === cached.etag) {
      return res.status(304).end();
    }

    res.setHeader('Content-Type', cached.mime);
    return res.send(cached.buf);
  } catch (error) {
    console.error('User media delivery error:', error);
    return res.status(500).end();
  }
}

async function getMe(req, res) {
  try {
    const [user] = await User.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.user.id) } },
      ...userMediaProjectionStages(),
    ]);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    return res.json({ success: true, user: sanitizeUserMedia(user) });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch profile' });
  }
}

async function searchUsers(req, res) {
  try {
    const { q, role, department, batch, skill, city, facultyEndorsed, limit = 20, skip = 0 } = req.query || {};
    const cacheKey = `${req.user.id}:${q || ''}:${role || ''}:${department || ''}:${batch || ''}:${skill || ''}:${city || ''}:${facultyEndorsed || ''}:${limit}:${skip}`;
    const cached = searchCache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const selfObjId = mongoose.Types.ObjectId.isValid(req.user.id)
      ? new mongoose.Types.ObjectId(req.user.id)
      : req.user.id;
    const filter = { isActive: true, _id: { $ne: selfObjId } };

    if (q) {
      const safeQ = String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: safeQ, $options: 'i' } },
        { email: { $regex: safeQ, $options: 'i' } },
        { department: { $regex: safeQ, $options: 'i' } },
        ...(String(q).match(/^\d+$/) ? [{ rollNumber: q }, { batch: q }] : []),
      ];
    }
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (batch) filter.batch = batch;
    if (skill) {
      const safeSkill = String(skill).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.skills = { $regex: safeSkill, $options: 'i' };
    }
    if (city) {
      const safeCity = String(city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter['location.city'] = { $regex: safeCity, $options: 'i' };
    }
    if (facultyEndorsed === 'true') {
      const endorsedStudentIds = await SkillEndorsement.distinct('studentId');
      filter._id = { ...filter._id, $in: endorsedStudentIds };
    }

    const users = await User.aggregate([
      { $match: filter },
      { $sort: { name: 1 } },
      { $skip: Number(skip) },
      { $limit: Number(limit) },
      ...userMediaProjectionStages(),
      {
        $project: {
          name: 1,
          role: 1,
          department: 1,
          batch: 1,
          section: 1,
          rollNumber: 1,
          employeeId: 1,
          graduationYear: 1,
          profession: 1,
          company: 1,
          profilePhoto: 1,
          bio: 1,
          skills: 1,
          interests: 1,
          dateOfBirth: 1,
          location: 1,
          updatedAt: 1,
          createdAt: 1,
        },
      },
    ]);

    // Add connection status for each user
    const userIds = users.map(u => u._id);
    const connections = userIds.length > 0
      ? await Connection.find({
        $or: [
          { requesterId: req.user.id, recipientId: { $in: userIds } },
          { recipientId: req.user.id, requesterId: { $in: userIds } },
        ],
      }).lean()
      : [];

    const connMap = {};
    connections.forEach(c => {
      const key = c.requesterId.toString() + ':' + c.recipientId.toString();
      const revKey = c.recipientId.toString() + ':' + c.requesterId.toString();
      connMap[key] = c.status;
      connMap[revKey] = c.status;
    });

    const [endorsements, alumniBadges] = await Promise.all([
      SkillEndorsement.find({ studentId: { $in: userIds } })
        .sort({ createdAt: -1 })
        .populate('facultyId', 'name department')
        .lean(),
      getAlumniBadgeSummaries(users.filter((u) => u.role === 'alumni').map((u) => u._id)),
    ]);
    const endorsementMap = new Map();
    endorsements.forEach((endorsement) => {
      const studentId = String(endorsement.studentId);
      if (!endorsementMap.has(studentId)) endorsementMap.set(studentId, []);
      endorsementMap.get(studentId).push({
        _id: endorsement._id,
        skill: endorsement.skill,
        note: endorsement.note,
        createdAt: endorsement.createdAt,
        faculty: endorsement.facultyId
          ? { name: endorsement.facultyId.name, department: endorsement.facultyId.department }
          : null,
      });
    });

    const enriched = users.map(u => {
      const key = req.user.id + ':' + u._id.toString();
      const alumniSummary = alumniBadges.get(String(u._id));
      return {
        ...u,
        connectionStatus: connMap[key] || null,
        isSelf: u._id.toString() === req.user.id,
        facultyEndorsements: endorsementMap.get(String(u._id)) || [],
        campusBadges: alumniSummary?.badges || [],
        campusImpact: alumniSummary?.impact || null,
      };
    });

    const payload = { success: true, users: enriched, count: enriched.length };
    searchCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ success: false, error: 'Search failed' });
  }
}

async function getUserById(req, res) {
  try {
    const userId = req.path.split('/').pop();
    const [[user], conn] = await Promise.all([
      User.aggregate([
        { $match: { _id: new mongoose.Types.ObjectId(userId) } },
        ...userMediaProjectionStages(),
      ]),
      Connection.findOne({
        $or: [
          { requesterId: req.user.id, recipientId: userId },
          { recipientId: req.user.id, requesterId: userId },
        ],
      }).lean(),
    ]);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    const facultyEndorsements = user.role === 'student'
      ? await SkillEndorsement.find({ studentId: userId })
        .sort({ createdAt: -1 })
        .populate('facultyId', 'name department')
        .lean()
      : [];
    const alumniBadges = user.role === 'alumni'
      ? getAlumniBadgeSummaries([userId])
      : Promise.resolve(new Map());
    const alumniSummary = (await alumniBadges).get(String(userId));

    return res.json({
      success: true,
      user: {
        ...sanitizeUserMedia(user),
        connectionStatus: conn ? conn.status : null,
        isSelf: userId === req.user.id,
        campusBadges: alumniSummary?.badges || [],
        campusImpact: alumniSummary?.impact || null,
        facultyEndorsements: facultyEndorsements.map((endorsement) => ({
          _id: endorsement._id,
          skill: endorsement.skill,
          note: endorsement.note,
          createdAt: endorsement.createdAt,
          faculty: endorsement.facultyId
            ? { name: endorsement.facultyId.name, department: endorsement.facultyId.department }
            : null,
        })),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
}

async function updateProfile(req, res) {
  try {
    const updates = req.body || {};
    const allowed = ['name', 'personalEmail', 'department', 'batch', 'section', 'rollNumber', 'employeeId',
      'graduationYear', 'profession', 'company', 'phoneNumber', 'bio', 'skills', 'interests', 'dateOfBirth',
      'profilePhoto', 'coverPhoto', 'location'];
    const set = {};
    Object.keys(updates).forEach(k => {
      if (allowed.includes(k)) set[k] = updates[k];
    });
    if (typeof set.profilePhoto === 'string' && set.profilePhoto.startsWith(`/api/users/avatar/${req.user.id}`)) {
      delete set.profilePhoto;
    }
    if (typeof set.coverPhoto === 'string' && set.coverPhoto.startsWith(`/api/users/cover/${req.user.id}`)) {
      delete set.coverPhoto;
    }
    set.updatedAt = new Date();
    const versionMs = set.updatedAt.getTime();
    const mediaTasks = [];
    if (typeof set.profilePhoto === 'string') {
      if (set.profilePhoto.startsWith('data:image/')) {
        const compactAvatar = await compressImageDataUrl(set.profilePhoto, { width: 512, height: 512, quality: 82 });
        mediaTasks.push(
          UserMedia.findOneAndUpdate(
            { userId: req.user.id, field: 'profilePhoto' },
            { $set: { dataUrl: compactAvatar } },
            { upsert: true }
          )
        );
        set.profilePhoto = `/api/users/avatar/${req.user.id}?v=${versionMs}`;
      } else if (set.profilePhoto === '') {
        mediaTasks.push(UserMedia.deleteOne({ userId: req.user.id, field: 'profilePhoto' }));
      }
    }
    if (typeof set.coverPhoto === 'string') {
      if (set.coverPhoto.startsWith('data:image/')) {
        const compactCover = await compressImageDataUrl(set.coverPhoto, { width: 1800, height: 1200, quality: 82 });
        mediaTasks.push(
          UserMedia.findOneAndUpdate(
            { userId: req.user.id, field: 'coverPhoto' },
            { $set: { dataUrl: compactCover } },
            { upsert: true }
          )
        );
        set.coverPhoto = `/api/users/cover/${req.user.id}?v=${versionMs}`;
      } else if (set.coverPhoto === '') {
        mediaTasks.push(UserMedia.deleteOne({ userId: req.user.id, field: 'coverPhoto' }));
      }
    }
    if (mediaTasks.length > 0) {
      await Promise.all(mediaTasks);
    }

    const existingUser = await User.findById(req.user.id).select('department profession role').lean();
    if (!existingUser) return res.status(404).json({ success: false, error: 'User not found' });

    // Keep auto-generated student degree/department headline in sync when department changes
    if (set.department && existingUser.department && set.department !== existingUser.department) {
      const currentProf = typeof set.profession === 'string' ? set.profession : (existingUser.profession || '');
      if (currentProf) {
        const escapedOld = existingUser.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const deptPattern = new RegExp(`\\b${escapedOld}\\b`, 'i');
        if (deptPattern.test(currentProf)) {
          set.profession = currentProf.replace(deptPattern, set.department);
        }
      }
    }

    const user = await User.findByIdAndUpdate(req.user.id, { $set: set }, { new: true }).select('-password').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    if (set.profilePhoto !== undefined) {
      for (const k of mediaCache.keys()) {
        if (k.startsWith(`profilePhoto:${req.user.id}:`)) mediaCache.delete(k);
      }
    }
    if (set.coverPhoto !== undefined) {
      for (const k of mediaCache.keys()) {
        if (k.startsWith(`coverPhoto:${req.user.id}:`)) mediaCache.delete(k);
      }
    }
    searchCache.clear();

    // Sync denormalized author fields on existing posts, stories, and birthdays
    const postSync = {};
    const storySync = {};
    const bdaySync = {};
    if (set.name !== undefined) {
      postSync.authorName = user.name;
      storySync.authorName = user.name;
      bdaySync.userName = user.name;
    }
    if (set.department !== undefined) {
      postSync.authorDepartment = user.department || '';
    }
    if (set.batch !== undefined) {
      postSync.authorBatch = user.batch || '';
    }
    if (set.profilePhoto !== undefined) {
      postSync.authorPhoto = user.profilePhoto || '';
      storySync.authorPhoto = user.profilePhoto || '';
      bdaySync.userPhoto = user.profilePhoto || '';
    }
    const syncTasks = [];
    if (Object.keys(postSync).length > 0) {
      syncTasks.push(Post.updateMany({ authorId: req.user.id }, { $set: postSync }));
    }
    if (Object.keys(storySync).length > 0) {
      syncTasks.push(Story.updateMany({ authorId: req.user.id }, { $set: storySync }));
    }
    if (Object.keys(bdaySync).length > 0) {
      syncTasks.push(Birthday.updateMany({ userId: req.user.id }, { $set: bdaySync }));
    }
    if (syncTasks.length > 0) {
      await Promise.all(syncTasks).catch(() => { });
    }

    return res.json({ success: true, user: sanitizeUserMedia(user) });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Update failed' });
  }
}

async function getBirthdays(req, res) {
  try {
    const now = new Date();
    const month = now.getMonth() + 1;
    const day = now.getDate();

    const birthdays = await Birthday.find({
      $expr: {
        $and: [
          { $eq: [{ $month: '$dateOfBirth' }, month] },
          { $eq: [{ $dayOfMonth: '$dateOfBirth' }, day] },
        ],
      },
    }).populate('userId', 'name role profilePhoto department batch updatedAt').lean();

    return res.json({
      success: true,
      birthdays: birthdays.map((birthday) => ({
        ...birthday,
        userId: sanitizeUserMedia(birthday.userId),
        userPhoto: toAvatarUrl(
          birthday.userId?._id || birthday.userId,
          birthday.userPhoto,
          birthday.updatedAt || birthday.createdAt
        ),
      })),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch birthdays' });
  }
}

async function getUserPosts(req, res) {
  try {
    const match = req.path.match(/\/user\/([^\/]+)\/posts$/);
    const rawId = match?.[1];
    const targetId = !rawId || rawId === 'self' ? req.user.id : rawId;

    const posts = await Post.find({ authorId: targetId })
      .select('-authorPhoto -comments.userPhoto')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const userIds = posts.flatMap((post) => [
      post.authorId,
      ...(Array.isArray(post.comments) ? post.comments.map((comment) => comment.userId) : []),
    ]);
    const userProfiles = await fetchUserMediaProfiles(userIds);

    return res.json({
      success: true,
      posts: posts.map((post) => sanitizePostMedia(sanitizeAuthorAvatar(attachPostUserMedia(post, userProfiles)))),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user posts' });
  }
}

async function saveE2eePublicKey(req, res) {
  try {
    const rawKey = typeof req.body?.publicKey === 'string' ? req.body.publicKey.trim() : '';
    if (!rawKey || rawKey.length > 1024) {
      return res.status(400).json({ success: false, error: 'Valid E2EE public key is required' });
    }
    let parsed;
    try {
      parsed = JSON.parse(rawKey);
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid public key format' });
    }
    if (parsed?.kty !== 'EC' || parsed?.crv !== 'P-256' || !parsed?.x || !parsed?.y) {
      return res.status(400).json({ success: false, error: 'Public key must be an ECDH P-256 JWK' });
    }
    await User.updateOne({ _id: req.user.id }, { $set: { e2eePublicKey: rawKey } });
    return res.json({ success: true });
  } catch (err) {
    console.error('Save E2EE key error:', err);
    return res.status(500).json({ success: false, error: 'Failed to save E2EE public key' });
  }
}
