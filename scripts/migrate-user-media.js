import 'dotenv/config';
import mongoose from 'mongoose';
import { connectToDatabase } from '../lib/mongo.js';
import { User, UserMedia, Post, Story, MediaAsset } from '../models.js';

async function run() {
  await connectToDatabase();
  const cursor = User.find({
    $or: [
      { profilePhoto: { $regex: '^data:image/' } },
      { coverPhoto: { $regex: '^data:image/' } },
    ],
  })
    .select('_id profilePhoto coverPhoto updatedAt')
    .cursor();

  let migratedUsers = 0;
  let migratedFields = 0;

  for await (const user of cursor) {
    const versionMs = (user.updatedAt ? new Date(user.updatedAt) : new Date()).getTime();
    const set = {};

    if (typeof user.profilePhoto === 'string' && user.profilePhoto.startsWith('data:image/')) {
      await UserMedia.findOneAndUpdate(
        { userId: user._id, field: 'profilePhoto' },
        { $set: { dataUrl: user.profilePhoto } },
        { upsert: true }
      );
      set.profilePhoto = `/api/users/avatar/${user._id}?v=${versionMs}`;
      migratedFields++;
    }

    if (typeof user.coverPhoto === 'string' && user.coverPhoto.startsWith('data:image/')) {
      await UserMedia.findOneAndUpdate(
        { userId: user._id, field: 'coverPhoto' },
        { $set: { dataUrl: user.coverPhoto } },
        { upsert: true }
      );
      set.coverPhoto = `/api/users/cover/${user._id}?v=${versionMs}`;
      migratedFields++;
    }

    if (Object.keys(set).length > 0) {
      await User.updateOne({ _id: user._id }, { $set: set });
      migratedUsers++;
    }
  }

  let migratedPosts = 0;
  let migratedPostAssets = 0;
  const postCursor = Post.find({ 'media.url': { $regex: '^data:image/.+' } })
    .select('_id media')
    .cursor();

  for await (const post of postCursor) {
    let changed = false;
    const nextMedia = (post.media || []).map((item, idx) => {
      if (item && typeof item.url === 'string' && item.url.startsWith('data:image/') && item.url !== 'data:image/') {
        changed = true;
        return { item, idx };
      }
      return null;
    });

    if (changed) {
      const updatedMedia = [...post.media];
      for (const entry of nextMedia) {
        if (!entry) continue;
        await MediaAsset.findOneAndUpdate(
          { kind: 'post', recordId: post._id, mediaIndex: entry.idx },
          { $set: { dataUrl: entry.item.url } },
          { upsert: true }
        );
        updatedMedia[entry.idx] = { ...(updatedMedia[entry.idx].toObject?.() || updatedMedia[entry.idx]), url: 'data:image/' };
        migratedPostAssets++;
      }
      await Post.updateOne({ _id: post._id }, { $set: { media: updatedMedia } });
      migratedPosts++;
    }
  }

  let migratedStories = 0;
  const storyCursor = Story.find({ mediaUrl: { $regex: '^data:image/.+' } })
    .select('_id mediaUrl')
    .cursor();

  for await (const story of storyCursor) {
    if (typeof story.mediaUrl === 'string' && story.mediaUrl.startsWith('data:image/') && story.mediaUrl !== 'data:image/') {
      await MediaAsset.findOneAndUpdate(
        { kind: 'story', recordId: story._id, mediaIndex: 0 },
        { $set: { dataUrl: story.mediaUrl } },
        { upsert: true }
      );
      await Story.updateOne({ _id: story._id }, { $set: { mediaUrl: 'data:image/' } });
      migratedStories++;
    }
  }

  console.log(
    `Migrated ${migratedFields} user media fields (${migratedUsers} users), ${migratedPostAssets} post assets (${migratedPosts} posts), and ${migratedStories} stories.`
  );
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
