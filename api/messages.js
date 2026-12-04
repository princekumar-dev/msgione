import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import { Conversation, Message, User, Notification, Connection } from '../models.js';
import { fetchUserMediaProfiles, toAvatarUrl } from './mediaHelper.js';

const badgeCache = new LRUCache({ max: 500, ttl: 12 * 1000 });
const conversationsCache = new LRUCache({ max: 400, ttl: 15 * 1000 });
const messagesCache = new LRUCache({ max: 120, ttl: 10 * 1000 });
const birthdayCountCache = new LRUCache({ max: 10, ttl: 5 * 60 * 1000 });
const convParticipantsCache = new LRUCache({ max: 500, ttl: 5 * 60 * 1000 });
const chatClients = new Map(); // userId -> Set<res>

function invalidateConversationsCache(userIds = []) {
  userIds.forEach((uid) => conversationsCache.delete(String(uid)));
}

function invalidateConversationMessagesCache(conversationId) {
  const marker = `:${conversationId}:`;
  for (const key of messagesCache.keys()) {
    if (key.includes(marker)) messagesCache.delete(key);
  }
}

function emitChatEvent(userIds, eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  userIds.forEach((uid) => {
    const clients = chatClients.get(String(uid));
    if (!clients) return;
    clients.forEach((clientRes) => {
      try {
        clientRes.write(data);
        clientRes.flush?.();
      } catch {
        // ignore broken stream; cleaned up on close
      }
    });
  });
}

export default async function messagesHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/stream')) return streamChatEvents(req, res);
  if (req.method === 'GET' && req.path.endsWith('/unread-count')) return getUnreadBadges(req, res);
  if (req.method === 'GET' && req.path.endsWith('/conversations')) return getConversations(req, res);
  if (req.method === 'POST' && req.path.endsWith('/conversations')) return createConversation(req, res);
  if (req.method === 'GET' && req.path.match(/\/conversation\/([^\/]+)\/messages$/)) return getMessages(req, res);
  if (req.method === 'POST' && req.path.match(/\/conversation\/([^\/]+)\/send$/)) return sendMessage(req, res);
  if (req.method === 'POST' && req.path.match(/\/conversation\/([^\/]+)\/typing$/)) return sendTypingStatus(req, res);
  if (req.method === 'POST' && req.path.match(/\/conversation\/([^\/]+)\/pin$/)) return togglePinMessage(req, res);
  if (req.method === 'POST' && req.path.match(/\/message\/([^\/]+)\/react$/)) return reactToMessage(req, res);
  if (req.method === 'PATCH' && req.path.match(/\/message\/([^\/]+)$/)) return editMessage(req, res);
  if (req.method === 'DELETE' && req.path.match(/\/message\/([^\/]+)$/)) return deleteMessage(req, res);
  return res.status(404).json({ success: false, error: 'Message endpoint not found' });
}

async function sendTypingStatus(req, res) {
  try {
    const match = req.path.match(/\/conversation\/([^\/]+)\/typing$/);
    const conversationId = match?.[1];
    if (!conversationId) return res.status(400).json({ success: false, error: 'Invalid conversation ID' });

    let participants = convParticipantsCache.get(conversationId);
    if (!participants) {
      const conv = await Conversation.findById(conversationId).select('participants').lean();
      if (!conv) return res.status(404).json({ success: false, error: 'Conversation not found' });
      participants = (conv.participants || []).map((id) => String(id));
      convParticipantsCache.set(conversationId, participants);
    }

    if (!participants.includes(String(req.user.id))) {
      return res.status(403).json({ success: false, error: 'Not a participant' });
    }

    const others = participants.filter((pid) => pid !== String(req.user.id));
    emitChatEvent(others, 'typing', {
      conversationId,
      userId: req.user.id,
      userName: req.user.name || 'Someone',
      isTyping: Boolean(req.body?.isTyping),
    });

    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to send typing status' });
  }
}

