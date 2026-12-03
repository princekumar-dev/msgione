import { beforeEach, describe, expect, it, vi } from 'vitest';

const models = vi.hoisted(() => ({
  AidRequest: {
    exists: vi.fn(),
    findOneAndUpdate: vi.fn(),
  },
  AlumniAvailability: {},
  Birthday: {
    find: vi.fn(),
  },
  Connection: {
    create: vi.fn(),
    find: vi.fn(),
    findById: vi.fn(),
    findOne: vi.fn(),
  },
  Conversation: {
    findById: vi.fn(),
  },
  EventRSVP: {
    countDocuments: vi.fn(),
    deleteOne: vi.fn(),
    exists: vi.fn(),
    find: vi.fn(),
    updateOne: vi.fn(),
  },
  Message: {
    find: vi.fn(),
    findOne: vi.fn(),
    updateMany: vi.fn(),
  },
  MentorshipRequest: {
    findByIdAndUpdate: vi.fn(),
    findOneAndUpdate: vi.fn(),
  },
  Notification: {
    create: vi.fn(),
    findOne: vi.fn(),
    updateMany: vi.fn(),
  },
  OpportunityApplication: {
    create: vi.fn(),
    exists: vi.fn(),
  },
  Post: {
    aggregate: vi.fn(),
    countDocuments: vi.fn(),
    create: vi.fn(),
    find: vi.fn(),
    findById: vi.fn(),
  },
  User: {
    create: vi.fn(),
    find: vi.fn(),
    findById: vi.fn(),
    findOne: vi.fn(),
  },
}));

vi.mock('../models.js', () => models);

import authHandler from './auth.js';
import birthdayHandler from './birthday.js';
import campusHandler from './campus.js';
import connectionsHandler from './connections.js';
import messagesHandler from './messages.js';
import postsHandler from './posts.js';
import { generateToken } from '../lib/auth.js';

const viewerId = '507f1f77bcf86cd799439011';
const authorId = '507f1f77bcf86cd799439012';
const postId = '507f1f77bcf86cd799439013';
const conversationId = '507f1f77bcf86cd799439014';

