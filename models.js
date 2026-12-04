import mongoose from 'mongoose';

// ── User Schema (student / faculty / alumni / admin) ──
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  personalEmail: { type: String, trim: true, lowercase: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['student', 'faculty', 'alumni', 'admin'],
    required: true,
  },
  name: { type: String, required: true, trim: true },
  institution: { type: String, default: 'MSEC', trim: true },
  department: { type: String, trim: true },
  batch: { type: String, trim: true }, // e.g. "2024" for students/alumni, or joining year for faculty
  section: { type: String, trim: true },
  rollNumber: { type: String, trim: true }, // students
  employeeId: { type: String, trim: true }, // faculty
  graduationYear: { type: Number }, // alumni
  profession: { type: String, trim: true },
  company: { type: String, trim: true },
  phoneNumber: { type: String },
  profilePhoto: { type: String }, // Cloudinary URL
  coverPhoto: { type: String }, // Cloudinary URL
  bio: { type: String, maxlength: 500 },
  skills: [{ type: String, trim: true }],
  interests: [{ type: String, trim: true }],
  dateOfBirth: { type: Date }, // for birthday wishes
  location: {
    city: { type: String, trim: true },
    country: { type: String, trim: true },
    lat: { type: Number },
    lng: { type: Number },
  },
  isActive: { type: Boolean, default: true },
  emailVerified: { type: Boolean, default: false },
  e2eePublicKey: { type: String, default: '' },
  mentorMetrics: {
    endorsementsGiven: { type: Number, default: 0, min: 0 },
    guidanceChats: { type: Number, default: 0, min: 0 },
    helpfulSignals: { type: Number, default: 0, min: 0 },
    dominanceScore: { type: Number, default: 0, min: 0 },
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

UserSchema.index({ role: 1, isActive: 1, name: 1 });
UserSchema.index({ isActive: 1, name: 1 });
UserSchema.index({ isActive: 1, dateOfBirth: 1 });
UserSchema.index({ department: 1, role: 1 });
UserSchema.index({ batch: 1, role: 1 });

// ── Post Schema (LinkedIn-style feed) ──
const PostSchema = new mongoose.Schema({
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  authorName: { type: String, required: true },
  authorRole: { type: String, required: true },
  authorPhoto: { type: String },
  content: { type: String, default: '', maxlength: 5000 },
  media: [{
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    thumbnail: { type: String },
  }],
  visibility: {
    type: String,
    enum: ['public', 'alumni-only', 'department-only', 'connections-only'],
    default: 'public',
  },
  category: {
    type: String,
    enum: ['update', 'event', 'opportunity', 'achievement'],
    default: 'update',
    index: true,
  },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  likeCount: { type: Number, default: 0 },
  comments: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    userPhoto: { type: String },
    text: { type: String, required: true, maxlength: 1000 },
    reactions: [{ type: String, enum: ['like', 'love', 'celebrate', 'support', 'insightful', 'funny'] }],
    createdAt: { type: Date, default: Date.now },
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

PostSchema.index({ authorId: 1, createdAt: -1 });
PostSchema.index({ authorId: 1, visibility: 1, createdAt: -1 });
PostSchema.index({ visibility: 1, createdAt: -1 });
PostSchema.index({ createdAt: -1 });

// ── Connection Schema (like LinkedIn connections) ──
const ConnectionSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'blocked'],
    default: 'pending',
  },
  message: { type: String, maxlength: 300 }, // connection request note
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

ConnectionSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });
ConnectionSchema.index({ recipientId: 1, status: 1 });
ConnectionSchema.index({ requesterId: 1, status: 1 });

// ── Conversation Schema (WhatsApp-like chat) ──
const ConversationSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
  participantNames: [{ type: String }],
  isGroup: { type: Boolean, default: false },
  groupName: { type: String, trim: true },
  groupPhoto: { type: String },
  aidRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'AidRequest' },
  lastMessage: { type: String },
  lastMessageAt: { type: Date, default: Date.now },
  pinnedMessageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  unreadCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

ConversationSchema.index({ participants: 1, updatedAt: -1 });
ConversationSchema.index({ participants: 1, lastMessageAt: -1 });

