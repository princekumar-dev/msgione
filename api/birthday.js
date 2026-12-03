import { LRUCache } from 'lru-cache';
import { Birthday, Connection, Notification, Conversation, Message, User } from '../models.js';
import { sanitizeUserMedia, toAvatarUrl } from './mediaHelper.js';

const birthdayCalendarCache = new LRUCache({ max: 24, ttl: 1000 * 60 * 5 });

export default async function birthdayHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/today')) return getTodayBirthdays(req, res);
  if (req.method === 'GET' && req.path.endsWith('/calendar')) return getBirthdayCalendar(req, res);
  if (req.method === 'POST' && req.path.match(/\/acknowledge\/([^\/]+)$/)) return acknowledgeWish(req, res);
  if (req.method === 'POST' && req.path.match(/\/([^\/]+)\/wish$/)) return sendWish(req, res);
  if (req.method === 'GET' && req.path.match(/\/([^\/]+)$/)) return getBirthdayByUser(req, res);
  return res.status(404).json({ success: false, error: 'Birthday endpoint not found' });
}

async function getBirthdayCalendar(req, res) {
  try {
    const monthParam = Number(req.query?.month);
    const hasMonth = Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12;
    const cacheKey = hasMonth ? `m:${monthParam}` : 'all';
    const cached = birthdayCalendarCache.get(cacheKey);
    if (cached) {
      return res.json({ success: true, members: cached });
    }
    const monthFilter = hasMonth ? { $expr: { $eq: [{ $month: '$dateOfBirth' }, monthParam] } } : {};

    const [birthdayDocs, users] = await Promise.all([
      Birthday.find(monthFilter)
        .populate('userId', 'name role department batch profilePhoto')
        .lean(),
      User.find({ dateOfBirth: { $ne: null }, ...monthFilter })
        .select('name role department batch profilePhoto dateOfBirth')
        .lean(),
    ]);

    const byId = new Map();

    for (const b of birthdayDocs) {
      const dob = b.dateOfBirth ? new Date(b.dateOfBirth) : null;
      if (!dob || Number.isNaN(dob.getTime())) continue;
      const birthMonth = dob.getUTCMonth() + 1;
      const birthDay = dob.getUTCDate();
      const u = typeof b.userId === 'object' && b.userId !== null ? b.userId : null;
      const uid = String(u?._id || b.userId || '');
      if (!uid) continue;
      byId.set(uid, {
        _id: uid,
        name: u?.name || b.userName || 'Campus Member',
        role: u?.role || b.userRole || 'student',
        department: u?.department || '',
        batch: u?.batch || '',
        profilePhoto: toAvatarUrl(uid, u?.profilePhoto || b.userPhoto || ''),
        birthMonth,
        birthDay,
      });
    }

    for (const u of users) {
      const dob = u.dateOfBirth ? new Date(u.dateOfBirth) : null;
      if (!dob || Number.isNaN(dob.getTime())) continue;
      const birthMonth = dob.getUTCMonth() + 1;
      const birthDay = dob.getUTCDate();
      if (hasMonth && birthMonth !== monthParam) continue;
      const uid = String(u._id);
      if (byId.has(uid)) continue;
      byId.set(uid, {
        _id: uid,
        name: u.name,
        role: u.role,
        department: u.department || '',
        batch: u.batch || '',
        profilePhoto: toAvatarUrl(uid, u.profilePhoto),
        birthMonth,
        birthDay,
      });
    }

    const members = Array.from(byId.values()).sort(
      (a, b) => a.birthDay - b.birthDay || a.name.localeCompare(b.name)
    );
    birthdayCalendarCache.set(cacheKey, members);
    return res.json({ success: true, members });
  } catch (error) {
    console.error('Birthday calendar load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load birthday calendar' });
  }
}

