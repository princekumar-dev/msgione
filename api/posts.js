import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import { Post, User, Notification, Connection, EventRSVP, OpportunityApplication, MediaAsset } from '../models.js';
import {
  attachPostUserMedia,
  compressImageDataUrl,
  fetchUserMediaProfiles,
  sanitizeAuthorAvatar,
  sanitizePostMedia,
  toAvatarUrl,
} from './mediaHelper.js';

const POST_VISIBILITIES = ['public', 'connections-only', 'department-only', 'alumni-only'];
const feedCache = new LRUCache({ max: 200, ttl: 1000 * 15 });

async function getVisiblePostFilter(authorId, viewer) {
  if (String(authorId) === String(viewer.id) || viewer.role === 'admin') return {};

  const allowedVisibilities = ['public'];
  if (viewer.role === 'alumni') allowedVisibilities.push('alumni-only');

  const [connection, viewerProfile, authorProfile] = await Promise.all([
    Connection.findOne({
      status: 'accepted',
      $or: [
        { requesterId: viewer.id, recipientId: authorId },
        { requesterId: authorId, recipientId: viewer.id },
      ],
    }).select('_id').lean(),
    User.findById(viewer.id).select('department').lean(),
    User.findById(authorId).select('department').lean(),
  ]);

  if (connection) allowedVisibilities.push('connections-only');
  if (
    viewerProfile?.department &&
    authorProfile?.department &&
    viewerProfile.department.trim().toLowerCase() === authorProfile.department.trim().toLowerCase()
  ) {
    allowedVisibilities.push('department-only');
  }

  return { visibility: { $in: allowedVisibilities } };
}

export async function canViewPost(post, viewer) {
  if (
    post.visibility === 'public' ||
    String(post.authorId) === String(viewer.id) ||
    viewer.role === 'admin'
  ) {
    return true;
  }
  const filter = await getVisiblePostFilter(post.authorId, viewer);
  return !filter.visibility || filter.visibility.$in.includes(post.visibility);
}

export default async function postsHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/feed')) return getFeed(req, res);
  if (req.method === 'POST' && req.path.endsWith('/create')) return createPost(req, res);
  if (req.method === 'POST' && req.path.match(/\/(?:post\/)?([^\/]+)\/like$/)) return likePost(req, res);
  if (req.method === 'POST' && req.path.match(/\/(?:post\/)?([^\/]+)\/comment$/)) return commentPost(req, res);
  if (req.method === 'DELETE' && req.path.match(/\/(?:post\/)?([^\/]+)$/)) return deletePost(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)\/count$/)) return getUserPostCount(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)\/posts$/)) return getUserPosts(req, res);
  if (req.method === 'GET' && req.path.match(/\/(?:post\/)?([^\/]+)$/)) return getPostById(req, res);
  return res.status(404).json({ success: false, error: 'Post endpoint not found' });
}

async function getUserPostCount(req, res) {
  try {
    const match = req.path.match(/\/user\/([^\/]+)\/count$/);
    const userId = match?.[1];
    if (!userId || !/^[a-f\d]{24}$/i.test(userId)) {
      return res.status(400).json({ success: false, error: 'Valid user ID is required' });
    }

    const visibilityFilter = await getVisiblePostFilter(userId, req.user);
    const count = await Post.countDocuments({ authorId: userId, ...visibilityFilter });
    return res.json({ success: true, count });
  } catch (err) {
    console.error('User post count error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load post count' });
  }
}

