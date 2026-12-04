import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import { Story, User, Connection, Conversation, Message, Notification, MediaAsset } from '../models.js';
import {
  compressImageDataUrl,
  fetchUserMediaProfiles,
  sanitizeAuthorAvatar,
  sanitizeStoryMedia,
  toAvatarUrl,
} from './mediaHelper.js';

const storiesCache = new LRUCache({ max: 150, ttl: 1000 * 15 });

export function clearStoriesCache() {
  storiesCache.clear();
}

export default async function storiesHandler(req, res) {
  if (req.method === 'GET') return getStories(req, res);
  if (req.method === 'POST' && req.path.match(/\/([^\/]+)\/view$/)) return markViewed(req, res);
  if (req.method === 'POST' && req.path.match(/\/([^\/]+)\/like$/)) return toggleLike(req, res);
  if (req.method === 'POST' && req.path.match(/\/([^\/]+)\/reply$/)) return replyToStory(req, res);
  if (req.method === 'POST') return createStory(req, res);
  if (req.method === 'DELETE' && req.path.match(/\/([^\/]+)$/)) return deleteStory(req, res);
  return res.status(404).json({ success: false, error: 'Story endpoint not found' });
}

async function getStories(req, res) {
  try {
    const userId = String(req.user.id);
    const cached = storiesCache.get(userId);
    if (cached) {
      return res.json({ success: true, stories: cached });
    }
    const now = new Date();
    const connections = await Connection.find({
      $or: [{ requesterId: userId }, { recipientId: userId }],
      status: 'accepted',
    })
      .select('requesterId recipientId')
      .lean();
    const allowedIdSet = new Set([userId]);
    for (const c of connections) {
      allowedIdSet.add(String(c.requesterId));
      allowedIdSet.add(String(c.recipientId));
    }
    const allowedAuthorIds = Array.from(allowedIdSet)
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const stories = await Story.aggregate([
      { $match: { expiresAt: { $gt: now }, authorId: { $in: allowedAuthorIds } } },
      { $sort: { createdAt: -1 } },
      { $limit: 30 },
      {
        $set: {
          mediaUrl: {
            $cond: [
              {
                $and: [
                  { $eq: [{ $type: '$mediaUrl' }, 'string'] },
                  { $regexMatch: { input: '$mediaUrl', regex: '^data:image/' } },
                ],
              },
              'data:image/',
              '$mediaUrl',
            ],
          },
          authorPhoto: '',
        },
      },
    ]);

    const authorProfiles = await fetchUserMediaProfiles(stories.map((s) => s.authorId));
    const enriched = stories.map((story) => {
      const author = authorProfiles.get(String(story.authorId));
      return sanitizeStoryMedia({
        ...story,
        authorId: author || story.authorId,
        authorName: author?.name || story.authorName,
        authorPhoto: author?.profilePhoto || '',
      });
    });

    storiesCache.set(userId, enriched);
    return res.json({
      success: true,
      stories: enriched,
    });
  } catch (err) {
    console.error('Get stories error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load stories' });
  }
}

async function createStory(req, res) {
  try {
    const { mediaUrl = '', mediaType = 'text', caption = '', bgGradient, filter, textPosition, textX, textY } = req.body || {};
    if (!mediaUrl && !caption.trim()) {
      return res.status(400).json({ success: false, error: 'Story media or caption is required' });
    }

    const author = await User.findById(req.user.id).select('name role profilePhoto updatedAt').lean();
    if (!author) return res.status(404).json({ success: false, error: 'Author not found' });

    const isDataImage = typeof mediaUrl === 'string' && mediaUrl.startsWith('data:image/');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const story = await Story.create({
      authorId: req.user.id,
      authorName: author.name,
      authorRole: author.role,
      authorPhoto: toAvatarUrl(author._id, author.profilePhoto, author.updatedAt),
      mediaUrl: isDataImage ? 'data:image/' : mediaUrl,
      mediaType: mediaUrl ? (mediaType === 'video' ? 'video' : 'image') : 'text',
      caption: caption.trim(),
      bgGradient: bgGradient || 'from-slate-900 via-violet-900 to-slate-800',
      filter: filter || 'none',
      textPosition: ['top', 'center', 'bottom'].includes(textPosition) ? textPosition : 'bottom',
      textX: typeof textX === 'number' ? Math.max(10, Math.min(90, textX)) : 50,
      textY: typeof textY === 'number' ? Math.max(10, Math.min(90, textY)) : 82,
      expiresAt,
      viewers: [req.user.id],
    });

    if (isDataImage) {
      const compactStoryMedia = await compressImageDataUrl(mediaUrl, { width: 1440, height: 1920, quality: 80 });
      await MediaAsset.create({
        kind: 'story',
        recordId: story._id,
        mediaIndex: 0,
        dataUrl: compactStoryMedia,
      });
    }

    storiesCache.clear();
    return res.status(201).json({ success: true, story: sanitizeStoryMedia(story) });
  } catch (err) {
    console.error('Create story error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create story' });
  }
}

