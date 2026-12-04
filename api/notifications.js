import { LRUCache } from 'lru-cache';
import { Notification } from '../models.js';

const notifCountCache = new LRUCache({ max: 500, ttl: 1000 * 8 });

export default async function notificationsRouter(req, res) {
  const path = req.path.replace('/api/notifications', '');

  if (req.method === 'GET' && (path === '' || path === '/')) return getNotifications(req, res);
  if (req.method === 'GET' && path === '/count') return getCount(req, res);
  if (req.method === 'PATCH' && path.match(/\/([^\/]+)\/read$/)) return markRead(req, res);
  if (req.method === 'PATCH' && path === '/read-all') return markAllRead(req, res);
  if (req.method === 'DELETE' && (path === '' || path === '/')) return clearAllNotifications(req, res);
  if (req.method === 'DELETE' && path.match(/^\/([a-f\d]{24})$/i)) return deleteNotification(req, res);

  return res.status(404).json({ success: false, error: 'Notification endpoint not found' });
}

async function getNotifications(req, res) {
  try {
    const { limit = 50, skip = 0 } = req.query || {};
    const notifications = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();
    return res.json({ success: true, notifications });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load notifications' });
  }
}

async function getCount(req, res) {
  try {
    const userId = String(req.user.id);
    const cached = notifCountCache.get(userId);
    if (cached) {
      return res.json(cached);
    }
    const unread = await Notification.find({ userId, read: false })
      .select('type')
      .lean();
    let birthday = 0;
    let requests = 0;
    let other = 0;
    for (const n of unread) {
      if (n.type === 'birthday' || n.type === 'birthday_wish') {
        birthday += 1;
      } else if (n.type === 'connection' || n.type === 'connection_request') {
        requests += 1;
      } else {
        other += 1;
      }
    }
    const payload = {
      success: true,
      unreadCount: unread.length,
      counts: { birthday, requests, other },
    };
    notifCountCache.set(userId, payload);
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to get count' });
  }
}

async function markRead(req, res) {
  try {
    const match = req.path.match(/\/([^\/]+)\/read$/);
    const notifId = match?.[1];
    if (!notifId) return res.status(400).json({ success: false, error: 'Invalid notification ID' });
    await Notification.findOneAndUpdate(
      { _id: notifId, userId: req.user.id },
      { read: true }
    );
    notifCountCache.delete(String(req.user.id));
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to mark read' });
  }
}

async function markAllRead(req, res) {
  try {
    await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
    notifCountCache.delete(String(req.user.id));
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to mark all read' });
  }
}

async function deleteNotification(req, res) {
  try {
    const path = req.path.replace('/api/notifications', '');
    const match = path.match(/^\/([a-f\d]{24})$/i);
    const notifId = match?.[1];
    if (!notifId) return res.status(400).json({ success: false, error: 'Invalid notification ID' });
    await Notification.deleteOne({ _id: notifId, userId: req.user.id });
    notifCountCache.delete(String(req.user.id));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to remove notification' });
  }
}

async function clearAllNotifications(req, res) {
  try {
    await Notification.deleteMany({ userId: req.user.id });
    notifCountCache.delete(String(req.user.id));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to clear notifications' });
  }
}