// ── Message Schema ──
const MessageSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderName: { type: String, required: true },
  senderPhoto: { type: String },
  text: { type: String },
  media: [{
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'file'] },
    fileName: { type: String },
  }],
  reactions: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emoji: { type: String },
    createdAt: { type: Date, default: Date.now },
  }],
  replyTo: {
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    senderName: { type: String },
    text: { type: String },
  },
  card: {
    kind: { type: String, trim: true, maxlength: 40 },
    badge: { type: String, trim: true, maxlength: 60 },
    title: { type: String, trim: true, maxlength: 160 },
    subtitle: { type: String, trim: true, maxlength: 240 },
    amount: { type: Number },
    targetAmount: { type: Number },
    studentName: { type: String, trim: true, maxlength: 100 },
    facultyName: { type: String, trim: true, maxlength: 100 },
    alumniName: { type: String, trim: true, maxlength: 100 },
    note: { type: String, trim: true, maxlength: 600 },
    actionUrl: { type: String, trim: true, maxlength: 200 },
    actionLabel: { type: String, trim: true, maxlength: 60 },
  },
  editedAt: { type: Date, default: null },
  isDeleted: { type: Boolean, default: false },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now, index: -1 },
}, { timestamps: true });

MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ conversationId: 1, senderId: 1, readBy: 1 });

// ── Notification Schema ──
const NotificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  userEmail: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  url: { type: String, default: '/' },
  type: { type: String, enum: ['connection', 'post', 'message', 'birthday', 'system'], default: 'system' },
  connectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Connection' },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actionStatus: { type: String, enum: ['pending', 'accepted', 'rejected', 'none'], default: 'none' },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: -1 },
}, { timestamps: true });

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

// ── Birthday Schema ──
const BirthdaySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  userName: { type: String, required: true },
  userRole: { type: String, required: true },
  userPhoto: { type: String },
  dateOfBirth: { type: Date, required: true },
  wishesSent: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  wishCount: { type: Number, default: 0 },
  year: { type: Number, required: true }, // calendar year for tracking
  isWished: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

BirthdaySchema.index({ dateOfBirth: 1, year: 1 });
BirthdaySchema.index({ userId: 1, year: 1 }, { unique: true });

// ── Story Schema (24-hour Instagram-style campus stories) ──
const StorySchema = new mongoose.Schema({
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  authorName: { type: String, required: true },
  authorRole: { type: String, required: true },
  authorPhoto: { type: String },
  mediaUrl: { type: String, default: '' },
  mediaType: { type: String, enum: ['image', 'video', 'text'], default: 'text' },
  caption: { type: String, default: '', maxlength: 300 },
  bgGradient: { type: String, default: 'from-slate-900 via-violet-900 to-slate-800' },
  filter: { type: String, default: 'none' },
  textPosition: { type: String, enum: ['top', 'center', 'bottom'], default: 'bottom' },
  textX: { type: Number, default: 50 },
  textY: { type: Number, default: 82 },
  expiresAt: { type: Date, required: true, index: true },
  viewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

const AidRequestSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  department: { type: String, required: true, trim: true },
  batch: { type: String, trim: true },
  category: {
    type: String,
    enum: ['project-prototype', 'tuition-fees', 'exam-fees', 'competition', 'certification', 'hardware', 'cloud', 'other'],
    required: true,
  },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  purpose: { type: String, required: true, trim: true, maxlength: 240 },
  description: { type: String, required: true, trim: true, maxlength: 1500 },
  eligibilityCriteria: { type: String, trim: true, maxlength: 800, default: '' },
  timeline: { type: String, trim: true, maxlength: 120, default: '' },
  teamMembers: { type: String, trim: true, maxlength: 300, default: '' },
  attachments: [
    {
      url: { type: String, default: '' },
      fileName: { type: String, trim: true, maxlength: 160, default: '' },
      type: { type: String, trim: true, maxlength: 20, default: 'image' },
    },
  ],
  assignedFacultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  amountNeeded: { type: Number, required: true, min: 1, max: 1000000 },
  committedAmount: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['pending', 'verified', 'closed'], default: 'pending', index: true },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  verificationNote: { type: String, trim: true, maxlength: 500 },
  verifiedAt: { type: Date },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null },
  feedbackSignals: [{ type: String, trim: true, maxlength: 40 }],
  feedbackNote: { type: String, trim: true, maxlength: 400 },
  feedbackSubmittedAt: { type: Date },
}, { timestamps: true });

AidRequestSchema.index({ status: 1, department: 1, createdAt: -1 });

const AidPledgeSchema = new mongoose.Schema({
  aidRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'AidRequest', required: true },
  sponsorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['cash', 'direct-payment', 'voucher'], required: true },
  amount: { type: Number, min: 0, default: 0 },
  message: { type: String, trim: true, maxlength: 1000 },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
}, { timestamps: true });