function makeQuery(value) {
  const query = {
    lean: vi.fn(async () => value),
    limit: vi.fn(() => query),
    populate: vi.fn(() => query),
    select: vi.fn(() => query),
    skip: vi.fn(() => query),
    sort: vi.fn(() => query),
  };
  return query;
}

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('API regression coverage', () => {
  it('rejects public administrator signup before creating a user', async () => {
    const res = makeResponse();

    await authHandler({
      method: 'POST',
      path: '/api/auth/signup',
      body: { email: 'admin@example.test', password: 'pass', name: 'Admin', role: 'admin' },
    }, res);

    expect(res.statusCode).toBe(400);
    expect(models.User.create).not.toHaveBeenCalled();
    expect(models.User.findOne).not.toHaveBeenCalled();
  });

  it('accepts a valid signed token in the auth verification route', async () => {
    const user = {
      _id: viewerId,
      email: 'member@example.test',
      role: 'student',
      name: 'Member',
      isActive: true,
    };
    models.User.findById.mockReturnValue(makeQuery(user));
    const token = generateToken(user);
    const res = makeResponse();

    await authHandler({
      method: 'GET',
      path: '/api/auth/verify',
      headers: { authorization: `Bearer ${token}` },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe(user.email);
  });

  it('excludes non-public posts from the default feed query', async () => {
    models.Connection.find.mockReturnValue(makeQuery([]));
    models.User.findById.mockReturnValue(makeQuery({ department: 'Engineering' }));
    models.Post.aggregate.mockResolvedValue([]);
    const res = makeResponse();

    await postsHandler({
      method: 'GET',
      path: '/api/posts/feed',
      query: {},
      user: { id: viewerId, role: 'student' },
    }, res);

    const match = models.Post.aggregate.mock.calls[0][0][0].$match;
    expect(match.$or).toContainEqual({ visibility: 'public' });
    expect(match.$or).not.toContainEqual({ visibility: 'connections-only' });
    expect(match.$or).not.toContainEqual({ visibility: 'department-only' });
    expect(res.statusCode).toBe(200);
  });

  it('hides an unreadable private post from direct reads', async () => {
    models.Post.findById.mockReturnValue(makeQuery({
      _id: postId,
      authorId,
      visibility: 'connections-only',
      comments: [],
    }));
    models.Connection.findOne.mockReturnValue(makeQuery(null));
    models.User.findById.mockReturnValue(makeQuery({ department: 'Engineering' }));
    const res = makeResponse();

    await postsHandler({
      method: 'GET',
      path: `/api/posts/post/${postId}`,
      user: { id: viewerId, role: 'student' },
    }, res);

    expect(res.statusCode).toBe(404);
    expect(res.body.error).toBe('Post not found');
  });

  it('uses the profile ID when reading a user post list', async () => {
    models.Connection.findOne.mockReturnValue(makeQuery(null));
    models.User.findById.mockReturnValue(makeQuery({ department: 'Engineering' }));
    models.Post.find.mockReturnValue(makeQuery([]));
    const res = makeResponse();

    await postsHandler({
      method: 'GET',
      path: `/api/posts/user/${authorId}/posts`,
      query: {},
      user: { id: viewerId, role: 'student' },
    }, res);

    expect(models.Post.find).toHaveBeenCalledWith(expect.objectContaining({ authorId }));
    expect(res.statusCode).toBe(200);
  });

  it('does not expose or mark messages read for a non-participant', async () => {
    models.Conversation.findById.mockReturnValue(makeQuery({ participants: [authorId] }));
    const res = makeResponse();

    await messagesHandler({
      method: 'GET',
      path: `/api/messages/conversation/${conversationId}/messages`,
      query: {},
      user: { id: viewerId },
    }, res);

    expect(res.statusCode).toBe(403);
    expect(models.Message.find).not.toHaveBeenCalled();
    expect(models.Message.updateMany).not.toHaveBeenCalled();
    expect(models.Notification.updateMany).not.toHaveBeenCalled();
  });

  it('lists birthdays from user profiles even without a Birthday record', async () => {
    const now = new Date();
    const user = {
      _id: authorId,
      name: 'Birthday Member',
      role: 'student',
      dateOfBirth: new Date(Date.UTC(2000, now.getUTCMonth(), now.getUTCDate())),
      isActive: true,
    };
    models.Birthday.find.mockReturnValue(makeQuery([]));
    models.User.find.mockReturnValue(makeQuery([user]));
    models.User.findById.mockReturnValue(makeQuery({ name: 'Viewer', email: 'viewer@example.test' }));
    models.Connection.find.mockReturnValue(makeQuery([]));
    models.Notification.findOne.mockReturnValue(makeQuery(null));
    const res = makeResponse();

    await birthdayHandler({
      method: 'GET',
      path: '/api/birthday/today',
      user: { id: viewerId, email: 'viewer@example.test' },
    }, res);

    expect(models.User.find).toHaveBeenCalledWith(expect.objectContaining({
      isActive: true,
      dateOfBirth: { $ne: null },
      $expr: expect.any(Object),
    }));
    expect(res.statusCode).toBe(200);
    expect(res.body.birthdays).toHaveLength(1);
    expect(res.body.birthdays[0].userId._id).toBe(authorId);
  });

  it('restricts aid feedback updates to the requesting student', async () => {
    models.AidRequest.findOneAndUpdate.mockReturnValue(makeQuery(null));
    models.AidRequest.exists.mockResolvedValue({ _id: postId });
    const res = makeResponse();

    await campusHandler({
      method: 'POST',
      path: `/aid/${postId}/feedback`,
      body: { signals: ['fees'] },
      user: { id: viewerId, role: 'student' },
    }, res);

    expect(models.AidRequest.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, studentId: viewerId },
      expect.any(Object),
      { new: true }
    );
    expect(res.statusCode).toBe(403);
  });

  it('blocks event RSVP reads and writes for an unreadable private event', async () => {
    models.Post.findById.mockReturnValue(makeQuery({
      authorId,
      category: 'event',
      visibility: 'connections-only',
    }));
    models.Connection.findOne.mockReturnValue(makeQuery(null));
    models.User.findById.mockReturnValue(makeQuery({ department: 'Engineering' }));
    const readRes = makeResponse();
    const writeRes = makeResponse();

    await campusHandler({
      method: 'GET',
      path: `/events/${postId}/rsvp`,
      user: { id: viewerId, role: 'student' },
    }, readRes);
    await campusHandler({
      method: 'POST',
      path: `/events/${postId}/rsvp`,
      body: { attending: true },
      user: { id: viewerId, role: 'student' },
    }, writeRes);

    expect(readRes.statusCode).toBe(404);
    expect(writeRes.statusCode).toBe(404);
    expect(models.EventRSVP.countDocuments).not.toHaveBeenCalled();
    expect(models.EventRSVP.updateOne).not.toHaveBeenCalled();
  });

  it('blocks application reads and writes for an unreadable private opportunity', async () => {
    models.Post.findById.mockReturnValue(makeQuery({
      authorId,
      authorRole: 'alumni',
      category: 'opportunity',
      visibility: 'connections-only',
    }));
    models.Connection.findOne.mockReturnValue(makeQuery(null));
    models.User.findById.mockReturnValue(makeQuery({ department: 'Engineering' }));
    const statusRes = makeResponse();
    const applyRes = makeResponse();

    await campusHandler({
      method: 'GET',
      path: `/applications/${postId}/status`,
      user: { id: viewerId, role: 'student' },
    }, statusRes);
    await campusHandler({
      method: 'POST',
      path: `/applications/${postId}`,
      body: { conversationId, messageId: conversationId },
      user: { id: viewerId, role: 'student' },
    }, applyRes);

    expect(statusRes.statusCode).toBe(404);
    expect(applyRes.statusCode).toBe(404);
    expect(models.OpportunityApplication.exists).not.toHaveBeenCalled();
    expect(models.OpportunityApplication.create).not.toHaveBeenCalled();
  });

  it('restricts mentorship feedback to the request participants', async () => {
    models.MentorshipRequest.findOneAndUpdate.mockReturnValue(makeQuery(null));
    const res = makeResponse();

    await campusHandler({
      method: 'POST',
      path: `/mentorship/requests/${postId}/feedback`,
      body: { note: 'Not the request participant' },
      user: { id: viewerId, role: 'student' },
    }, res);

    expect(models.MentorshipRequest.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, $or: [{ studentId: viewerId }, { alumniId: viewerId }] },
      expect.any(Object),
      { new: true }
    );
    expect(res.statusCode).toBe(404);
  });

  it('allows a mentorship participant to submit feedback', async () => {
    models.MentorshipRequest.findOneAndUpdate.mockReturnValue(makeQuery({ _id: postId }));
    const res = makeResponse();

    await campusHandler({
      method: 'POST',
      path: `/mentorship/requests/${postId}/feedback`,
      body: { signals: ['Very Helpful'] },
      user: { id: viewerId, role: 'student' },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('reuses a rejected connection request when the sender retries', async () => {
    const connection = {
      _id: conversationId,
      requesterId: authorId,
      recipientId: viewerId,
      status: 'rejected',
      save: vi.fn().mockResolvedValue(undefined),
    };
    const recipient = { _id: authorId, email: 'recipient@example.test' };
    const requester = { name: 'Requester' };
    models.User.findById.mockImplementation((id) =>
      id === authorId ? recipient : makeQuery(requester)
    );
    models.Connection.findOne.mockResolvedValue(connection);
    models.Notification.create.mockResolvedValue({});
    const res = makeResponse();

    await connectionsHandler({
      method: 'POST',
      path: '/api/connections/send',
      body: { recipientId: authorId },
      user: { id: viewerId },
    }, res);

    expect(res.statusCode).toBe(201);
    expect(connection.status).toBe('pending');
    expect(connection.requesterId).toBe(viewerId);
    expect(connection.recipientId).toBe(authorId);
    expect(models.Connection.create).not.toHaveBeenCalled();
  });

  it('creates comment notifications using the Notification schema fields', async () => {
    const post = {
      authorId,
      visibility: 'public',
      comments: [],
      save: vi.fn().mockResolvedValue(undefined),
    };
    models.Post.findById.mockResolvedValue(post);
    models.User.findById.mockImplementation((id) => makeQuery(
      id === viewerId
        ? { _id: viewerId, name: 'Commenter', role: 'student' }
        : { _id: authorId, email: 'author@example.test' }
    ));
    models.Notification.create.mockResolvedValue({});
    const res = makeResponse();

    await postsHandler({
      method: 'POST',
      path: `/api/posts/${postId}/comment`,
      body: { text: 'Nice work' },
      user: { id: viewerId },
    }, res);

    expect(res.statusCode).toBe(201);
    expect(models.Notification.create).toHaveBeenCalledWith(expect.objectContaining({
      userEmail: 'author@example.test',
      type: 'post',
      message: 'Nice work',
      url: '/dashboard',
    }));
  });
});