async function markViewed(req, res) {
  try {
    const match = req.path.match(/\/([^\/]+)\/view$/);
    const storyId = match?.[1];
    if (!storyId) return res.status(400).json({ success: false, error: 'Invalid story ID' });

    await Story.findByIdAndUpdate(storyId, { $addToSet: { viewers: req.user.id } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to mark story viewed' });
  }
}

async function toggleLike(req, res) {
  try {
    const match = req.path.match(/\/([^\/]+)\/like$/);
    const storyId = match?.[1];
    if (!storyId) return res.status(400).json({ success: false, error: 'Invalid story ID' });

    const story = await Story.findById(storyId);
    if (!story) return res.status(404).json({ success: false, error: 'Story not found' });

    const alreadyLiked = story.likes.some((id) => String(id) === String(req.user.id));
    if (alreadyLiked) {
      story.likes = story.likes.filter((id) => String(id) !== String(req.user.id));
    } else {
      story.likes.push(req.user.id);
    }
    await story.save();

    return res.json({ success: true, liked: !alreadyLiked, likeCount: story.likes.length });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to like story' });
  }
}

async function replyToStory(req, res) {
  try {
    const match = req.path.match(/\/([^\/]+)\/reply$/);
    const storyId = match?.[1];
    const { text } = req.body || {};
    if (!storyId || !text || !text.trim()) {
      return res.status(400).json({ success: false, error: 'Reply text is required' });
    }

    const story = await Story.findById(storyId).lean();
    if (!story) return res.status(404).json({ success: false, error: 'Story not found' });

    const recipientId = String(story.authorId);
    if (recipientId === String(req.user.id)) {
      return res.status(400).json({ success: false, error: 'Cannot reply to your own story' });
    }

    const sender = await User.findById(req.user.id).select('name profilePhoto updatedAt').lean();
    const recipient = await User.findById(recipientId).select('name').lean();

    // Find or create 1:1 conversation
    let conversation = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [req.user.id, recipientId], $size: 2 },
    });
    if (!conversation) {
      conversation = await Conversation.create({
        participants: [req.user.id, recipientId],
        participantNames: [sender?.name || 'User', recipient?.name || 'User'],
        isGroup: false,
      });
    }

    const previewSnippet = story.caption ? `"${story.caption.slice(0, 40)}"` : 'your story';
    const messageText = `Replied to ${previewSnippet}: ${text.trim()}`;

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: req.user.id,
      senderName: sender?.name || 'User',
      senderPhoto: sender ? toAvatarUrl(sender._id, sender.profilePhoto, sender.updatedAt) : '',
      text: messageText,
    });

    conversation.lastMessage = messageText;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    await Notification.create({
      userId: recipientId,
      type: 'message',
      title: `${sender?.name || 'Someone'} replied to your story`,
      body: text.trim(),
      link: `/messages/${conversation._id}`,
    }).catch(() => {});

    return res.status(201).json({ success: true, message, conversationId: conversation._id });
  } catch (err) {
    console.error('Story reply error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send story reply' });
  }
}

async function deleteStory(req, res) {
  try {
    const storyId = req.path.split('/').pop();
    const story = await Story.findById(storyId);
    if (!story) return res.status(404).json({ success: false, error: 'Story not found' });
    if (String(story.authorId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Not authorized to delete this story' });
    }
    await Promise.all([
      Story.findByIdAndDelete(storyId),
      MediaAsset.deleteMany({ kind: 'story', recordId: storyId }),
    ]);
    storiesCache.clear();
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete story error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete story' });
  }
}
