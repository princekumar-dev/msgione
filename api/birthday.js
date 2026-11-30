import { Birthday, Connection } from '../models.js';

export default async function birthdayHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/today')) return getTodayBirthdays(req, res);
  if (req.method === 'POST' && req.path.match(/\/([^\/]+)\/wish$/)) return sendWish(req, res);
  if (req.method === 'GET' && req.path.match(/\/([^\/]+)$/)) return getBirthdayByUser(req, res);
  return res.status(404).json({ success: false, error: 'Birthday endpoint not found' });
}

async function getTodayBirthdays(req, res) {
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
    })
      .populate('userId', 'name role profilePhoto department batch')
      .lean();

    const connections = await Connection.find({
      $or: [{ requesterId: req.user.id }, { recipientId: req.user.id }],
      status: 'accepted',
    }).lean();

    const connectedIds = new Set();
    connections.forEach((c) => {
      connectedIds.add(String(c.requesterId) === req.user.id ? String(c.recipientId) : String(c.requesterId));
    });

    const enriched = birthdays.map((b) => {
      const uid = typeof b.userId === 'object' && b.userId !== null ? String(b.userId._id) : String(b.userId);
      const wishedByMe = Array.isArray(b.wishesSent)
        ? b.wishesSent.some((id) => String(id) === req.user.id)
        : false;
      return {
        ...b,
        isConnected: connectedIds.has(uid),
        isWished: wishedByMe,
        isSelf: uid === req.user.id,
      };
    });

    // Connected birthdays first
    enriched.sort((a, b) => Number(b.isConnected) - Number(a.isConnected));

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

    const birthday = await Birthday.findOne({ userId });
    if (!birthday) return res.status(404).json({ success: false, error: 'Birthday record not found' });

    if (!birthday.wishesSent.some((id) => String(id) === req.user.id)) {
      birthday.wishesSent.push(req.user.id);
      birthday.wishCount = birthday.wishesSent.length;
      birthday.isWished = true;
      await birthday.save();
    }

    return res.json({ success: true, wishCount: birthday.wishCount, isWished: true });
  } catch (err) {
    console.error('Send wish error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send wish' });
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