async function getFeed(req, res) {
  try {
    const { limit = 20, skip = 0, before, visibility = 'public', role, category, refresh } = req.query || {};
    const isRefresh = refresh === '1' || refresh === 'true';
    const userId = req.user.id;
    const feedKey = `${userId}:${limit}:${skip}:${before || ''}:${visibility}:${role || ''}:${category || ''}`;
    const cachedFeed = !isRefresh ? feedCache.get(feedKey) : null;
    if (cachedFeed) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cachedFeed);
    }
    res.setHeader('X-Cache', 'MISS');

    // Get user's connections
    const [connections, me] = await Promise.all([
      Connection.find({
        $or: [{ requesterId: userId }, { recipientId: userId }],
        status: 'accepted',
      }).lean(),
      User.findById(userId).select('department').lean(),
    ]);
    const connectedIds = new Set();
    connections.forEach(c => {
      connectedIds.add(c.requesterId.toString());
      connectedIds.add(c.recipientId.toString());
    });
    connectedIds.delete(userId);

    // Build visibility filter
    const userObjId = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId;
    const connectedObjIds = Array.from(connectedIds)
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    let postFilter;
    if (req.user.role === 'admin') {
      postFilter = { visibility: { $in: POST_VISIBILITIES } };
    } else if (visibility === 'connections-only') {
      postFilter = {
        $or: [
          { authorId: userObjId },
          { authorId: { $in: connectedObjIds }, visibility: { $in: ['public', 'connections-only'] } },
          { visibility: 'public' },
        ],
      };
    } else if (visibility === 'department-only') {
      const departmentUsers = me?.department
        ? await User.find({ department: me.department, isActive: true }).select('_id').lean()
        : [];
      const departmentUserIds = departmentUsers.map((user) => user._id);
      postFilter = {
        $or: [
          { authorId: userObjId },
          { authorId: { $in: departmentUserIds }, visibility: 'department-only' },
          { visibility: 'public' },
        ],
      };
    } else if (visibility === 'alumni-only') {
      postFilter = {
        $or: [
          { authorId: userObjId },
          { visibility: 'public' },
          ...(req.user.role === 'alumni' ? [{ visibility: 'alumni-only' }] : []),
        ],
      };
    } else {
      postFilter = {
        $or: [
          { authorId: userObjId },
          { visibility: 'public' },
        ],
      };
    }

    if (role && ['student', 'faculty', 'alumni', 'admin'].includes(role)) {
      postFilter.authorRole = role;
    }
    if (category && ['update', 'event', 'opportunity', 'achievement'].includes(category)) {
      postFilter.category = category;
    }
    if (before) {
      const beforeDate = new Date(String(before));
      if (!Number.isNaN(beforeDate.getTime())) {
        postFilter.createdAt = { $lt: beforeDate };
      }
    }

    const parsedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const parsedSkip = before ? 0 : Math.max(Number(skip) || 0, 0);

    const posts = await Post.aggregate([
      { $match: postFilter },
      { $sort: { createdAt: -1 } },
      { $skip: parsedSkip },
      { $limit: parsedLimit },
      {
        $set: {
          authorPhoto: '',
          comments: {
            $map: {
              input: { $ifNull: ['$comments', []] },
              as: 'c',
              in: { $mergeObjects: ['$$c', { userPhoto: '' }] },
            },
          },
          media: {
            $map: {
              input: { $ifNull: ['$media', []] },
              as: 'm',
              in: {
                $mergeObjects: [
                  '$$m',
                  {
                    url: {
                      $cond: [
                        {
                          $and: [
                            { $eq: [{ $type: '$$m.url' }, 'string'] },
                            { $regexMatch: { input: '$$m.url', regex: '^data:image/' } },
                          ],
                        },
                        'data:image/',
                        '$$m.url',
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ]);

    const userIds = posts.flatMap((post) => [
      post.authorId,
      ...(Array.isArray(post.comments) ? post.comments.map((comment) => comment.userId) : []),
    ]);
    const userProfiles = await fetchUserMediaProfiles(userIds);

    // Instagram / LinkedIn-style feed ranking: recency + engagement + network affinity
    const nowMs = Date.now();
    const ranked = posts
      .map((rawPost) => {
        const p = sanitizeAuthorAvatar(attachPostUserMedia(rawPost, userProfiles));
        const authorObj = typeof p.authorId === 'object' && p.authorId !== null ? p.authorId : null;
        const authorIdStr = String(authorObj?._id || p.authorId);
        if (
          p.visibility === 'department-only' &&
          authorIdStr !== String(userId) &&
          req.user.role !== 'admin'
        ) {
          const viewerDept = (me?.department || '').trim().toLowerCase();
          const authorDept = (authorObj?.department || '').trim().toLowerCase();
          if (!viewerDept || !authorDept || viewerDept !== authorDept) {
            return null;
          }
        }
        const ageHours = Math.max(0, (nowMs - new Date(p.createdAt).getTime()) / 3600000);
        const recencyScore = isRefresh
          ? Math.exp(-ageHours / 10) * 85
          : Math.exp(-ageHours / 24) * 50;
        const engagementScore = (p.likeCount || 0) * 3 + (p.comments?.length || 0) * 5;
        const isConn = connectedIds.has(authorIdStr) ? 20 : 0;
        const sameDept = me?.department && authorObj?.department === me.department ? 12 : 0;
        const hasMedia = Array.isArray(p.media) && p.media.length > 0 ? 10 : 0;
        const categoryBoost = p.category === 'opportunity' || p.category === 'event' ? 8 : 0;
        return {
          ...sanitizeAuthorAvatar(p),
          _score: recencyScore + engagementScore + isConn + sameDept + hasMedia + categoryBoost,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b._score - a._score)
      .slice(0, Number(limit));

    const enrichedPosts = await enrichCampusActions(ranked, userId, req.user.role);
    const nextCursor = posts.length > 0 ? posts[posts.length - 1].createdAt : null;
    const payload = { success: true, posts: enrichedPosts.map(sanitizePostMedia), count: enrichedPosts.length, nextCursor };
    feedCache.set(feedKey, payload);
    return res.json(payload);
  } catch (err) {
    console.error('Feed error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load feed' });
  }
}

async function createPost(req, res) {
  try {
    const { content = '', media, visibility, category } = req.body || {};
    if (visibility && !POST_VISIBILITIES.includes(visibility)) {
      return res.status(400).json({ success: false, error: 'Invalid post visibility' });
    }
    const hasMedia = Array.isArray(media) && media.length > 0;
    if (!content.trim() && !hasMedia) {
      return res.status(400).json({ success: false, error: 'Post content or media is required' });
    }

    const author = await User.findById(req.user.id).select('name role profilePhoto updatedAt').lean();
    if (!author) return res.status(404).json({ success: false, error: 'Author not found' });

    const validCategories = ['update', 'event', 'opportunity', 'achievement'];
    const resolvedCategory = validCategories.includes(category) ? category : 'update';
    if (['opportunity', 'event'].includes(resolvedCategory) && !['faculty', 'alumni', 'admin'].includes(author.role)) {
      return res.status(403).json({
        success: false,
        error: 'Only Faculty, Alumni, or Admin can post events, competitions, or opportunities.',
      });
    }

    const rawMedia = Array.isArray(media) ? media : [];
    const mediaAssetsToStore = [];
    const sanitizedForPostDoc = await Promise.all(
      rawMedia.map(async (item, idx) => {
        if (item && typeof item.url === 'string' && item.url.startsWith('data:image/')) {
          const compact = await compressImageDataUrl(item.url, { width: 1440, height: 1920, quality: 80 });
          mediaAssetsToStore.push({ mediaIndex: idx, dataUrl: compact });
          return { ...item, url: 'data:image/' };
        }
        return item;
      })
    );

    const post = await Post.create({
      authorId: req.user.id,
      authorName: author.name,
      authorRole: author.role,
      authorPhoto: toAvatarUrl(author._id, author.profilePhoto, author.updatedAt),
      content: content.trim(),
      media: sanitizedForPostDoc,
      visibility: visibility || 'public',
      category: resolvedCategory,
    });

    if (mediaAssetsToStore.length > 0) {
      await MediaAsset.insertMany(
        mediaAssetsToStore.map((asset) => ({
          kind: 'post',
          recordId: post._id,
          mediaIndex: asset.mediaIndex,
          dataUrl: asset.dataUrl,
        }))
      );
    }
    feedCache.clear();

    return res.status(201).json({ success: true, post: sanitizePostMedia(post) });
  } catch (err) {
    console.error('Create post error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create post' });
  }
}

async function likePost(req, res) {
  try {
    const match = req.path.match(/\/(?:post\/)?([^\/]+)\/like$/);
    const postId = match?.[1];
    if (!postId) return res.status(400).json({ success: false, error: 'Invalid post ID' });
    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ success: false, error: 'Post not found' });
    if (!(await canViewPost(post, req.user))) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }

    const userId = String(req.user.id);
    const likedIndex = post.likes.findIndex((id) => String(id) === userId);
    if (likedIndex === -1) {
      post.likes.push(req.user.id);
      post.likeCount = post.likes.length;
    } else {
      post.likes.splice(likedIndex, 1);
      post.likeCount = post.likes.length;
    }
    await post.save();
    feedCache.clear();

    return res.json({ success: true, liked: likedIndex === -1, likeCount: post.likeCount });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Like failed' });
  }
}

async function commentPost(req, res) {
  try {
    const match = req.path.match(/\/(?:post\/)?([^\/]+)\/comment$/);
    const postId = match?.[1];
    if (!postId) return res.status(400).json({ success: false, error: 'Invalid post ID' });
    const { text } = req.body || {};
    if (!text || text.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Comment text is required' });
    }

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ success: false, error: 'Post not found' });
    if (!(await canViewPost(post, req.user))) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }

    const user = await User.findById(req.user.id).select('name role profilePhoto updatedAt').lean();
    const comment = {
      userId: req.user.id,
      userName: user ? user.name : 'User',
      userRole: user ? user.role : 'user',
      userPhoto: user ? toAvatarUrl(user._id, user.profilePhoto, user.updatedAt) : '',
      text: text.trim(),
      reactions: [],
    };
    post.comments.push(comment);
    await post.save();
    feedCache.clear();

    // Notify post author if not self
    if (post.authorId.toString() !== req.user.id) {
      try {
        const author = await User.findById(post.authorId).select('email').lean();
        if (author?.email) {
          await Notification.create({
            userId: post.authorId,
            userEmail: author.email,
            type: 'post',
            title: `${user ? user.name : 'Someone'} commented on your post`,
            message: text.trim().slice(0, 120),
            url: '/dashboard',
            senderId: req.user.id,
          });
        }
      } catch (error) {
        console.error('Post comment notification error:', error);
      }
    }

    return res.status(201).json({ success: true, comment });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Comment failed' });
  }
}

async function deletePost(req, res) {
  try {
    const postId = req.path.split('/').pop();
    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ success: false, error: 'Post not found' });
    if (post.authorId.toString() !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Not authorized to delete this post' });
    }
    await Promise.all([
      post.deleteOne(),
      MediaAsset.deleteMany({ kind: 'post', recordId: post._id }),
    ]);
    feedCache.clear();
    return res.json({ success: true, message: 'Post deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Delete failed' });
  }
}

