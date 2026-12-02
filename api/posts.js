import mongoose from 'mongoose';
import { Post, User, Notification, Connection, EventRSVP, OpportunityApplication } from '../models.js';
import {
  attachPostUserMedia,
  fetchUserMediaProfiles,
  sanitizeAuthorAvatar,
  sanitizePostMedia,
  toAvatarUrl,
} from './mediaHelper.js';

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

    const count = await Post.countDocuments({ authorId: userId });
    return res.json({ success: true, count });
  } catch (err) {
    console.error('User post count error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load post count' });
  }
}

async function getFeed(req, res) {
  try {
    const { limit = 20, skip = 0, visibility = 'public', role, category } = req.query || {};
    const userId = req.user.id;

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

    let postFilter = {};
    if (visibility === 'connections-only') {
      postFilter = {
        $or: [
          { authorId: userObjId },
          { authorId: { $in: connectedObjIds }, visibility: { $in: ['public', 'connections-only'] } },
          { visibility: 'public' },
        ],
      };
    } else if (visibility === 'department-only') {
      postFilter = {
        $or: [
          { authorId: userObjId },
          { authorId: { $in: connectedObjIds }, visibility: { $in: ['public', 'department-only'] }, authorDepartment: me?.department },
          { visibility: 'public' },
        ],
      };
    } else {
      postFilter = { visibility: { $in: ['public', 'connections-only', 'department-only', 'alumni-only'] } };
    }

    if (role && ['student', 'faculty', 'alumni', 'admin'].includes(role)) {
      postFilter.authorRole = role;
    }
    if (category && ['update', 'event', 'opportunity', 'achievement'].includes(category)) {
      postFilter.category = category;
    }

    const parsedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const parsedSkip = Math.max(Number(skip) || 0, 0);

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
        const recencyScore = Math.exp(-ageHours / 24) * 50;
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
    return res.json({ success: true, posts: enrichedPosts.map(sanitizePostMedia), count: enrichedPosts.length });
  } catch (err) {
    console.error('Feed error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load feed' });
  }
}

async function createPost(req, res) {
  try {
    const { content = '', media, visibility, category } = req.body || {};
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

    const post = await Post.create({
      authorId: req.user.id,
      authorName: author.name,
      authorRole: author.role,
      authorPhoto: toAvatarUrl(author._id, author.profilePhoto, author.updatedAt),
      content: content.trim(),
      media: Array.isArray(media) ? media : [],
      visibility: visibility || 'public',
      category: resolvedCategory,
    });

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

    // Notify post author if not self
    if (post.authorId.toString() !== req.user.id) {
      await Notification.create({
        userId: post.authorId,
        type: 'comment',
        title: `${user ? user.name : 'Someone'} commented on your post`,
        body: text.trim().slice(0, 120),
        link: `/dashboard`,
      }).catch(() => {});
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
    await post.deleteOne();
    return res.json({ success: true, message: 'Post deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Delete failed' });
  }
}

async function getUserPosts(req, res) {
  try {
    const userId = req.path.split('/').pop().replace('/posts', '');
    const { limit = 20, skip = 0 } = req.query || {};
    const posts = await Post.find({ authorId: userId })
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
