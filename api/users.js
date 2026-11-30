import { User, Connection, Birthday, Post } from '../models.js';

export default async function usersHandler(req, res) {
  if (req.method === 'GET' && req.path.endsWith('/me')) return getMe(req, res);
  if (req.method === 'GET' && req.path.endsWith('/search')) return searchUsers(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)\/posts$/)) return getUserPosts(req, res);
  if (req.method === 'GET' && req.path.match(/\/user\/([^\/]+)$/)) return getUserById(req, res);
  if (req.method === 'PUT' && req.path.endsWith('/profile')) return updateProfile(req, res);
  if (req.method === 'GET' && req.path.endsWith('/birthdays')) return getBirthdays(req, res);
  return res.status(404).json({ success: false, error: 'User endpoint not found' });
}

async function getMe(req, res) {
  try {
    const user = await User.findById(req.user.id).select('-password').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    return res.json({ success: true, user });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch profile' });
  }
}

async function searchUsers(req, res) {
  try {
    const { q, role, department, batch, limit = 20, skip = 0 } = req.query || {};
    const filter = { isActive: true, _id: { $ne: req.user.id } };

    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { department: { $regex: q, $options: 'i' } },
        ...(q.match(/^\d+$/) ? [{ rollNumber: q }, { batch: q }] : []),
      ];
    }
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (batch) filter.batch = batch;

    const users = await User.find(filter)
      .select('name role department batch section rollNumber employeeId graduationYear profession company profilePhoto coverPhoto bio skills interests dateOfBirth location createdAt')
      .sort({ name: 1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    // Add connection status for each user
    const userIds = users.map(u => u._id);
    const connections = await Connection.find({
      $or: [
        { requesterId: req.user.id, recipientId: { $in: userIds } },
        { recipientId: req.user.id, requesterId: { $in: userIds } },
      ],
    }).lean();

    const connMap = {};
    connections.forEach(c => {
      const key = c.requesterId.toString() + ':' + c.recipientId.toString();
      const revKey = c.recipientId.toString() + ':' + c.requesterId.toString();
      connMap[key] = c.status;
      connMap[revKey] = c.status;
    });

    const enriched = users.map(u => {
      const key = req.user.id + ':' + u._id.toString();
      return { ...u, connectionStatus: connMap[key] || null, isSelf: u._id.toString() === req.user.id };
    });

    return res.json({ success: true, users: enriched, count: enriched.length });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ success: false, error: 'Search failed' });
  }
}

async function getUserById(req, res) {
  try {
    const userId = req.path.split('/').pop();
    const user = await User.findById(userId).select('-password').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const conn = await Connection.findOne({
      $or: [
        { requesterId: req.user.id, recipientId: userId },
        { recipientId: req.user.id, requesterId: userId },
      ],
    }).lean();

    return res.json({
      success: true,
      user: { ...user, connectionStatus: conn ? conn.status : null, isSelf: userId === req.user.id },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
}

async function updateProfile(req, res) {
  try {
    const updates = req.body || {};
    const allowed = ['name', 'department', 'batch', 'section', 'rollNumber', 'employeeId',
      'graduationYear', 'profession', 'company', 'phoneNumber', 'bio', 'skills', 'interests', 'dateOfBirth',
      'profilePhoto', 'coverPhoto', 'location'];
    const set = {};
    Object.keys(updates).forEach(k => {
      if (allowed.includes(k)) set[k] = updates[k];
    });
    set.updatedAt = new Date();

    const user = await User.findByIdAndUpdate(req.user.id, { $set: set }, { new: true }).select('-password').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    return res.json({ success: true, user });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Update failed' });
  }
}

async function getBirthdays(req, res) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const birthdays = await Birthday.find({
      dateOfBirth: { $gte: today, $lt: tomorrow },
      isWished: false,
    }).populate('userId', 'name role profilePhoto department batch').lean();

    return res.json({ success: true, birthdays });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch birthdays' });
  }
}

async function getUserPosts(req, res) {
  try {
    const match = req.path.match(/\/user\/([^\/]+)\/posts$/);
    const rawId = match?.[1];
    const targetId = !rawId || rawId === 'self' ? req.user.id : rawId;

    const posts = await Post.find({ authorId: targetId })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    return res.json({ success: true, posts });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to fetch user posts' });
  }
}