async function ensureBirthdayNotifications(reqUser, enrichedBirthdays, year) {
  try {
    const me = await User.findById(reqUser.id).select('name email dateOfBirth').lean();
    if (!me) return;

    const now = new Date();
    const m = now.getUTCMonth() + 1;
    const d = now.getUTCDate();
    const dob = me.dateOfBirth ? new Date(me.dateOfBirth) : null;
    const isMyBirthdayByUser = dob && dob.getUTCMonth() + 1 === m && dob.getUTCDate() === d;
    const isMyBirthdayInList = enrichedBirthdays.some((b) => b.isSelf);

    if (isMyBirthdayByUser || isMyBirthdayInList) {
      const letterUrl = `#birthday-letter-${year}`;
      const existingLetter = await Notification.findOne({
        userId: reqUser.id,
        type: 'birthday',
        url: letterUrl,
      }).lean();

      if (!existingLetter) {
        await Notification.create({
          userId: reqUser.id,
          userEmail: me.email || reqUser.email || 'member@msec.edu.in',
          title: 'Happy Birthday from MSGI ONE Family 🎂',
          message: `Dear ${me.name || 'Friend'}, a warm birthday letter from the MSGI ONE Family is waiting for you. Tap to open.`,
          url: letterUrl,
          type: 'birthday',
          actionStatus: 'pending',
          read: false,
        });
      }
    }

    // Ensure today's campus birthday reminder notifications exist for all non-self birthdays
    for (const b of enrichedBirthdays) {
      if (b.isSelf) continue;
      const uid = typeof b.userId === 'object' && b.userId !== null ? String(b.userId._id) : String(b.userId);
      const friendName = (typeof b.userId === 'object' && b.userId?.name) || b.userName || 'A campus member';
      const friendUrl = `#birthday-friend-${uid}-${year}`;
      const existing = await Notification.findOne({
        userId: reqUser.id,
        type: 'birthday',
        url: friendUrl,
      }).lean();

      if (!existing) {
        await Notification.create({
          userId: reqUser.id,
          userEmail: me.email || reqUser.email || 'member@msec.edu.in',
          title: `🎂 It's ${friendName}'s Birthday Today!`,
          message: b.isConnected
            ? `Send a warm birthday wish to ${friendName} — it will appear in their notifications & chats.`
            : `${friendName} from the MSEC community is celebrating today! Send a warm birthday wish.`,
          url: friendUrl,
          type: 'birthday',
          senderId: uid,
          actionStatus: b.isWished ? 'accepted' : 'pending',
          read: false,
        });
      }
    }
  } catch (err) {
    console.error('ensureBirthdayNotifications error:', err);
  }
}

async function getTodayBirthdays(req, res) {
  try {
    const now = new Date();
    const month = now.getUTCMonth() + 1;
    const day = now.getUTCDate();

    const todayFilter = {
      $expr: {
        $and: [
          { $eq: [{ $month: '$dateOfBirth' }, month] },
          { $eq: [{ $dayOfMonth: '$dateOfBirth' }, day] },
        ],
      },
    };
    const [birthdayRecords, users, connections] = await Promise.all([
      Birthday.find({
        ...todayFilter,
        year: now.getUTCFullYear(),
      })
        .populate('userId', 'name role profilePhoto department batch updatedAt isActive')
        .lean(),
      User.find({ isActive: true, dateOfBirth: { $ne: null }, ...todayFilter })
        .select('name role profilePhoto department batch updatedAt dateOfBirth')
        .lean(),
      Connection.find({
        $or: [{ requesterId: req.user.id }, { recipientId: req.user.id }],
        status: 'accepted',
      }).lean(),
    ]);

    const birthdayByUser = new Map();
    birthdayRecords.forEach((birthday) => {
      const uid = birthday.userId
        ? String(typeof birthday.userId === 'object' ? birthday.userId._id : birthday.userId)
        : '';
      if (uid && birthday.userId?.isActive !== false) birthdayByUser.set(uid, birthday);
    });
    users.forEach((user) => {
      const uid = String(user._id);
      if (!birthdayByUser.has(uid)) {
        birthdayByUser.set(uid, {
          userId: user,
          userName: user.name,
          userPhoto: user.profilePhoto,
          dateOfBirth: user.dateOfBirth,
          wishesSent: [],
          updatedAt: user.updatedAt,
          createdAt: user.createdAt,
        });
      }
    });

    const connectedIds = new Set();
    connections.forEach((c) => {
      connectedIds.add(String(c.requesterId) === req.user.id ? String(c.recipientId) : String(c.requesterId));
    });

    const enriched = Array.from(birthdayByUser.values()).map((b) => {
      const uid = typeof b.userId === 'object' && b.userId !== null ? String(b.userId._id) : String(b.userId);
      const wishedByMe = Array.isArray(b.wishesSent)
        ? b.wishesSent.some((id) => String(id) === req.user.id)
        : false;
      return {
        ...b,
        userId: sanitizeUserMedia(b.userId),
        userPhoto: toAvatarUrl(
          b.userId?._id || b.userId,
          b.userPhoto,
          b.updatedAt || b.createdAt
        ),
        isConnected: connectedIds.has(uid),
        isWished: wishedByMe,
        isSelf: uid === req.user.id,
      };
    });

    // Connected birthdays first
    enriched.sort((a, b) => Number(b.isConnected) - Number(a.isConnected));

    // Auto-create today's MSGI ONE letter & connected friend birthday notifications
    await ensureBirthdayNotifications(req.user, enriched, now.getFullYear());

    return res.json({ success: true, birthdays: enriched });
  } catch (err) {
    console.error('Today birthdays error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch birthdays' });
  }
}

