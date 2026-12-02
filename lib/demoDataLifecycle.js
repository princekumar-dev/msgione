import {
  AidPledge,
  AidRequest,
  AlumniAvailability,
  Birthday,
  Connection,
  Conversation,
  DemoDataBatch,
  EndorsementRequest,
  EventRSVP,
  FacultyOpening,
  Message,
  MentorshipRequest,
  Notification,
  OpeningInterest,
  OpportunityApplication,
  Post,
  SkillEndorsement,
  Story,
  User,
} from '../models.js';

const demoModels = [
  ['users', User],
  ['posts', Post],
  ['connections', Connection],
  ['conversations', Conversation],
  ['messages', Message],
  ['notifications', Notification],
  ['birthdays', Birthday],
  ['stories', Story],
  ['aidRequests', AidRequest],
  ['aidPledges', AidPledge],
  ['facultyOpenings', FacultyOpening],
  ['openingInterests', OpeningInterest],
  ['eventRSVPs', EventRSVP],
  ['skillEndorsements', SkillEndorsement],
  ['alumniAvailabilities', AlumniAvailability],
  ['mentorshipRequests', MentorshipRequest],
  ['opportunityApplications', OpportunityApplication],
  ['endorsementRequests', EndorsementRequest],
];

export function assertDemoProductionTarget() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.MONGODB_URL;
  if (!uri || process.env.DEMO_SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Set DEMO_SEED_ALLOW_PRODUCTION=true and configure the production MongoDB URI before managing demo data.');
  }

  const parseableUri = uri
    .replace(/^mongodb\+srv:/, 'https:')
    .replace(/^mongodb:/, 'http:');
  const parsed = new URL(parseableUri);
  const database = decodeURIComponent(parsed.pathname.slice(1).split('/')[0]);
  if (!parsed.hostname.endsWith('.mongodb.net') || database.toLowerCase() !== 'msgione') {
    throw new Error('Refusing to manage demo data: expected the Atlas msgione database.');
  }
}

export async function ensureDemoExpiryIndexes() {
  await DemoDataBatch.collection.createIndex({ key: 1 }, { unique: true });
  await DemoDataBatch.collection.createIndex({ expiresAt: 1 });
  for (const [, Model] of demoModels) {
    await Model.collection.createIndex({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
  }
}

async function removeBatch(batch) {
  const documentIds = batch.documentIds || {};
  const idsFor = (key) => Array.isArray(documentIds[key]) ? documentIds[key] : [];
  const uniqueIds = (ids) => [...new Map(ids.map((id) => [String(id), id])).values()];
  const userIds = idsFor('users');
  const postIds = uniqueIds([
    ...idsFor('posts'),
    ...(userIds.length ? await Post.find({ authorId: { $in: userIds } }).distinct('_id') : []),
  ]);
  const conversationIds = uniqueIds([
    ...idsFor('conversations'),
    ...(userIds.length ? await Conversation.find({ participants: { $in: userIds } }).distinct('_id') : []),
  ]);
  const aidRequestIds = uniqueIds([
    ...idsFor('aidRequests'),
    ...(userIds.length
      ? await AidRequest.find({ $or: [{ studentId: { $in: userIds } }, { verifiedBy: { $in: userIds } }] }).distinct('_id')
      : []),
  ]);
  const openingIds = uniqueIds([
    ...idsFor('facultyOpenings'),
    ...(userIds.length ? await FacultyOpening.find({ facultyId: { $in: userIds } }).distinct('_id') : []),
  ]);

  if (userIds.length > 0) {
    const userIdSet = new Set(userIds.map(String));
    const postsWithDemoInteractions = await Post.find({
      authorId: { $nin: userIds },
      $or: [{ likes: { $in: userIds } }, { 'comments.userId': { $in: userIds } }],
    }).select('_id likes').lean();
    if (postsWithDemoInteractions.length > 0) {
      await Post.bulkWrite(postsWithDemoInteractions.map((post) => {
        const likes = (post.likes || []).filter((id) => !userIdSet.has(String(id)));
        return {
          updateOne: {
            filter: { _id: post._id },
            update: {
              $set: { likes, likeCount: likes.length },
              $pull: { comments: { userId: { $in: userIds } } },
            },
          },
        };
      }));
    }
  }

  await Promise.all([
    Message.deleteMany({ $or: [{ conversationId: { $in: conversationIds } }, { senderId: { $in: userIds } }] }),
    Notification.deleteMany({ $or: [{ userId: { $in: userIds } }, { senderId: { $in: userIds } }] }),
    Connection.deleteMany({ $or: [{ requesterId: { $in: userIds } }, { recipientId: { $in: userIds } }] }),
    EventRSVP.deleteMany({ $or: [{ postId: { $in: postIds } }, { userId: { $in: userIds } }] }),
    AidPledge.deleteMany({
      $or: [
        { aidRequestId: { $in: aidRequestIds } },
        { sponsorId: { $in: userIds } },
        { conversationId: { $in: conversationIds } },
      ],
    }),
    OpeningInterest.deleteMany({
      $or: [{ openingId: { $in: openingIds } }, { studentId: { $in: userIds } }],
    }),
    SkillEndorsement.deleteMany({
      $or: [{ studentId: { $in: userIds } }, { facultyId: { $in: userIds } }],
    }),
    AlumniAvailability.deleteMany({ alumniId: { $in: userIds } }),
    MentorshipRequest.deleteMany({
      $or: [
        { alumniId: { $in: userIds } },
        { studentId: { $in: userIds } },
        { conversationId: { $in: conversationIds } },
      ],
    }),
    OpportunityApplication.deleteMany({
      $or: [
        { postId: { $in: postIds } },
        { studentId: { $in: userIds } },
        { alumniId: { $in: userIds } },
        { conversationId: { $in: conversationIds } },
      ],
    }),
    EndorsementRequest.deleteMany({
      $or: [
        { studentId: { $in: userIds } },
        { mentorId: { $in: userIds } },
        { postId: { $in: postIds } },
        { conversationId: { $in: conversationIds } },
      ],
    }),
    AidRequest.deleteMany({
      $or: [
        { _id: { $in: aidRequestIds } },
        { studentId: { $in: userIds } },
        { verifiedBy: { $in: userIds } },
      ],
    }),
    FacultyOpening.deleteMany({
      $or: [{ _id: { $in: openingIds } }, { facultyId: { $in: userIds } }],
    }),
    Birthday.deleteMany({ userId: { $in: userIds } }),
    Story.deleteMany({ $or: [{ _id: { $in: idsFor('stories') } }, { authorId: { $in: userIds } }] }),
    Post.deleteMany({ $or: [{ _id: { $in: postIds } }, { authorId: { $in: userIds } }] }),
    Conversation.deleteMany({ _id: { $in: conversationIds } }),
    User.deleteMany({ _id: { $in: userIds } }),
  ]);

  await DemoDataBatch.deleteOne({ _id: batch._id });
}

export async function cleanupExpiredDemoBatches(now = new Date()) {
  const batches = await DemoDataBatch.find({ expiresAt: { $lte: now } }).lean();
  for (const batch of batches) {
    await removeBatch(batch);
  }
  return batches.length;
}

export async function cleanupDemoBatchByKey(key) {
  const batch = await DemoDataBatch.findOne({ key }).lean();
  if (!batch) return false;
  await removeBatch(batch);
  return true;
}
