import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import { Conversation, Message, User, Notification, Connection } from '../models.js';
import { fetchUserMediaProfiles, toAvatarUrl } from './mediaHelper.js';

const badgeCache = new LRUCache({ max: 500, ttl: 12 * 1000 });
const birthdayCountCache = new LRUCache({ max: 10, ttl: 5 * 60 * 1000 });

export default async function messagesHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/unread-count')) return getUnreadBadges(req, res);
  if (req.method === 'GET' && req.path.endsWith('/conversations')) return getConversations(req, res);
  if (req.method === 'POST' && req.path.endsWith('/conversations')) return createConversation(req, res);
  if (req.method === 'GET' && req.path.match(/\/conversation\/([^\/]+)\/messages$/)) return getMessages(req, res);
  if (req.method === 'POST' && req.path.match(/\/conversation\/([^\/]+)\/send$/)) return sendMessage(req, res);
  return res.status(404).json({ success: false, error: 'Message endpoint not found' });
}

async function getConversations(req, res) {
  try {
    const conversations = await Conversation.find({
      participants: req.user.id,
    }).sort({ lastMessageAt: -1 }).lean();

    if (conversations.length === 0) {
      return res.json({ success: true, conversations: [] });
    }

    const convIds = conversations.map((c) => c._id);
    const allPartnerIds = [];
    conversations.forEach((conv) => {
      conv.participants.forEach((id) => {
        if (String(id) !== req.user.id) allPartnerIds.push(id);
      });
    });

    const userObjId = new mongoose.Types.ObjectId(req.user.id);
    const [partnerMap, unreadAgg, lastMsgAgg] = await Promise.all([
      fetchUserMediaProfiles(allPartnerIds),
      Message.aggregate([
        {
          $match: {
            conversationId: { $in: convIds },
            senderId: { $ne: userObjId },
            readBy: { $ne: userObjId },
          },
        },
        { $group: { _id: '$conversationId', count: { $sum: 1 } } },
      ]),
      Message.aggregate([
        { $match: { conversationId: { $in: convIds } } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: '$conversationId', doc: { $first: '$$ROOT' } } },
      ]),
    ]);

    const unreadMap = new Map(unreadAgg.map((r) => [String(r._id), r.count]));
    const lastMsgMap = new Map(lastMsgAgg.map((r) => [String(r._id), r.doc]));

    const enriched = conversations.map((conv) => {
      const partners = conv.participants
        .filter((id) => String(id) !== req.user.id)
        .map((id) => partnerMap.get(String(id)))
        .filter(Boolean);
      const lastMsg = lastMsgMap.get(String(conv._id)) || null;
      return {
        ...conv,
        partners,
        lastMessage: lastMsg
          ? {
              ...lastMsg,
              senderPhoto: toAvatarUrl(lastMsg.senderId, lastMsg.senderPhoto, lastMsg.createdAt),
            }
          : null,
        unreadCount: unreadMap.get(String(conv._id)) || 0,
      };
    });

    return res.json({ success: true, conversations: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load conversations' });
  }
}

async function createConversation(req, res) {
  try {
    const { participantId, participantIds, isGroup = false, groupName, groupPhoto } = req.body || {};
    if (!participantId && !isGroup) {
      return res.status(400).json({ success: false, error: 'Participant ID is required' });
    }

    let conversation;
    if (!isGroup) {
      const existing = await Conversation.findOne({
        isGroup: false,
        participants: { $all: [req.user.id, participantId], $size: 2 },
      }).lean();
      if (existing) {
        const partnerIds = existing.participants.filter(id => id.toString() !== req.user.id);
        const partners = await User.find({ _id: { $in: partnerIds } })
          .select('name role profilePhoto department batch updatedAt').lean();
        return res.json({
          success: true,
          conversation: {
            ...existing,
            partners: partners.map((partner) => ({
              ...partner,
              profilePhoto: toAvatarUrl(partner._id, partner.profilePhoto, partner.updatedAt),
            })),
          },
        });
      }
      const participant = await User.findById(participantId)
        .select('name role profilePhoto department batch updatedAt')
        .lean();
      const created = await Conversation.create({
        participants: [req.user.id, participantId],
        participantNames: [req.user.name, participant ? participant.name : 'User'],
        isGroup: false,
      });
      conversation = {
        ...created.toObject(),
        partners: participant
          ? [{
              ...participant,
              profilePhoto: toAvatarUrl(participant._id, participant.profilePhoto, participant.updatedAt),
            }]
          : [],
      };
    } else {
      const extraIds = Array.isArray(participantIds)
        ? participantIds
        : participantId
        ? [participantId]
        : [];
      const uniqueIds = Array.from(new Set([req.user.id, ...extraIds.map(String)]));
      const partners = await User.find({ _id: { $in: uniqueIds.filter(id => id !== req.user.id) } })
        .select('name role profilePhoto department batch updatedAt').lean();
      const created = await Conversation.create({
        participants: uniqueIds,
        participantNames: [req.user.name, ...partners.map(p => p.name)],
        isGroup: true,
        groupName: groupName || 'Campus Group',
        groupPhoto: groupPhoto || '',
      });
      conversation = {
        ...created.toObject(),
        partners: partners.map((partner) => ({
          ...partner,
          profilePhoto: toAvatarUrl(partner._id, partner.profilePhoto, partner.updatedAt),
        })),
      };
    }

    return res.status(201).json({ success: true, conversation });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to create conversation' });
  }
}

async function getMessages(req, res) {
  try {
    const match = req.path.match(/\/conversation\/([^\/]+)\/messages$/);
    const conversationId = match?.[1];
    if (!conversationId) return res.status(400).json({ success: false, error: 'Invalid conversation ID' });
    const { limit = 50, skip = 0 } = req.query || {};

    const messages = await Message.find({ conversationId })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    // Mark incoming messages in this conversation as read by the viewer
    await Promise.all([
      Message.updateMany(
        { conversationId, senderId: { $ne: req.user.id }, readBy: { $ne: req.user.id } },
        { $addToSet: { readBy: req.user.id } }
      ),
      Notification.updateMany(
        { userId: req.user.id, type: 'message', url: `/messages/${conversationId}`, read: false },
        { read: true }
      ),
    ]);
    badgeCache.delete(req.user.id);

    const sanitizedMessages = messages.map((message) => ({
      ...message,
      senderPhoto: toAvatarUrl(message.senderId, message.senderPhoto, message.createdAt),
    }));
    return res.json({ success: true, messages: sanitizedMessages.reverse(), count: messages.length });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load messages' });
  }
}

async function sendMessage(req, res) {
  try {
    const match = req.path.match(/\/conversation\/([^\/]+)\/send$/);
    const conversationId = match?.[1];
    if (!conversationId) return res.status(400).json({ success: false, error: 'Invalid conversation ID' });
    const { text, media } = req.body || {};

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) return res.status(404).json({ success: false, error: 'Conversation not found' });
    if (!conversation.participants.includes(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Not a participant in this conversation' });
    }

    const sender = await User.findById(req.user.id).select('name profilePhoto updatedAt').lean();
    const message = await Message.create({
      conversationId,
      senderId: req.user.id,
      senderName: sender ? sender.name : 'User',
      senderPhoto: sender
        ? toAvatarUrl(sender._id, sender.profilePhoto, sender.updatedAt)
        : '',
      text: text || '',
      media: Array.isArray(media) ? media : [],
      readBy: [req.user.id],
    });

    conversation.lastMessage = text || '[Media]';
    conversation.lastMessageAt = new Date();
    await conversation.save();

    // Notify other participants & invalidate badge cache
    const otherParticipants = conversation.participants.filter(id => id.toString() !== req.user.id);
    badgeCache.delete(req.user.id);
    otherParticipants.forEach((pid) => badgeCache.delete(String(pid)));
    await Promise.all(otherParticipants.map(async (pid) => {
      const participant = await User.findById(pid).select('email').lean();
      if (!participant) return;
      return Notification.create({
        userId: pid,
        userEmail: participant.email || '',
        title: 'New message',
        message: `${sender ? sender.name : 'Someone'} sent you a message`,
        url: `/messages/${conversationId}`,
        type: 'message',
      });
    }));

    return res.status(201).json({ success: true, message });
  } catch (err) {
    console.error('Send message error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send message' });
  }
}

