import { Connection, User, Notification } from '../models.js';
import { fetchUserMediaProfiles, userMediaProjectionStages } from './mediaHelper.js';
import { clearUserSearchCache } from './users.js';
import { clearStoriesCache } from './stories.js';

export default async function connectionsHandler(req, res) {
  if (req.method === 'POST' && req.path.endsWith('/send')) return sendConnection(req, res);
  if (req.method === 'POST' && req.path.match(/\/connection\/([^\/]+)\/respond$/)) return respondConnection(req, res);
  if (req.method === 'GET' && req.path.match(/\/count\/([^\/]+)$/)) return getConnectionCount(req, res);
  if (req.method === 'GET' && req.path.endsWith('/my')) return getMyConnections(req, res);
  if (req.method === 'GET' && req.path.endsWith('/pending')) return getPendingConnections(req, res);
  if (req.method === 'GET' && req.path.match(/\/status\/([^\/]+)$/)) return getConnectionStatus(req, res);
  return res.status(404).json({ success: false, error: 'Connection endpoint not found' });
}

async function getConnectionCount(req, res) {
  try {
    const match = req.path.match(/\/count\/([^\/]+)$/);
    const userId = match?.[1];
    if (!userId || !/^[a-f\d]{24}$/i.test(userId)) {
      return res.status(400).json({ success: false, error: 'Valid user ID is required' });
    }

    const user = await User.findById(userId).select('_id').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const connections = await Connection.find({
      $or: [{ requesterId: userId }, { recipientId: userId }],
      status: 'accepted',
    }).select('requesterId recipientId').lean();
    const partnerIds = connections.map((connection) =>
      connection.requesterId.toString() === userId
        ? connection.recipientId
        : connection.requesterId
    );
    const count = await User.countDocuments({ _id: { $in: partnerIds }, isActive: true });

    return res.json({ success: true, count });
  } catch (err) {
    console.error('Connection count error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load connection count' });
  }
}

async function sendConnection(req, res) {
  try {
    const { recipientId, message } = req.body || {};
    if (!recipientId) {
      return res.status(400).json({ success: false, error: 'Recipient ID is required' });
    }
    if (recipientId === req.user.id) {
      return res.status(400).json({ success: false, error: 'Cannot connect with yourself' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) return res.status(404).json({ success: false, error: 'User not found' });

    let conn = await Connection.findOne({
      $or: [
        { requesterId: req.user.id, recipientId },
        { requesterId: recipientId, recipientId: req.user.id },
      ],
    });

    if (conn) {
      if (conn.status === 'accepted') return res.status(409).json({ success: false, error: 'Already connected' });
      if (conn.status === 'pending') return res.status(409).json({ success: false, error: 'Connection request already pending' });
      if (conn.status === 'blocked') return res.status(403).json({ success: false, error: 'Connection blocked' });
      if (conn.status === 'rejected') {
        conn.requesterId = req.user.id;
        conn.recipientId = recipientId;
        conn.message = message || '';
        conn.status = 'pending';
        await conn.save();
      }
    }

    if (!conn) {
      conn = await Connection.create({
        requesterId: req.user.id,
        recipientId,
        status: 'pending',
        message: message || '',
      });
    }

    const requester = await User.findById(req.user.id).lean();
    await Notification.create({
      userId: recipientId,
      userEmail: recipient.email,
      title: 'New connection request',
      message: `${requester.name} wants to connect with you`,
      url: `/connections`,
      type: 'connection',
      connectionId: conn._id,
      senderId: req.user.id,
      actionStatus: 'pending',
    });

    clearUserSearchCache();
    return res.status(201).json({ success: true, connection: conn });
  } catch (err) {
    console.error('Send connection error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send connection request' });
  }
}

async function respondConnection(req, res) {
  try {
    const match = req.path.match(/\/connection\/([^\/]+)\/respond$/);
    const connectionId = match?.[1];
    const { action } = req.body || {}; // 'accept' or 'reject'
    if (!connectionId || !['accept', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Invalid action' });
    }

    const conn = await Connection.findById(connectionId);
    if (!conn) return res.status(404).json({ success: false, error: 'Connection request not found' });
    if (conn.recipientId.toString() !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Not authorized to respond' });
    }

    conn.status = action === 'accept' ? 'accepted' : 'rejected';
    conn.updatedAt = new Date();
    await conn.save();

    await Notification.updateMany(
      { connectionId: conn._id, userId: req.user.id },
      { actionStatus: conn.status, read: true }
    );

    if (action === 'accept') {
      const requester = await User.findById(conn.requesterId).lean();
      await Notification.create({
        userId: conn.requesterId,
        userEmail: requester.email,
        title: 'Connection accepted',
        message: `${req.user.name} accepted your connection request`,
        url: `/profile/${req.user.id}`,
        type: 'connection',
        connectionId: conn._id,
        senderId: req.user.id,
        actionStatus: 'accepted',
      });
    }

    clearUserSearchCache();
    if (action === 'accept') clearStoriesCache();
    return res.json({ success: true, connection: conn });
  } catch (err) {
    console.error('Respond connection error:', err);
    return res.status(500).json({ success: false, error: 'Failed to respond to connection' });
  }
}

async function getMyConnections(req, res) {
  try {
    const connections = await Connection.find({
      $or: [{ requesterId: req.user.id }, { recipientId: req.user.id }],
      status: 'accepted',
    }).lean();

    const partnerIds = connections.map(c =>
      c.requesterId.toString() === req.user.id ? c.recipientId : c.requesterId
    );
    if (partnerIds.length === 0) {
      return res.json({ success: true, connections: [] });
    }

    const users = await User.aggregate([
      { $match: { _id: { $in: partnerIds }, isActive: true } },
      ...userMediaProjectionStages(),
      {
        $project: {
          name: 1,
          role: 1,
          department: 1,
          batch: 1,
          section: 1,
          profilePhoto: 1,
          bio: 1,
          skills: 1,
          interests: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);

    return res.json({ success: true, connections: users });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load connections' });
  }
}

async function getPendingConnections(req, res) {
  try {
    const pending = await Connection.find({
      recipientId: req.user.id,
      status: 'pending',
    }).sort({ createdAt: -1 }).lean();

    if (pending.length === 0) {
      return res.json({ success: true, pending: [] });
    }

    const requesterMap = await fetchUserMediaProfiles(pending.map((c) => c.requesterId));

    return res.json({
      success: true,
      pending: pending.map((connection) => ({
        ...connection,
        requesterId: requesterMap.get(String(connection.requesterId)) || connection.requesterId,
      })),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load pending requests' });
  }
}

async function getConnectionStatus(req, res) {
  try {
    const targetId = req.path.split('/').pop().replace('/status', '');
    const conn = await Connection.findOne({
      $or: [
        { requesterId: req.user.id, recipientId: targetId },
        { requesterId: targetId, recipientId: req.user.id },
      ],
    }).lean();
    return res.json({ success: true, status: conn ? conn.status : null });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to get connection status' });
  }
}