async function getUserPosts(req, res) {
  try {
    const match = req.path.match(/\/user\/([^/]+)\/posts$/);
    const userId = match?.[1];
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, error: 'Valid user ID is required' });
    }
    const { limit = 20, skip = 0 } = req.query || {};
    const visibilityFilter = await getVisiblePostFilter(userId, req.user);
    const posts = await Post.find({ authorId: userId, ...visibilityFilter })
      .select('-authorPhoto -comments.userPhoto')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();
    const userIds = posts.flatMap((post) => [
      post.authorId,
      ...(Array.isArray(post.comments) ? post.comments.map((comment) => comment.userId) : []),
    ]);
    const userProfiles = await fetchUserMediaProfiles(userIds);
    const enrichedPosts = await enrichCampusActions(
      posts.map((post) => sanitizeAuthorAvatar(attachPostUserMedia(post, userProfiles))),
      req.user.id,
      req.user.role
    );
    return res.json({
      success: true,
      posts: enrichedPosts.map(sanitizePostMedia),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load user posts' });
  }
}

async function enrichCampusActions(posts, userId, userRole) {
  if (posts.length === 0) return posts;
  const eventIds = posts.filter((post) => post.category === 'event').map((post) => post._id);
  const alumniOpportunityIds = userRole === 'student'
    ? posts
      .filter((post) => post.category === 'opportunity' && (post.authorRole === 'alumni' || post.authorId?.role === 'alumni'))
      .map((post) => post._id)
    : [];
  const [rsvpCounts, myRsvps, myApplications] = await Promise.all([
    eventIds.length
      ? EventRSVP.aggregate([
        { $match: { postId: { $in: eventIds } } },
        { $group: { _id: '$postId', count: { $sum: 1 } } },
      ])
      : [],
    eventIds.length ? EventRSVP.find({ postId: { $in: eventIds }, userId }).select('postId').lean() : [],
    alumniOpportunityIds.length
      ? OpportunityApplication.find({ postId: { $in: alumniOpportunityIds }, studentId: userId }).select('postId').lean()
      : [],
  ]);
  const rsvpCountMap = new Map(rsvpCounts.map((row) => [String(row._id), row.count]));
  const rsvpIds = new Set(myRsvps.map((rsvp) => String(rsvp.postId)));
  const applicationIds = new Set(myApplications.map((application) => String(application.postId)));
  return posts.map((post) => ({
    ...post,
    eventRsvpCount: rsvpCountMap.get(String(post._id)) || 0,
    hasRsvped: rsvpIds.has(String(post._id)),
    hasApplied: applicationIds.has(String(post._id)),
  }));
}

async function getPostById(req, res) {
  try {
    const match = req.path.match(/\/(?:post\/)?([^/]+)$/);
    const postId = match?.[1];
    if (!postId || !mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ success: false, error: 'Valid post ID is required' });
    }

    const post = await Post.findById(postId).lean();
    if (!post || !(await canViewPost(post, req.user))) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }

    const userIds = [
      post.authorId,
      ...(Array.isArray(post.comments) ? post.comments.map((comment) => comment.userId) : []),
    ];
    const userProfiles = await fetchUserMediaProfiles(userIds);
    const [enrichedPost] = await enrichCampusActions(
      [sanitizeAuthorAvatar(attachPostUserMedia(post, userProfiles))],
      req.user.id,
      req.user.role
    );
    return res.json({ success: true, post: sanitizePostMedia(enrichedPost) });
  } catch (err) {
    console.error('Get post error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load post' });
  }
}
