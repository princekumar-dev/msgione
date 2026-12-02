import mongoose from 'mongoose';

// ── User Schema (student / faculty / alumni / admin) ──
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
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
PostSchema.index({ visibility: 1, createdAt: -1 });
PostSchema.index({ createdAt: -1 });

// ── Connection Schema (like LinkedIn connections) ──
const ConnectionSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'blocked'],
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
  lastMessage: { type: String },
  lastMessageAt: { type: Date, default: Date.now },
  unreadCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

ConversationSchema.index({ participants: 1, updatedAt: -1 });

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

// Force clean models to prevent conflicts
if (mongoose.models.User) delete mongoose.models.User;
if (mongoose.models.Post) delete mongoose.models.Post;
if (mongoose.models.Connection) delete mongoose.models.Connection;
if (mongoose.models.Conversation) delete mongoose.models.Conversation;
if (mongoose.models.Message) delete mongoose.models.Message;
if (mongoose.models.Notification) delete mongoose.models.Notification;
if (mongoose.models.Birthday) delete mongoose.models.Birthday;
if (mongoose.models.Story) delete mongoose.models.Story;

export const User = mongoose.model('User', UserSchema);
export const Post = mongoose.model('Post', PostSchema);
export const Connection = mongoose.model('Connection', ConnectionSchema);
export const Conversation = mongoose.model('Conversation', ConversationSchema);
export const Message = mongoose.model('Message', MessageSchema);
export const Notification = mongoose.model('Notification', NotificationSchema);
export const Birthday = mongoose.model('Birthday', BirthdaySchema);
export const Story = mongoose.model('Story', StorySchema);
