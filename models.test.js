import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Connection, Notification } from './models.js';

describe('Mongoose schema regressions', () => {
  it('accepts rejected connection status for request retries', async () => {
    const connection = new Connection({
      requesterId: new mongoose.Types.ObjectId(),
      recipientId: new mongoose.Types.ObjectId(),
      status: 'rejected',
    });

    await expect(connection.validate()).resolves.toBeUndefined();
  });

  it('accepts post comment notifications with the required schema fields', async () => {
    const notification = new Notification({
      userId: new mongoose.Types.ObjectId(),
      userEmail: 'author@example.test',
      title: 'A member commented on your post',
      message: 'Nice work',
      url: '/dashboard',
      type: 'post',
      senderId: new mongoose.Types.ObjectId(),
    });

    await expect(notification.validate()).resolves.toBeUndefined();
  });
});