async function getUnreadBadges(req, res) {
  try {
    const userId = req.user.id;
    const cached = badgeCache.get(userId);
    if (cached) {
      return res.json({ success: true, ...cached });
    }

    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let birthdaysToday = birthdayCountCache.get(todayKey);

    const [convs, pendingRequests, computedBirthdays] = await Promise.all([
      Conversation.find({ participants: userId }).select('_id').lean(),
      Connection.countDocuments({ recipientId: userId, status: 'pending' }),
      birthdaysToday !== undefined
        ? Promise.resolve(birthdaysToday)
        : User.aggregate([
            { $match: { isActive: true, dateOfBirth: { $ne: null } } },
            {
              $project: {
                month: { $month: { date: '$dateOfBirth', timezone: timeZone } },
                day: { $dayOfMonth: { date: '$dateOfBirth', timezone: timeZone } },
              },
            },
            { $match: { month: now.getMonth() + 1, day: now.getDate() } },
            { $count: 'count' },
          ]).then((rows) => {
            const count = rows[0]?.count || 0;
            birthdayCountCache.set(todayKey, count);
            return count;
          }),
    ]);

    birthdaysToday = computedBirthdays;
    const convIds = convs.map((c) => c._id);
    const unreadMessages =
      convIds.length > 0
        ? await Message.countDocuments({
            conversationId: { $in: convIds },
            senderId: { $ne: userId },
            readBy: { $ne: userId },
          })
        : 0;

    const payload = { unreadMessages, pendingRequests, birthdaysToday };
    badgeCache.set(userId, payload);

    return res.json({ success: true, ...payload });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load unread counts' });
  }
}