function streamChatEvents(req, res) {
  const userId = String(req.user.id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: {"ok":true}\n\n`);

  let clients = chatClients.get(userId);
  if (!clients) {
    clients = new Set();
    chatClients.set(userId, clients);
  }
  clients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    const set = chatClients.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) chatClients.delete(userId);
    }
  });
}

async function getConversations(req, res) {
  try {
    const userId = String(req.user.id);
    const cachedConvs = conversationsCache.get(userId);
    if (cachedConvs) {
      return res.json({ success: true, conversations: cachedConvs });
    }

    const conversations = await Conversation.find({
      participants: userId,
    }).sort({ lastMessageAt: -1 }).lean();

    if (conversations.length === 0) {
      conversationsCache.set(userId, []);
      return res.json({ success: true, conversations: [] });
    }

    const convIds = conversations.map((c) => c._id);
    const allPartnerIds = [];
    conversations.forEach((conv) => {
      convParticipantsCache.set(String(conv._id), (conv.participants || []).map((id) => String(id)));
      conv.participants.forEach((id) => {
        if (String(id) !== userId) allPartnerIds.push(id);
      });
    });

    const userObjId = new mongoose.Types.ObjectId(userId);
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
        {
          $project: {
            conversationId: 1,
            senderId: 1,
            senderName: 1,
            senderPhoto: 1,
            text: 1,
            createdAt: 1,
            readBy: 1,
            isDeleted: 1,
            hasMedia: { $gt: [{ $size: { $ifNull: ['$media', []] } }, 0] },
          },
        },
        { $group: { _id: '$conversationId', doc: { $first: '$$ROOT' } } },
      ]),
    ]);

    const unreadMap = new Map(unreadAgg.map((r) => [String(r._id), r.count]));
    const lastMsgMap = new Map(lastMsgAgg.map((r) => [String(r._id), r.doc]));

    const enriched = conversations.map((conv) => {
      const partners = conv.participants
        .filter((id) => String(id) !== userId)
        .map((id) => partnerMap.get(String(id)))
        .filter(Boolean);
      const lastMsg = lastMsgMap.get(String(conv._id)) || null;
      return {
        ...conv,
        partners,
        lastMessage: lastMsg
          ? {
              ...lastMsg,
              media: lastMsg.hasMedia ? [{ type: 'media' }] : [],
              senderPhoto: toAvatarUrl(lastMsg.senderId, lastMsg.senderPhoto, lastMsg.createdAt),
            }
          : null,
        unreadCount: unreadMap.get(String(conv._id)) || 0,
      };
    });

    conversationsCache.set(userId, enriched);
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

    invalidateConversationsCache(conversation.participants || [req.user.id]);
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

    let participants = convParticipantsCache.get(conversationId);
    if (!participants) {
      const conversation = await Conversation.findById(conversationId).select('participants').lean();
      if (!conversation) return res.status(404).json({ success: false, error: 'Conversation not found' });
      participants = (conversation.participants || []).map((id) => String(id));
      convParticipantsCache.set(conversationId, participants);
    }

    if (!participants.includes(String(req.user.id))) {
      return res.status(403).json({ success: false, error: 'Not a participant in this conversation' });
    }

    const parsedLimit = Math.min(100, Math.max(1, Number(req.query?.limit) || 50));
    const parsedSkip = Math.max(0, Number(req.query?.skip) || 0);
    const before = req.query?.before ? new Date(String(req.query.before)) : null;
    const msgQuery = { conversationId };
    if (before && !Number.isNaN(before.getTime())) {
      msgQuery.createdAt = { $lt: before };
    }

    const shouldMarkRead = !before && parsedSkip === 0;
    const msgCacheKey = `${req.user.id}:${conversationId}:${parsedLimit}`;
    if (shouldMarkRead) {
      const cachedPayload = messagesCache.get(msgCacheKey);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }
    }

    const [rawMessages, readResult] = await Promise.all([
      Message.find(msgQuery)
        .sort({ createdAt: -1 })
        .limit(parsedLimit + 1)
        .skip(before ? 0 : parsedSkip)
        .lean(),
      shouldMarkRead
        ? Message.updateMany(
            { conversationId, senderId: { $ne: req.user.id }, readBy: { $ne: req.user.id } },
            { $addToSet: { readBy: req.user.id } }
          )
        : Promise.resolve(null),
      shouldMarkRead
        ? Notification.updateMany(
            { userId: req.user.id, type: 'message', url: `/messages/${conversationId}`, read: false },
            { read: true }
          )
        : Promise.resolve(null),
    ]);

    if (shouldMarkRead) {
      badgeCache.delete(req.user.id);
      if (readResult?.modifiedCount > 0) {
        invalidateConversationsCache([req.user.id]);
        const others = participants.filter((pid) => pid !== String(req.user.id));
        emitChatEvent(others, 'messages_read', { conversationId, readerId: req.user.id });
      }
    }

    const hasMore = rawMessages.length > parsedLimit;
    const messages = hasMore ? rawMessages.slice(0, parsedLimit) : rawMessages;
    const sanitizedMessages = messages.map((message) => ({
      ...message,
      senderPhoto: toAvatarUrl(message.senderId, message.senderPhoto, message.createdAt),
    }));
    const ordered = sanitizedMessages.reverse();
    const payload = {
      success: true,
      messages: ordered,
      count: ordered.length,
      hasMore,
      nextBefore: ordered[0]?.createdAt || null,
    };
    if (shouldMarkRead) {
      messagesCache.set(msgCacheKey, payload);
    }
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load messages' });
  }
}

async function sendMessage(req, res) {
  try {
    const match = req.path.match(/\/conversation\/([^\/]+)\/send$/);
    const conversationId = match?.[1];
    if (!conversationId) return res.status(400).json({ success: false, error: 'Invalid conversation ID' });
    const { text, media, replyTo } = req.body || {};

    const [conversation, sender] = await Promise.all([
      Conversation.findById(conversationId).select('participants').lean(),
      User.findById(req.user.id).select('name profilePhoto updatedAt').lean(),
    ]);
    if (!conversation) return res.status(404).json({ success: false, error: 'Conversation not found' });
    if (!conversation.participants.some((id) => String(id) === String(req.user.id))) {
      return res.status(403).json({ success: false, error: 'Not a participant in this conversation' });
    }

    const now = new Date();
    const [message] = await Promise.all([
      Message.create({
        conversationId,
        senderId: req.user.id,
        senderName: sender ? sender.name : 'User',
        senderPhoto: sender
          ? toAvatarUrl(sender._id, sender.profilePhoto, sender.updatedAt)
          : '',
        text: text || '',
        media: Array.isArray(media) ? media : [],
        ...(replyTo && replyTo.messageId ? { replyTo } : {}),
        readBy: [req.user.id],
      }),
      Conversation.updateOne(
        { _id: conversationId },
        { $set: { lastMessage: text || '[Media]', lastMessageAt: now } }
      ),
    ]);

    // Invalidate badge & conversation caches and notify other participants asynchronously without blocking response
    const otherParticipants = conversation.participants.filter((id) => id.toString() !== req.user.id);
    badgeCache.delete(req.user.id);
    otherParticipants.forEach((pid) => badgeCache.delete(String(pid)));
    invalidateConversationsCache(conversation.participants);
    invalidateConversationMessagesCache(conversationId);

    res.status(201).json({ success: true, message });
    emitChatEvent(otherParticipants, 'new_message', { conversationId, message });

    if (otherParticipants.length > 0) {
      User.find({ _id: { $in: otherParticipants } })
        .select('email')
        .lean()
        .then((users) => {
          const emailById = new Map(users.map((u) => [String(u._id), u.email || '']));
          return Promise.all(
            otherParticipants.map((pid) =>
              Notification.create({
                userId: pid,
                userEmail: emailById.get(String(pid)) || '',
                title: 'New message',
                message: `${sender ? sender.name : 'Someone'} sent you a message`,
                url: `/messages/${conversationId}`,
                type: 'message',
              })
            )
          );
        })
        .catch(() => {});
    }
    return;
  } catch (err) {
    console.error('Send message error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send message' });
  }
}

const EDIT_WINDOW_MS = 15 * 60 * 1000;

async function reactToMessage(req, res) {
  try {
    const match = req.path.match(/\/message\/([^\/]+)\/react$/);
    const messageId = match?.[1];
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim().slice(0, 12) : '';
    if (!messageId || !emoji) return res.status(400).json({ success: false, error: 'Message ID and emoji required' });

    const msg = await Message.findById(messageId);
    if (!msg || msg.isDeleted) return res.status(404).json({ success: false, error: 'Message not found' });

    const conv = await Conversation.findById(msg.conversationId).select('participants').lean();
    if (!conv || !conv.participants.some((id) => String(id) === String(req.user.id))) {
      return res.status(403).json({ success: false, error: 'Not authorized' });
    }

    const existingIdx = (msg.reactions || []).findIndex((r) => String(r.userId) === String(req.user.id));
    if (existingIdx !== -1) {
      if (msg.reactions[existingIdx].emoji === emoji) {
        msg.reactions.splice(existingIdx, 1);
      } else {
        msg.reactions[existingIdx].emoji = emoji;
        msg.reactions[existingIdx].createdAt = new Date();
      }
    } else {
      msg.reactions.push({ userId: req.user.id, emoji });
    }
    await msg.save();

    emitChatEvent(conv.participants, 'message_updated', {
      conversationId: String(msg.conversationId),
      messageId: String(msg._id),
      reactions: msg.reactions,
    });

    return res.json({ success: true, reactions: msg.reactions });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to react to message' });
  }
}

async function editMessage(req, res) {
  try {
    const match = req.path.match(/\/message\/([^\/]+)$/);
    const messageId = match?.[1];
    const nextText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!messageId || !nextText) return res.status(400).json({ success: false, error: 'Message text is required' });

    const msg = await Message.findById(messageId);
    if (!msg || msg.isDeleted) return res.status(404).json({ success: false, error: 'Message not found' });
    if (String(msg.senderId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the sender can edit this message' });
    }
    if (Date.now() - new Date(msg.createdAt).getTime() > EDIT_WINDOW_MS) {
      return res.status(400).json({ success: false, error: 'Messages can only be edited within 15 minutes' });
    }

    msg.text = nextText;
    msg.editedAt = new Date();
    await msg.save();

    const conv = await Conversation.findById(msg.conversationId).select('participants').lean();
    if (conv?.participants) {
      invalidateConversationsCache(conv.participants);
      invalidateConversationMessagesCache(String(msg.conversationId));
      emitChatEvent(conv.participants, 'message_updated', {
        conversationId: String(msg.conversationId),
        messageId: String(msg._id),
        text: msg.text,
        editedAt: msg.editedAt,
      });
    }

    return res.json({ success: true, message: msg });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to edit message' });
  }
}

async function deleteMessage(req, res) {
  try {
    const match = req.path.match(/\/message\/([^\/]+)$/);
    const messageId = match?.[1];
    if (!messageId) return res.status(400).json({ success: false, error: 'Invalid message ID' });

    const msg = await Message.findById(messageId);
    if (!msg) return res.status(404).json({ success: false, error: 'Message not found' });
    if (String(msg.senderId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the sender can delete this message' });
    }

    msg.isDeleted = true;
    msg.text = '';
    msg.media = [];
    msg.reactions = [];
    await msg.save();

    const conv = await Conversation.findById(msg.conversationId).select('participants pinnedMessageId').lean();
    if (conv && String(conv.pinnedMessageId) === String(msg._id)) {
      await Conversation.updateOne({ _id: conv._id }, { $set: { pinnedMessageId: null } });
    }
    if (conv?.participants) {
      invalidateConversationsCache(conv.participants);
      invalidateConversationMessagesCache(String(msg.conversationId));
      emitChatEvent(conv.participants, 'message_updated', {
        conversationId: String(msg.conversationId),
        messageId: String(msg._id),
        isDeleted: true,
        text: '',
        media: [],
        reactions: [],
      });
      if (String(conv.pinnedMessageId) === String(msg._id)) {
        emitChatEvent(conv.participants, 'conversation_pinned', {
          conversationId: String(msg.conversationId),
          pinnedMessageId: null,
        });
      }
    }

    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to delete message' });
  }
}

async function togglePinMessage(req, res) {
  try {
    const match = req.path.match(/\/conversation\/([^\/]+)\/pin$/);
    const conversationId = match?.[1];
    const messageId = req.body?.messageId || null;
    if (!conversationId) return res.status(400).json({ success: false, error: 'Invalid conversation ID' });

    const conv = await Conversation.findById(conversationId).select('participants pinnedMessageId');
    if (!conv || !conv.participants.some((id) => String(id) === String(req.user.id))) {
      return res.status(403).json({ success: false, error: 'Not authorized' });
    }

    const nextPinnedId =
      messageId && String(conv.pinnedMessageId) === String(messageId) ? null : messageId;
    conv.pinnedMessageId = nextPinnedId;
    await conv.save();

    emitChatEvent(conv.participants, 'conversation_pinned', {
      conversationId: String(conv._id),
      pinnedMessageId: nextPinnedId ? String(nextPinnedId) : null,
    });

    return res.json({ success: true, pinnedMessageId: nextPinnedId ? String(nextPinnedId) : null });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to pin message' });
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
