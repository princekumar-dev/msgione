import { Conversation, Message, User, Notification, Connection } from '../models.js';
import { toAvatarUrl } from './mediaHelper.js';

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

    const enriched = await Promise.all(conversations.map(async (conv) => {
      const partnerIds = conv.participants.filter(id => id.toString() !== req.user.id);
      const partners = await User.find({ _id: { $in: partnerIds } })
        .select('name role profilePhoto department batch updatedAt').lean();
      const sanitizedPartners = partners.map((p) => ({
        ...p,
        profilePhoto: toAvatarUrl(p._id, p.profilePhoto, p.updatedAt),
      }));
      const lastMsg = await Message.findOne({ conversationId: conv._id }).sort({ createdAt: -1 }).lean();
      const unreadCount = await Message.countDocuments({
        conversationId: conv._id,
        senderId: { $ne: req.user.id },
        readBy: { $ne: req.user.id },
      });
      return {
        ...conv,
        partners: sanitizedPartners,
        lastMessage: lastMsg
          ? {
              ...lastMsg,
              senderPhoto: toAvatarUrl(lastMsg.senderId, lastMsg.senderPhoto, lastMsg.createdAt),
            }
          : null,
        unreadCount,
      };
    }));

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
    await Message.updateMany(
      { conversationId, senderId: { $ne: req.user.id }, readBy: { $ne: req.user.id } },
      { $addToSet: { readBy: req.user.id } }
    );
    await Notification.updateMany(
      { userId: req.user.id, type: 'message', url: `/messages/${conversationId}`, read: false },
      { read: true }
    );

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

    // Notify other participants
    const otherParticipants = conversation.participants.filter(id => id.toString() !== req.user.id);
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
    const convs = await Conversation.find({ participants: userId }).select('_id').lean();
    const convIds = convs.map((c) => c._id);

    const now = new Date();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const [unreadMessages, pendingRequests, birthdayCounts] = await Promise.all([
      convIds.length > 0
        ? Message.countDocuments({
            conversationId: { $in: convIds },
            senderId: { $ne: userId },
            readBy: { $ne: userId },
          })
        : Promise.resolve(0),
      Connection.countDocuments({ recipientId: userId, status: 'pending' }),
      User.aggregate([
        { $match: { isActive: true, dateOfBirth: { $ne: null } } },
        {
          $project: {
            month: { $month: { date: '$dateOfBirth', timezone: timeZone } },
            day: { $dayOfMonth: { date: '$dateOfBirth', timezone: timeZone } },
          },
        },
        { $match: { month: now.getMonth() + 1, day: now.getDate() } },
        { $count: 'count' },
      ]),
    ]);
    const birthdaysToday = birthdayCounts[0]?.count || 0;

    return res.json({
      success: true,
      unreadMessages,
      pendingRequests,
      birthdaysToday,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load unread counts' });
  }
}
