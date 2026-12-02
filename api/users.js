import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import { User, Connection, Birthday, Post, Story } from '../models.js';
import {
  attachPostUserMedia,
  fetchUserMediaProfiles,
  sanitizeAuthorAvatar,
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
const searchCache = new LRUCache({ max: 200, ttl: 1000 * 20 });

export default async function usersHandler(req, res) {
  if (req.method === 'GET' && req.path.match(/\/avatar\/([^\/]+)$/)) return serveUserMedia(req, res, 'profilePhoto');
  if (req.method === 'GET' && req.path.match(/\/cover\/([^\/]+)$/)) return serveUserMedia(req, res, 'coverPhoto');
  if (req.method === 'GET' && req.path.endsWith('/me')) return getMe(req, res);
  if (req.method === 'GET' && req.path.endsWith('/search')) return searchUsers(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)\/posts$/)) return getUserPosts(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)$/)) return getUserById(req, res);
  if (req.method === 'PUT' && req.path.endsWith('/profile')) return updateProfile(req, res);
  if (req.method === 'GET' && req.path.endsWith('/birthdays')) return getBirthdays(req, res);
  return res.status(404).json({ success: false, error: 'User endpoint not found' });
}

async function serveUserMedia(req, res, field) {
  try {
    const userId = req.path.split('/').pop();
    const cacheKey = `${field}:${userId}`;
    let cached = mediaCache.get(cacheKey);

    if (!cached) {
      const user = await User.findById(userId).select(`${field} updatedAt`).lean();
      const raw = user?.[field];
      if (!raw) return res.status(404).end();

      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        return res.redirect(302, raw);
      }

      const match = raw.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return res.status(404).end();

      const mime = match[1];
      const buf = Buffer.from(match[2], 'base64');
      const ver = user.updatedAt ? new Date(user.updatedAt).getTime() : buf.length;
      const etag = `"${field}-${userId}-${ver}"`;
      cached = { mime, buf, etag };
      mediaCache.set(cacheKey, cached);
    }

    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('ETag', cached.etag);

    if (req.headers['if-none-match'] === cached.etag) {
      return res.status(304).end();
    }

    res.setHeader('Content-Type', cached.mime);
    return res.send(cached.buf);
  } catch {
    return res.status(404).end();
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
    const { q, role, department, batch, limit = 20, skip = 0 } = req.query || {};
    const cacheKey = `${req.user.id}:${q || ''}:${role || ''}:${department || ''}:${batch || ''}:${limit}:${skip}`;
    const cached = searchCache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const selfObjId = mongoose.Types.ObjectId.isValid(req.user.id)
      ? new mongoose.Types.ObjectId(req.user.id)
      : req.user.id;
    const filter = { isActive: true, _id: { $ne: selfObjId } };

    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { department: { $regex: q, $options: 'i' } },
        ...(q.match(/^\d+$/) ? [{ rollNumber: q }, { batch: q }] : []),
      ];
    }
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (batch) filter.batch = batch;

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

    const enriched = users.map(u => {
      const key = req.user.id + ':' + u._id.toString();
      return {
        ...u,
        connectionStatus: connMap[key] || null,
        isSelf: u._id.toString() === req.user.id,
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

    return res.json({
      success: true,
      user: {
        ...sanitizeUserMedia(user),
        connectionStatus: conn ? conn.status : null,
        isSelf: userId === req.user.id,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
}

async function updateProfile(req, res) {
  try {
    const updates = req.body || {};
    const allowed = ['name', 'department', 'batch', 'section', 'rollNumber', 'employeeId',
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

    const user = await User.findByIdAndUpdate(req.user.id, { $set: set }, { new: true }).select('-password').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    if (set.profilePhoto !== undefined) mediaCache.delete(`profilePhoto:${req.user.id}`);
    if (set.coverPhoto !== undefined) mediaCache.delete(`coverPhoto:${req.user.id}`);
    searchCache.clear();

    // Sync denormalized author fields on existing posts, stories, and birthdays
    const postStorySync = {};
    const bdaySync = {};
    if (set.name !== undefined) {
      postStorySync.authorName = user.name;
      bdaySync.userName = user.name;
    }
    if (set.profilePhoto !== undefined) {
      postStorySync.authorPhoto = user.profilePhoto || '';
      bdaySync.userPhoto = user.profilePhoto || '';
    }
    if (Object.keys(postStorySync).length > 0) {
      await Promise.all([
        Post.updateMany({ authorId: req.user.id }, { $set: postStorySync }),
        Story.updateMany({ authorId: req.user.id }, { $set: postStorySync }),
        Birthday.updateMany({ userId: req.user.id }, { $set: bdaySync }),
      ]).catch(() => {});
    }

    return res.json({ success: true, user: sanitizeUserMedia(user) });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Update failed' });
  }
}

async function getBirthdays(req, res) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const birthdays = await Birthday.find({
      dateOfBirth: { $gte: today, $lt: tomorrow },
      isWished: false,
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
      posts: posts.map((post) => sanitizeAuthorAvatar(attachPostUserMedia(post, userProfiles))),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user posts' });
  }
}
