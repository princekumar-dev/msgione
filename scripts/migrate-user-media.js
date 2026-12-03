import 'dotenv/config';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { connectToDatabase } from '../lib/mongo.js';
import { User, UserMedia, Post, Story, MediaAsset } from '../models.js';

async function shrinkToWebp(dataUrl, maxDim) {
  const match = typeof dataUrl === 'string' && dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return null;
  if (match[1] === 'image/gif' || match[1] === 'image/svg+xml') return null;
  const buf = Buffer.from(match[2], 'base64');
  const out = await sharp(buf, { limitInputPixels: 40000000 })
    .rotate()
    .resize({ ...maxDim, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 2 })
    .toBuffer();
  return `data:image/webp;base64,${out.toString('base64')}`;
}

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

  let optimizedUserMedia = 0;
  const userMediaDocs = await UserMedia.find({}).select('_id field dataUrl').lean();
  for (const doc of userMediaDocs) {
    if (doc.dataUrl && doc.dataUrl.length > 100 * 1024) {
      const dim = doc.field === 'profilePhoto' ? { width: 512, height: 512 } : { width: 1800, height: 1200 };
      const compact = await shrinkToWebp(doc.dataUrl, dim);
      if (compact && compact.length < doc.dataUrl.length) {
        await UserMedia.updateOne({ _id: doc._id }, { $set: { dataUrl: compact } });
        optimizedUserMedia++;
      }
    }
  }

  let optimizedMediaAssets = 0;
  const mediaAssets = await MediaAsset.find({}).select('_id dataUrl').lean();
  for (const asset of mediaAssets) {
    if (asset.dataUrl && asset.dataUrl.length > 120 * 1024) {
      const compact = await shrinkToWebp(asset.dataUrl, { width: 1440, height: 1920 });
      if (compact && compact.length < asset.dataUrl.length) {
        await MediaAsset.updateOne({ _id: asset._id }, { $set: { dataUrl: compact } });
        optimizedMediaAssets++;
      }
    }
  }

  console.log(
    `Migrated ${migratedFields} user media fields (${migratedUsers} users), ${migratedPostAssets} post assets (${migratedPosts} posts), ${migratedStories} stories, compressed ${optimizedUserMedia} UserMedia and ${optimizedMediaAssets} MediaAsset docs.`
  );
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