AidPledgeSchema.index({ aidRequestId: 1, sponsorId: 1 }, { unique: true });

const FacultyOpeningSchema = new mongoose.Schema({
  facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  openingType: { type: String, enum: ['research-lab', 'capstone', 'project'], required: true },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  department: { type: String, required: true, trim: true },
  targetBatches: [{ type: String, trim: true }],
  requiredSkills: [{ type: String, trim: true, maxlength: 40 }],
  status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
}, { timestamps: true });

FacultyOpeningSchema.index({ status: 1, department: 1, createdAt: -1 });

const OpeningInterestSchema = new mongoose.Schema({
  openingId: { type: mongoose.Schema.Types.ObjectId, ref: 'FacultyOpening', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['interested', 'shortlisted', 'declined'], default: 'interested' },
}, { timestamps: true });

OpeningInterestSchema.index({ openingId: 1, studentId: 1 }, { unique: true });

const EventRSVPSchema = new mongoose.Schema({
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

EventRSVPSchema.index({ postId: 1, userId: 1 }, { unique: true });
EventRSVPSchema.index({ postId: 1, createdAt: 1 });

const SkillEndorsementSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  skill: { type: String, required: true, trim: true, maxlength: 40 },
  note: { type: String, trim: true, maxlength: 300 },
}, { timestamps: true });

SkillEndorsementSchema.index({ studentId: 1, facultyId: 1, skill: 1 }, { unique: true });
SkillEndorsementSchema.index({ studentId: 1, createdAt: -1 });

const AlumniAvailabilitySchema = new mongoose.Schema({
  alumniId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  mentorRole: { type: String, enum: ['faculty', 'alumni'], default: 'alumni' },
  isOpen: { type: Boolean, default: false },
  weeklyLimit: { type: Number, min: 1, max: 20, default: 3 },
  dailyLimit: { type: Number, min: 1, max: 10, default: 2 },
  topics: [{ type: String, trim: true, maxlength: 50 }],
}, { timestamps: true });

const MentorshipRequestSchema = new mongoose.Schema({
  alumniId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  topic: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, trim: true, maxlength: 500 },
  projectDetails: { type: String, trim: true, maxlength: 400, default: '' },
  weekStart: { type: Date, required: true },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  status: { type: String, enum: ['requested', 'completed', 'declined'], default: 'requested' },
  feedbackSignals: [{ type: String, trim: true, maxlength: 40 }],
  feedbackNote: { type: String, trim: true, maxlength: 400 },
  feedbackSubmittedAt: { type: Date },
}, { timestamps: true });

MentorshipRequestSchema.index({ alumniId: 1, studentId: 1, weekStart: 1 }, { unique: true });
MentorshipRequestSchema.index({ alumniId: 1, weekStart: 1, status: 1 });

const OpportunityApplicationSchema = new mongoose.Schema({
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  alumniId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  status: { type: String, enum: ['sent', 'referred'], default: 'sent' },
}, { timestamps: true });

OpportunityApplicationSchema.index({ postId: 1, studentId: 1 }, { unique: true });
OpportunityApplicationSchema.index({ alumniId: 1, status: 1, createdAt: -1 });

const EndorsementRequestSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mentorRole: { type: String, enum: ['faculty', 'alumni'], required: true },
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
  category: {
    type: String,
    enum: ['project', 'event', 'competition', 'research', 'certification', 'other'],
    default: 'event',
  },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, required: true, trim: true, maxlength: 1500 },
  status: {
    type: String,
    enum: ['pending', 'in_review', 'endorsed', 'declined'],
    default: 'pending',
    index: true,
  },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null },
  guidanceNote: { type: String, trim: true, maxlength: 1000 },
  endorsedAt: { type: Date },
  feedbackSignals: [{ type: String, trim: true, maxlength: 40 }],
  feedbackNote: { type: String, trim: true, maxlength: 400 },
  feedbackSubmittedAt: { type: Date },
}, { timestamps: true });

EndorsementRequestSchema.index({ mentorId: 1, status: 1, createdAt: -1 });
EndorsementRequestSchema.index({ studentId: 1, createdAt: -1 });

const DemoDataBatchSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  documentIds: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });
DemoDataBatchSchema.index({ expiresAt: 1 });

const UserMediaSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  field: { type: String, enum: ['profilePhoto', 'coverPhoto'], required: true },
  dataUrl: { type: String, required: true },
}, { timestamps: true });
UserMediaSchema.index({ userId: 1, field: 1 }, { unique: true });