async function sendWish(req, res) {
  try {
    const match = req.path.match(/\/([^\/]+)\/wish$/);
    const userId = match?.[1];
    if (!userId) return res.status(400).json({ success: false, error: 'Invalid user ID' });

    const customMsg = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const wishText = customMsg || 'Happy Birthday! Wishing you a wonderful year ahead filled with joy and success! 🎂✨';

    const year = new Date().getFullYear();
    let birthday = await Birthday.findOne({ userId });
    if (birthday) {
      if (!birthday.wishesSent.some((id) => String(id) === req.user.id)) {
        birthday.wishesSent.push(req.user.id);
        birthday.wishCount = birthday.wishesSent.length;
        birthday.isWished = true;
        await birthday.save();
      }
    }

    const [sender, recipient] = await Promise.all([
      User.findById(req.user.id).select('name email').lean(),
      User.findById(userId).select('name email').lean(),
    ]);

    if (recipient) {
      const senderName = sender?.name || req.user.name || 'A connection';
      // 1. Send birthday wish notification to recipient (Birthdays section with Acknowledge option)
      await Notification.create({
        userId,
        userEmail: recipient.email || 'member@msec.edu.in',
        title: `🎂 Birthday Wish from ${senderName}`,
        message: wishText,
        url: `/messages?user=${req.user.id}`,
        type: 'birthday',
        senderId: req.user.id,
        actionStatus: 'pending',
        read: false,
      });

      // 2. Also deliver the birthday wish into Chats so it appears in Messages
      let conv = await Conversation.findOne({
        isGroup: false,
        participants: { $all: [req.user.id, userId], $size: 2 },
      });
      if (!conv) {
        conv = await Conversation.create({
          participants: [req.user.id, userId],
          participantNames: [senderName, recipient.name || 'User'],
          isGroup: false,
        });
      }
      await Message.create({
        conversationId: conv._id,
        senderId: req.user.id,
        senderName,
        text: `🎂 Birthday Wish: ${wishText}`,
        readBy: [req.user.id],
      });
      await Conversation.findByIdAndUpdate(conv._id, { lastMessageAt: new Date() });
    }

    // Mark sender's friend-birthday reminder notification as wished/read
    await Notification.updateMany(
      { userId: req.user.id, type: 'birthday', url: `#birthday-friend-${userId}-${year}` },
      { $set: { actionStatus: 'accepted', read: true } }
    );

    return res.json({
      success: true,
      wishCount: birthday?.wishCount ?? 1,
      isWished: true,
    });
  } catch (err) {
    console.error('Send wish error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send wish' });
  }
}

async function acknowledgeWish(req, res) {
  try {
    const match = req.path.match(/\/acknowledge\/([^\/]+)$/);
    const notifId = match?.[1];
    if (!notifId) return res.status(400).json({ success: false, error: 'Invalid notification ID' });

    const notif = await Notification.findOneAndUpdate(
      { _id: notifId, userId: req.user.id },
      { $set: { actionStatus: 'accepted', read: true } },
      { new: true }
    ).lean();

    if (!notif) return res.status(404).json({ success: false, error: 'Notification not found' });
    return res.json({ success: true, notification: notif });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to acknowledge birthday wish' });
  }
}

async function getBirthdayByUser(req, res) {
  try {
    const userId = req.path.split('/').pop();
    const birthday = await Birthday.findOne({ userId }).lean();
    return res.json({ success: true, birthday });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to fetch birthday' });
  }
}