const MediaAssetSchema = new mongoose.Schema({
  kind: { type: String, enum: ['post', 'story'], required: true },
  recordId: { type: mongoose.Schema.Types.ObjectId, required: true },
  mediaIndex: { type: Number, default: 0 },
  dataUrl: { type: String, required: true },
}, { timestamps: true });
MediaAssetSchema.index({ kind: 1, recordId: 1, mediaIndex: 1 }, { unique: true });

for (const schema of [
  UserSchema,
  PostSchema,
  ConnectionSchema,
  ConversationSchema,
  MessageSchema,
  NotificationSchema,
  BirthdaySchema,
  StorySchema,
  AidRequestSchema,
  AidPledgeSchema,
  FacultyOpeningSchema,
  OpeningInterestSchema,
  EventRSVPSchema,
  SkillEndorsementSchema,
  AlumniAvailabilitySchema,
  MentorshipRequestSchema,
  OpportunityApplicationSchema,
  EndorsementRequestSchema,
]) {
  schema.add({ demoExpiresAt: { type: Date } });
  schema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
}

// Force clean models to prevent conflicts
if (mongoose.models.User) delete mongoose.models.User;
if (mongoose.models.Post) delete mongoose.models.Post;
if (mongoose.models.Connection) delete mongoose.models.Connection;
if (mongoose.models.Conversation) delete mongoose.models.Conversation;
if (mongoose.models.Message) delete mongoose.models.Message;
if (mongoose.models.Notification) delete mongoose.models.Notification;
if (mongoose.models.Birthday) delete mongoose.models.Birthday;
if (mongoose.models.Story) delete mongoose.models.Story;
if (mongoose.models.AidRequest) delete mongoose.models.AidRequest;
if (mongoose.models.AidPledge) delete mongoose.models.AidPledge;
if (mongoose.models.FacultyOpening) delete mongoose.models.FacultyOpening;
if (mongoose.models.OpeningInterest) delete mongoose.models.OpeningInterest;
if (mongoose.models.EventRSVP) delete mongoose.models.EventRSVP;
if (mongoose.models.SkillEndorsement) delete mongoose.models.SkillEndorsement;
if (mongoose.models.AlumniAvailability) delete mongoose.models.AlumniAvailability;
if (mongoose.models.MentorshipRequest) delete mongoose.models.MentorshipRequest;
if (mongoose.models.OpportunityApplication) delete mongoose.models.OpportunityApplication;
if (mongoose.models.EndorsementRequest) delete mongoose.models.EndorsementRequest;
if (mongoose.models.DemoDataBatch) delete mongoose.models.DemoDataBatch;
if (mongoose.models.UserMedia) delete mongoose.models.UserMedia;
if (mongoose.models.MediaAsset) delete mongoose.models.MediaAsset;

export const UserMedia = mongoose.model('UserMedia', UserMediaSchema);
export const MediaAsset = mongoose.model('MediaAsset', MediaAssetSchema);

export const User = mongoose.model('User', UserSchema);
export const Post = mongoose.model('Post', PostSchema);
export const Connection = mongoose.model('Connection', ConnectionSchema);
export const Conversation = mongoose.model('Conversation', ConversationSchema);
export const Message = mongoose.model('Message', MessageSchema);
export const Notification = mongoose.model('Notification', NotificationSchema);
export const Birthday = mongoose.model('Birthday', BirthdaySchema);
export const Story = mongoose.model('Story', StorySchema);
export const AidRequest = mongoose.model('AidRequest', AidRequestSchema);
export const AidPledge = mongoose.model('AidPledge', AidPledgeSchema);
export const FacultyOpening = mongoose.model('FacultyOpening', FacultyOpeningSchema);
export const OpeningInterest = mongoose.model('OpeningInterest', OpeningInterestSchema);
export const EventRSVP = mongoose.model('EventRSVP', EventRSVPSchema);
export const SkillEndorsement = mongoose.model('SkillEndorsement', SkillEndorsementSchema);
export const AlumniAvailability = mongoose.model('AlumniAvailability', AlumniAvailabilitySchema);
export const MentorshipRequest = mongoose.model('MentorshipRequest', MentorshipRequestSchema);
export const OpportunityApplication = mongoose.model('OpportunityApplication', OpportunityApplicationSchema);
export const EndorsementRequest = mongoose.model('EndorsementRequest', EndorsementRequestSchema);
export const DemoDataBatch = mongoose.model('DemoDataBatch', DemoDataBatchSchema);
