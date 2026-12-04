import mongoose from 'mongoose';
import { LRUCache } from 'lru-cache';
import {
  AidPledge,
  AidRequest,
  AlumniAvailability,
  Conversation,
  EndorsementRequest,
  EventRSVP,
  FacultyOpening,
  MentorshipRequest,
  Message,
  Notification,
  OpeningInterest,
  OpportunityApplication,
  Post,
  SkillEndorsement,
  User,
} from '../models.js';
import { canViewPost } from './posts.js';
import { clearUserSearchCache } from './users.js';

const aidCache = new LRUCache({ max: 200, ttl: 1000 * 20 });
const campusCache = new LRUCache({ max: 400, ttl: 1000 * 25 });

const AID_CATEGORIES = ['project-prototype', 'tuition-fees', 'exam-fees', 'competition', 'certification', 'hardware', 'cloud', 'other'];
const OPENING_TYPES = ['research-lab', 'capstone', 'project'];
const PLEDGE_KINDS = ['cash', 'direct-payment', 'voucher'];
const MAX_AID_AMOUNT = 1000000;

export default async function campusHandler(req, res) {
  const path = req.path.replace(/\/+$/, '') || '/';
  if (req.method !== 'GET') {
    campusCache.clear();
  }

  if (req.method === 'GET' && path === '/aid/faculty') return getAidFacultyList(req, res);
  if (req.method === 'GET' && path === '/aid') return getAidRequests(req, res);
  if (req.method === 'POST' && path === '/aid') return createAidRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/aid\/[^/]+\/verify$/)) return verifyAidRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/aid\/[^/]+\/pledge$/)) return createAidPledge(req, res);
  if (req.method === 'POST' && path.match(/^\/aid\/[^/]+\/close$/)) return closeAidRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/aid\/[^/]+\/chat$/)) return startAidChat(req, res);
  if (req.method === 'POST' && path.match(/^\/aid\/[^/]+\/feedback$/)) return submitAidFeedback(req, res);

  if (req.method === 'GET' && path === '/openings') return getOpenings(req, res);
  if (req.method === 'POST' && path === '/openings') return createOpening(req, res);
  if (req.method === 'POST' && path.match(/^\/openings\/[^/]+\/interest$/)) return createOpeningInterest(req, res);
  if (req.method === 'GET' && path.match(/^\/openings\/[^/]+\/interests$/)) return getOpeningInterests(req, res);
  if (req.method === 'PATCH' && path.match(/^\/openings\/[^/]+\/interests\/[^/]+$/)) return updateOpeningInterest(req, res);

  if (req.method === 'GET' && path.match(/^\/events\/[^/]+\/rsvp$/)) return getEventRSVPs(req, res);
  if (req.method === 'POST' && path.match(/^\/events\/[^/]+\/rsvp$/)) return updateEventRSVP(req, res);

  if (req.method === 'GET' && path === '/mentorship/availability') return getMentorAvailability(req, res);
  if (req.method === 'POST' && path === '/mentorship/availability') return updateMentorAvailability(req, res);
  if (req.method === 'POST' && path.match(/^\/mentorship\/request\/[^/]+$/)) return createMentorshipRequest(req, res);
  if (req.method === 'GET' && path === '/mentorship/requests') return getMentorshipRequests(req, res);
  if (req.method === 'PATCH' && path.match(/^\/mentorship\/requests\/[^/]+$/)) return updateMentorshipRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/mentorship\/requests\/[^/]+\/feedback$/)) return submitMentorshipFeedback(req, res);

  if (req.method === 'POST' && path.match(/^\/skills\/[^/]+\/endorse$/)) return endorseStudentSkill(req, res);
  if (req.method === 'GET' && path.match(/^\/impact\/[^/]+$/)) return getImpact(req, res);

  if (req.method === 'POST' && path.match(/^\/applications\/[^/]+$/)) return recordOpportunityApplication(req, res);
  if (req.method === 'GET' && path.match(/^\/applications\/[^/]+\/status$/)) return getOpportunityApplicationStatus(req, res);
  if (req.method === 'GET' && path === '/applications') return getOpportunityApplications(req, res);
  if (req.method === 'PATCH' && path.match(/^\/applications\/[^/]+\/refer$/)) return referOpportunityApplicant(req, res);

  if (req.method === 'GET' && path === '/endorsements/mentors') return getRankedMentors(req, res);
  if (req.method === 'GET' && path === '/endorsements') return getEndorsementRequests(req, res);
  if (req.method === 'POST' && path === '/endorsements') return createEndorsementRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/endorsements\/[^/]+\/chat$/)) return initiateEndorsementChat(req, res);
  if (req.method === 'PATCH' && path.match(/^\/endorsements\/[^/]+\/review$/)) return reviewEndorsementRequest(req, res);
  if (req.method === 'POST' && path.match(/^\/endorsements\/[^/]+\/feedback$/)) return submitEndorsementFeedback(req, res);

  return res.status(404).json({ success: false, error: 'Campus feature endpoint not found' });
}

function isValidId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function getWeekStart() {
  const date = new Date();
  const weekday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - weekday);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

async function sendNotifications(userIds, title, message, url) {
  const ids = [...new Set(userIds.map(String))];
  try {
    const users = await User.find({ _id: { $in: ids } }).select('_id email').lean();
    const outcomes = await Promise.allSettled(users.map((recipient) =>
      Notification.create({
        userId: recipient._id,
        userEmail: recipient.email || '',
        title,
        message,
        url,
        type: 'system',
      })
    ));
    outcomes.filter((outcome) => outcome.status === 'rejected').forEach((outcome) => {
      console.error('Campus notification error:', outcome.reason);
    });
  } catch (error) {
    console.error('Campus notification lookup error:', error);
  }
}

async function getAidFacultyList(req, res) {
  try {
    const cached = campusCache.get('aid:faculty');
    if (cached) return res.json(cached);
    const faculty = await User.find({ role: 'faculty' })
      .select('name department designation profilePhoto')
      .sort({ name: 1 })
      .limit(100)
      .lean();
    const payload = { success: true, faculty };
    campusCache.set('aid:faculty', payload);
    return res.json(payload);
  } catch (error) {
    console.error('Faculty list load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load faculty verifiers' });
  }
}

async function getAidRequests(req, res) {
  try {
    const cacheKey = `${req.user.role}:${req.user.id}`;
    const cachedAid = aidCache.get(cacheKey);
    if (cachedAid) {
      return res.json({ success: true, requests: cachedAid });
    }

    let filter = {};
    if (req.user.role === 'student') {
      filter = { studentId: req.user.id };
    } else if (req.user.role === 'faculty') {
      const faculty = await User.findById(req.user.id).select('department').lean();
      const orClauses = [{ assignedFacultyId: req.user.id }];
      if (faculty?.department) orClauses.push({ department: faculty.department });
      filter = { $or: orClauses, status: { $ne: 'closed' } };
    } else if (req.user.role === 'alumni') {
      filter = { status: 'verified' };
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'You cannot view student aid requests' });
    }

    const requests = await AidRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('studentId', 'name role department batch profilePhoto')
      .populate('assignedFacultyId', 'name role department designation profilePhoto')
      .populate('verifiedBy', 'name role department designation')
      .lean();
    const requestIds = requests.map((request) => request._id);
    const [pledgeCounts, myPledges] = await Promise.all([
      AidPledge.aggregate([
        { $match: { aidRequestId: { $in: requestIds } } },
        { $group: { _id: '$aidRequestId', count: { $sum: 1 } } },
      ]),
      req.user.role === 'alumni'
        ? AidPledge.find({ aidRequestId: { $in: requestIds }, sponsorId: req.user.id }).select('aidRequestId').lean()
        : [],
    ]);
    const pledgeCountMap = new Map(pledgeCounts.map((row) => [String(row._id), row.count]));
    const myPledgeIds = new Set(myPledges.map((pledge) => String(pledge.aidRequestId)));

    const enrichedRequests = requests.map((request) => ({
      ...request,
      pledgeCount: pledgeCountMap.get(String(request._id)) || 0,
      myPledge: myPledgeIds.has(String(request._id)),
      remainingAmount: Math.max(0, request.amountNeeded - request.committedAmount),
      isFullyPledged: request.committedAmount >= request.amountNeeded,
    }));
    aidCache.set(cacheKey, enrichedRequests);

    return res.json({
      success: true,
      requests: enrichedRequests,
    });
  } catch (error) {
    console.error('Aid request load error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load student aid requests' });
  }
}

async function createAidRequest(req, res) {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ success: false, error: 'Only students can submit an aid request' });
    }
    const title = cleanText(req.body?.title, 120);
    const purpose = cleanText(req.body?.purpose, 240);
    const description = cleanText(req.body?.description, 1500);
    const eligibilityCriteria = cleanText(req.body?.eligibilityCriteria, 800);
    const timeline = cleanText(req.body?.timeline, 120);
    const teamMembers = cleanText(req.body?.teamMembers, 300);
    const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 3) : [];
    const attachments = rawAttachments
      .filter((item) => item && typeof item.url === 'string' && /^(data:(image|application\/pdf)|https?:\/\/)/i.test(item.url) && item.url.length <= 2_500_000)
      .map((item) => ({
        url: item.url,
        fileName: cleanText(item.fileName, 160) || 'Supporting document',
        type: item.type === 'file' ? 'file' : 'image',
      }));
    const assignedFacultyId = isValidId(req.body?.assignedFacultyId) ? req.body.assignedFacultyId : null;
    const category = req.body?.category;
    const amountNeeded = Number(req.body?.amountNeeded);
    if (!title || !purpose || !description || !AID_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, error: 'Complete the request title, category, purpose, and details' });
    }
    if (!Number.isFinite(amountNeeded) || amountNeeded < 1 || amountNeeded > MAX_AID_AMOUNT) {
      return res.status(400).json({ success: false, error: `Amount must be between ₹1 and ₹${MAX_AID_AMOUNT.toLocaleString('en-IN')}` });
    }

    const student = await User.findById(req.user.id).select('department batch').lean();
    if (!student?.department) {
      return res.status(400).json({ success: false, error: 'Add your department to your profile before requesting aid' });
    }
    const request = await AidRequest.create({
      studentId: req.user.id,
      department: student.department,
      batch: student.batch || '',
      category,
      title,
      purpose,
      description,
      eligibilityCriteria,
      timeline,
      teamMembers,
      attachments,
      assignedFacultyId,
      amountNeeded,
    });
    if (assignedFacultyId) {
      await sendNotifications(
        [assignedFacultyId],
        'New funding verification request',
        `${req.user.name} chose you to verify "${title}" (₹${amountNeeded.toLocaleString('en-IN')}).`,
        '/launchpad?tab=funding'
      );
    }
    aidCache.clear();
    return res.status(201).json({ success: true, request });
  } catch (error) {
    console.error('Aid request creation error:', error);
    return res.status(500).json({ success: false, error: 'Could not submit the aid request' });
  }
}

async function verifyAidRequest(req, res) {
  try {
    if (req.user.role !== 'faculty') {
      return res.status(403).json({ success: false, error: 'Only faculty can verify student aid requests' });
    }
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid aid request' });
    const [faculty, request] = await Promise.all([
      User.findById(req.user.id).select('department').lean(),
      AidRequest.findById(requestId).lean(),
    ]);
    if (!request) return res.status(404).json({ success: false, error: 'Aid request not found' });
    const isAssignedFaculty = request.assignedFacultyId && String(request.assignedFacultyId) === String(req.user.id);
    const isSameDept = faculty?.department && faculty.department.toLowerCase() === request.department.toLowerCase();
    if (!isAssignedFaculty && !isSameDept) {
      return res.status(403).json({ success: false, error: 'Only assigned faculty or department faculty can verify this request' });
    }
    if (request.status !== 'pending') {
      return res.status(409).json({ success: false, error: 'This request is no longer awaiting verification' });
    }
    const action = req.body?.action === 'decline' ? 'decline' : 'verify';
    const verificationNote = cleanText(req.body?.note, 500);
    const nextStatus = action === 'decline' ? 'closed' : 'verified';
    const verified = await AidRequest.findOneAndUpdate(
      { _id: requestId, status: 'pending' },
      { $set: { status: nextStatus, verifiedBy: req.user.id, verificationNote, verifiedAt: new Date() } },
      { new: true }
    ).lean();
    if (!verified) return res.status(409).json({ success: false, error: 'This request was already reviewed' });

    await sendNotifications(
      [request.studentId],
      action === 'decline' ? 'Funding request closed by faculty' : 'Funding request verified for alumni',
      action === 'decline'
        ? `Faculty closed your request${verificationNote ? `: ${verificationNote}` : '.'}`
        : 'A faculty member verified your request. It is now visible to alumni sponsors.',
      '/launchpad?tab=funding'
    );
    aidCache.clear();
    return res.json({ success: true, request: verified });
  } catch (error) {
    console.error('Aid verification error:', error);
    return res.status(500).json({ success: false, error: 'Could not verify this aid request' });
  }
}

async function createAidPledge(req, res) {
  let reservation = null;
  let conversation = null;
  let committedAmount = 0;
  try {
    if (req.user.role !== 'alumni') {
      return res.status(403).json({ success: false, error: 'Only alumni can pledge support to student aid requests' });
    }
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid aid request' });
    const kind = req.body?.kind;
    const amount = Number(req.body?.amount || 0);
    const message = cleanText(req.body?.message, 1000);
    if (!PLEDGE_KINDS.includes(kind) || !Number.isFinite(amount) || amount < 0 || amount > MAX_AID_AMOUNT) {
      return res.status(400).json({ success: false, error: 'Choose a valid support type and amount' });
    }
    if (kind === 'cash' && amount < 1) {
      return res.status(400).json({ success: false, error: 'A cash pledge must include an amount' });
    }
    if (kind !== 'cash' && !message) {
      return res.status(400).json({ success: false, error: 'Describe the direct-payment or voucher offer' });
    }
    if (await AidPledge.exists({ aidRequestId: requestId, sponsorId: req.user.id })) {
      return res.status(409).json({ success: false, error: 'You have already made a pledge for this request' });
    }

    const request = await AidRequest.findById(requestId).lean();
    if (!request) return res.status(404).json({ success: false, error: 'Aid request not found' });
    if (request.status !== 'verified') {
      return res.status(409).json({ success: false, error: 'Only faculty-verified requests can receive sponsorship offers' });
    }
    if (amount > request.amountNeeded - request.committedAmount) {
      return res.status(400).json({ success: false, error: 'The pledge exceeds the remaining amount' });
    }

    reservation = await AidRequest.findOneAndUpdate(
      {
        _id: requestId,
        status: 'verified',
        $expr: {
          $and: [
            { $lt: ['$committedAmount', '$amountNeeded'] },
            { $lte: [{ $add: ['$committedAmount', amount] }, '$amountNeeded'] },
          ],
        },
      },
      { $inc: { committedAmount: amount } },
      { new: true }
    ).lean();
    if (!reservation) return res.status(409).json({ success: false, error: 'This request is now fully pledged or closed' });
    committedAmount = amount;

    const participantIds = [String(req.user.id), String(request.studentId), String(request.verifiedBy)];
    const participants = await User.find({ _id: { $in: participantIds } }).select('_id name').lean();
    if (participants.length !== 3) throw new Error('A participant account could not be found');
    const participantNameMap = new Map(participants.map((participant) => [String(participant._id), participant.name]));
    conversation = await Conversation.create({
      participants: participantIds,
      participantNames: participantIds.map((id) => participantNameMap.get(id)),
      isGroup: true,
      groupName: `Aid · ${request.title}`.slice(0, 80),
      aidRequestId: request._id,
    });
    const pledge = await AidPledge.create({
      aidRequestId: request._id,
      sponsorId: req.user.id,
      kind,
      amount,
      message,
      conversationId: conversation._id,
    });
    const sponsorName = participantNameMap.get(String(req.user.id)) || req.user.name || 'Alumni Sponsor';
    const studentName = participantNameMap.get(String(request.studentId)) || 'Student';
    const facultyName = participantNameMap.get(String(request.verifiedBy)) || 'Faculty Verifier';
    const pledgeBadge = kind === 'cash' ? 'Funding Pledge' : kind === 'voucher' ? 'Grant / Voucher' : 'Direct Fee Support';
    const initialOfferText = kind === 'cash'
      ? `Offered a funding pledge of ₹${amount.toLocaleString('en-IN')} for "${request.title}".${message ? `\n\n${message}` : ''}`
      : `Offered ${kind === 'voucher' ? 'a voucher' : 'direct payment'} support for "${request.title}": ${message}`;
    const initialMsg = await Message.create({
      conversationId: conversation._id,
      senderId: req.user.id,
      senderName: sponsorName,
      text: initialOfferText,
      card: {
        kind: 'aid_pledge',
        badge: pledgeBadge,
        title: request.title,
        subtitle: `${request.category.replace('-', ' ')} · ${request.department || 'MSEC'}`,
        amount: kind === 'cash' ? amount : 0,
        targetAmount: request.amountNeeded,
        studentName,
        facultyName,
        alumniName: sponsorName,
        note: message || '',
        actionUrl: '/launchpad?tab=funding',
        actionLabel: 'View Funding Request',
      },
      readBy: [req.user.id],
    });
    await Conversation.updateOne(
      { _id: conversation._id },
      { $set: { lastMessage: initialMsg._id, updatedAt: new Date() } }
    );

    await sendNotifications(
      [request.studentId, request.verifiedBy],
      'Alumni support offered',
      `An alumnus offered ${kind === 'cash' ? 'a pledge' : kind === 'voucher' ? 'a voucher' : 'direct payment'} for your verified aid request.`,
      `/messages/${conversation._id}`
    );
    aidCache.clear();
    return res.status(201).json({ success: true, pledge, conversationId: conversation._id });
  } catch (error) {
    if (conversation?._id) await Conversation.findByIdAndDelete(conversation._id).catch((cleanupError) => {
      console.error('Aid conversation rollback error:', cleanupError);
    });
    if (reservation && committedAmount > 0) {
      await AidRequest.findByIdAndUpdate(reservation._id, { $inc: { committedAmount: -committedAmount } }).catch((cleanupError) => {
        console.error('Aid commitment rollback error:', cleanupError);
      });
    }
    if (error?.code === 11000) return res.status(409).json({ success: false, error: 'You have already made a pledge for this request' });
    console.error('Aid pledge creation error:', error);
    return res.status(500).json({ success: false, error: 'Could not create the sponsorship conversation' });
  }
}

async function closeAidRequest(req, res) {
  try {
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid aid request' });
    const request = await AidRequest.findOneAndUpdate(
      { _id: requestId, studentId: req.user.id, status: { $ne: 'closed' } },
      { $set: { status: 'closed' } },
      { new: true }
    ).lean();
    if (!request) return res.status(404).json({ success: false, error: 'Open request not found for this student' });
    aidCache.clear();
    return res.json({ success: true, request });
  } catch (error) {
    console.error('Aid request close error:', error);
    return res.status(500).json({ success: false, error: 'Could not close the aid request' });
  }
}

async function startAidChat(req, res) {
  try {
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid aid request' });
    const request = await AidRequest.findById(requestId).lean();
    if (!request) return res.status(404).json({ success: false, error: 'Funding request not found' });
    if (req.user.role === 'student' && String(request.studentId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'You can only chat about your own funding request' });
    }

    let targetUserId = req.body?.targetUserId;
    if (!isValidId(targetUserId)) {
      if (req.user.role === 'faculty' || req.user.role === 'alumni') {
        targetUserId = String(request.studentId);
      } else {
        targetUserId = String(request.verifiedBy || request.assignedFacultyId || '');
      }
    }
    if (!isValidId(targetUserId) || String(targetUserId) === String(req.user.id)) {
      return res.status(400).json({ success: false, error: 'Select a valid person to chat with' });
    }
    const conversation = await getOrCreateDirectConversation(req.user.id, targetUserId);
    if (!request.conversationId && (req.user.role === 'faculty' || String(targetUserId) === String(request.assignedFacultyId))) {
      await AidRequest.findByIdAndUpdate(requestId, { $set: { conversationId: conversation._id } });
    }
    return res.json({ success: true, conversationId: conversation._id });
  } catch (error) {
    console.error('Aid chat error:', error);
    return res.status(500).json({ success: false, error: 'Could not start funding chat' });
  }
}

async function submitAidFeedback(req, res) {
  try {
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid funding request' });
    if (req.user.role !== 'student') {
      return res.status(403).json({ success: false, error: 'Only the requesting student can submit funding feedback' });
    }
    const signals = Array.isArray(req.body?.signals)
      ? [...new Set(req.body.signals.map((s) => cleanText(s, 40)).filter(Boolean))].slice(0, 6)
      : [];
    const note = cleanText(req.body?.note, 400);
    if (signals.length === 0 && !note) {
      return res.status(400).json({ success: false, error: 'Select at least one feedback tag or add a note' });
    }
    const request = await AidRequest.findOneAndUpdate(
      { _id: requestId, studentId: req.user.id },
      { $set: { feedbackSignals: signals, feedbackNote: note, feedbackSubmittedAt: new Date() } },
      { new: true }
    ).lean();
    if (!request) {
      const exists = await AidRequest.exists({ _id: requestId });
      return res.status(exists ? 403 : 404).json({
        success: false,
        error: exists ? 'Only the requesting student can submit funding feedback' : 'Funding request not found',
      });
    }
    aidCache.clear();
    return res.json({ success: true, request });
  } catch (error) {
    console.error('Aid feedback error:', error);
    return res.status(500).json({ success: false, error: 'Could not save feedback' });
  }
}

async function getOpenings(req, res) {
  try {
    const filter = { status: 'open' };
    const department = cleanText(req.query?.department, 80);
    const batch = cleanText(req.query?.batch, 20);
    const skill = cleanText(req.query?.skill, 40);
    const cacheKey = `openings:${req.user.role}:${req.user.id}:${department}:${batch}:${skill}`;
    const cached = campusCache.get(cacheKey);
    if (cached) return res.json(cached);
    if (department) filter.department = department;
    if (batch) filter.targetBatches = batch;
    if (skill) filter.requiredSkills = { $regex: skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

    const openings = await FacultyOpening.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('facultyId', 'name department profilePhoto')
      .lean();
    const openingIds = openings.map((opening) => opening._id);
    const [interestCounts, myInterests] = await Promise.all([
      OpeningInterest.aggregate([
        { $match: { openingId: { $in: openingIds }, status: { $ne: 'declined' } } },
        { $group: { _id: '$openingId', count: { $sum: 1 } } },
      ]),
      req.user.role === 'student'
        ? OpeningInterest.find({ openingId: { $in: openingIds }, studentId: req.user.id }).select('openingId status').lean()
        : [],
    ]);
    const counts = new Map(interestCounts.map((row) => [String(row._id), row.count]));
    const interestMap = new Map(myInterests.map((interest) => [String(interest.openingId), interest.status]));
    const payload = {
      success: true,
      openings: openings.map((opening) => ({
        ...opening,
        interestCount: counts.get(String(opening._id)) || 0,
        myInterest: interestMap.get(String(opening._id)) || null,
      })),
    };
    campusCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (error) {
    console.error('Faculty opening load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load faculty project openings' });
  }
}

async function createOpening(req, res) {
  try {
    if (req.user.role !== 'faculty') return res.status(403).json({ success: false, error: 'Only faculty can post research or capstone openings' });
    const title = cleanText(req.body?.title, 120);
    const description = cleanText(req.body?.description, 2000);
    const openingType = req.body?.openingType;
    if (!title || !description || !OPENING_TYPES.includes(openingType)) {
      return res.status(400).json({ success: false, error: 'Complete the opening title, type, and description' });
    }
    const faculty = await User.findById(req.user.id).select('department').lean();
    if (!faculty?.department) return res.status(400).json({ success: false, error: 'Add your department to your profile before posting an opening' });
    const targetBatches = Array.isArray(req.body?.targetBatches)
      ? [...new Set(req.body.targetBatches.map((batch) => cleanText(batch, 20)).filter(Boolean))].slice(0, 8)
      : [];
    const requiredSkills = Array.isArray(req.body?.requiredSkills)
      ? [...new Set(req.body.requiredSkills.map((skill) => cleanText(skill, 40)).filter(Boolean))].slice(0, 12)
      : [];
    const opening = await FacultyOpening.create({
      facultyId: req.user.id,
      title,
      openingType,
      description,
      department: faculty.department,
      targetBatches,
      requiredSkills,
    });
    return res.status(201).json({ success: true, opening });
  } catch (error) {
    console.error('Faculty opening creation error:', error);
    return res.status(500).json({ success: false, error: 'Could not publish the project opening' });
  }
}

async function createOpeningInterest(req, res) {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ success: false, error: 'Only students can express interest in a project opening' });
    const openingId = req.path.split('/')[2];
    if (!isValidId(openingId)) return res.status(400).json({ success: false, error: 'Invalid opening' });
    const opening = await FacultyOpening.findOne({ _id: openingId, status: 'open' }).lean();
    if (!opening) return res.status(404).json({ success: false, error: 'Open project not found' });
    const interest = await OpeningInterest.create({ openingId, studentId: req.user.id });
    await sendNotifications(
      [opening.facultyId],
      'Student interested in your project',
      `${req.user.name} expressed interest in “${opening.title}”.`,
      '/launchpad'
    );
    return res.status(201).json({ success: true, interest });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, error: 'You have already expressed interest in this opening' });
    console.error('Project interest error:', error);
    return res.status(500).json({ success: false, error: 'Could not record your interest' });
  }
}

async function getOpeningInterests(req, res) {
  try {
    const openingId = req.path.split('/')[2];
    if (!isValidId(openingId)) return res.status(400).json({ success: false, error: 'Invalid opening' });
    const opening = await FacultyOpening.findById(openingId).lean();
    if (!opening) return res.status(404).json({ success: false, error: 'Opening not found' });
    if (req.user.role !== 'faculty' || String(opening.facultyId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the faculty member who posted this opening can view its applicants' });
    }
    const [interests, department, batch, skill] = await Promise.all([
      OpeningInterest.find({ openingId, status: { $ne: 'declined' } })
        .sort({ createdAt: -1 })
        .populate('studentId', 'name department batch skills bio profilePhoto')
        .lean(),
      cleanText(req.query?.department, 80),
      cleanText(req.query?.batch, 20),
      cleanText(req.query?.skill, 40).toLowerCase(),
    ]);
    const filtered = interests.filter((interest) => {
      const student = interest.studentId;
      if (!student) return false;
      if (department && student.department !== department) return false;
      if (batch && student.batch !== batch) return false;
      if (skill && !(student.skills || []).some((value) => value.toLowerCase().includes(skill))) return false;
      return true;
    });
    return res.json({ success: true, interests: filtered });
  } catch (error) {
    console.error('Opening applicant load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load interested students' });
  }
}

async function updateOpeningInterest(req, res) {
  try {
    const [, , openingId, , studentId] = req.path.split('/');
    const status = req.body?.status;
    if (![openingId, studentId].every(isValidId) || !['shortlisted', 'declined'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid applicant action' });
    }
    const opening = await FacultyOpening.findById(openingId).select('facultyId title').lean();
    if (!opening) return res.status(404).json({ success: false, error: 'Opening not found' });
    if (req.user.role !== 'faculty' || String(opening.facultyId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the opening owner can update applicants' });
    }
    const interest = await OpeningInterest.findOneAndUpdate(
      { openingId, studentId, status: { $ne: 'declined' } },
      { $set: { status } },
      { new: true }
    ).lean();
    if (!interest) return res.status(404).json({ success: false, error: 'Student interest not found' });
    if (status === 'shortlisted') {
      await sendNotifications([studentId], 'You were shortlisted', `You were shortlisted for “${opening.title}”.`, '/messages');
    }
    return res.json({ success: true, interest });
  } catch (error) {
    console.error('Applicant update error:', error);
    return res.status(500).json({ success: false, error: 'Could not update this applicant' });
  }
}

async function getEventRSVPs(req, res) {
  try {
    const postId = req.path.split('/')[2];
    if (!isValidId(postId)) return res.status(400).json({ success: false, error: 'Invalid event' });
    const post = await Post.findById(postId).select('authorId authorRole category visibility').lean();
    if (!post || post.category !== 'event') return res.status(404).json({ success: false, error: 'Event not found' });
    if (!(await canViewPost(post, req.user))) return res.status(404).json({ success: false, error: 'Event not found' });
    const [count, rsvp] = await Promise.all([
      EventRSVP.countDocuments({ postId }),
      EventRSVP.exists({ postId, userId: req.user.id }),
    ]);
    let attendees = [];
    if (String(post.authorId) === String(req.user.id) || req.user.role === 'admin') {
      attendees = await EventRSVP.find({ postId })
        .sort({ createdAt: 1 })
        .populate('userId', 'name department batch')
        .lean();
    }
    return res.json({ success: true, count, attending: Boolean(rsvp), attendees });
  } catch (error) {
    console.error('Event RSVP load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load event attendance' });
  }
}

async function updateEventRSVP(req, res) {
  try {
    const postId = req.path.split('/')[2];
    if (!isValidId(postId) || typeof req.body?.attending !== 'boolean') {
      return res.status(400).json({ success: false, error: 'Choose whether you are attending this event' });
    }
    const post = await Post.findById(postId).select('authorId category visibility').lean();
    if (!post || post.category !== 'event') return res.status(404).json({ success: false, error: 'Event not found' });
    if (!(await canViewPost(post, req.user))) return res.status(404).json({ success: false, error: 'Event not found' });
    if (req.body.attending) {
      await EventRSVP.updateOne(
        { postId, userId: req.user.id },
        { $setOnInsert: { postId, userId: req.user.id } },
        { upsert: true }
      );
    } else {
      await EventRSVP.deleteOne({ postId, userId: req.user.id });
    }
    const count = await EventRSVP.countDocuments({ postId });
    return res.json({ success: true, attending: req.body.attending, count });
  } catch (error) {
    console.error('Event RSVP update error:', error);
    return res.status(500).json({ success: false, error: 'Could not update your RSVP' });
  }
}

function getDayStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function getMentorAvailability(req, res) {
  try {
    if (['alumni', 'faculty'].includes(req.user.role) && req.query?.mine === 'true') {
      const availability = await AlumniAvailability.findOne({ alumniId: req.user.id }).lean();
      const weekStart = getWeekStart();
      const dayStart = getDayStart();
      const [usedThisWeek, usedToday] = await Promise.all([
        MentorshipRequest.countDocuments({
          alumniId: req.user.id,
          weekStart,
          status: { $in: ['requested', 'completed'] },
        }),
        MentorshipRequest.countDocuments({
          alumniId: req.user.id,
          createdAt: { $gte: dayStart },
          status: { $in: ['requested', 'completed'] },
        }),
      ]);
      const base = availability || { isOpen: false, weeklyLimit: 3, dailyLimit: 2, topics: [] };
      return res.json({
        success: true,
        availability: {
          dailyLimit: 2,
          ...base,
          usedThisWeek,
          usedToday,
        },
      });
    }
    const weekStart = getWeekStart();
    const dayStart = getDayStart();
    const mentors = await AlumniAvailability.find({ isOpen: true })
      .populate('alumniId', 'name role department designation graduationYear profession company profilePhoto location')
      .lean();
    const mentorIds = mentors.map((mentor) => mentor.alumniId?._id).filter(Boolean);
    const [weekCounts, dayCounts] = await Promise.all([
      MentorshipRequest.aggregate([
        { $match: { alumniId: { $in: mentorIds }, weekStart, status: { $in: ['requested', 'completed'] } } },
        { $group: { _id: '$alumniId', count: { $sum: 1 } } },
      ]),
      MentorshipRequest.aggregate([
        { $match: { alumniId: { $in: mentorIds }, createdAt: { $gte: dayStart }, status: { $in: ['requested', 'completed'] } } },
        { $group: { _id: '$alumniId', count: { $sum: 1 } } },
      ]),
    ]);
    const weekCountMap = new Map(weekCounts.map((row) => [String(row._id), row.count]));
    const dayCountMap = new Map(dayCounts.map((row) => [String(row._id), row.count]));
    return res.json({
      success: true,
      mentors: mentors
        .filter((mentor) => mentor.alumniId)
        .map((mentor) => {
          const usedWeek = weekCountMap.get(String(mentor.alumniId._id)) || 0;
          const usedDay = dayCountMap.get(String(mentor.alumniId._id)) || 0;
          const dailyLimit = mentor.dailyLimit || 2;
          return {
            ...mentor,
            mentorRole: mentor.alumniId.role || mentor.mentorRole || 'alumni',
            usedThisWeek: usedWeek,
            usedToday: usedDay,
            dailyLimit,
            remainingSlots: Math.max(0, mentor.weeklyLimit - usedWeek),
            remainingToday: Math.max(0, dailyLimit - usedDay),
          };
        })
        .filter((mentor) => mentor.remainingSlots > 0 && mentor.remainingToday > 0),
    });
  } catch (error) {
    console.error('Mentor availability load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load mentor availability' });
  }
}

async function updateMentorAvailability(req, res) {
  try {
    if (!['alumni', 'faculty'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Only faculty and alumni can manage mentoring slots' });
    }
    const weeklyLimit = Number(req.body?.weeklyLimit);
    const dailyLimit = req.body?.dailyLimit !== undefined ? Number(req.body.dailyLimit) : 2;
    if (typeof req.body?.isOpen !== 'boolean' || !Number.isInteger(weeklyLimit) || weeklyLimit < 1 || weeklyLimit > 20) {
      return res.status(400).json({ success: false, error: 'Choose whether you are open and set a weekly limit from 1 to 20' });
    }
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 10) {
      return res.status(400).json({ success: false, error: 'Set a daily limit from 1 to 10' });
    }
    const topics = Array.isArray(req.body?.topics)
      ? [...new Set(req.body.topics.map((topic) => cleanText(topic, 50)).filter(Boolean))].slice(0, 8)
      : [];
    const weekStart = getWeekStart();
    const dayStart = getDayStart();
    const [availability, usedThisWeek, usedToday] = await Promise.all([
      AlumniAvailability.findOneAndUpdate(
        { alumniId: req.user.id },
        { $set: { isOpen: req.body.isOpen, weeklyLimit, dailyLimit, topics, mentorRole: req.user.role } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
      ).lean(),
      MentorshipRequest.countDocuments({
        alumniId: req.user.id,
        weekStart,
        status: { $in: ['requested', 'completed'] },
      }),
      MentorshipRequest.countDocuments({
        alumniId: req.user.id,
        createdAt: { $gte: dayStart },
        status: { $in: ['requested', 'completed'] },
      }),
    ]);
    return res.json({
      success: true,
      availability: {
        ...availability,
        usedThisWeek,
        usedToday,
      },
    });
  } catch (error) {
    console.error('Mentor availability update error:', error);
    return res.status(500).json({ success: false, error: 'Could not update mentoring availability' });
  }
}

async function getOrCreateDirectConversation(firstUserId, secondUserId) {
  const existing = await Conversation.findOne({
    isGroup: false,
    participants: { $all: [firstUserId, secondUserId], $size: 2 },
  }).lean();
  if (existing) return existing;
  const users = await User.find({ _id: { $in: [firstUserId, secondUserId] } }).select('_id name').lean();
  if (users.length !== 2) throw new Error('A conversation participant could not be found');
  return Conversation.create({
    participants: [firstUserId, secondUserId],
    participantNames: users.map((person) => person.name),
    isGroup: false,
  });
}

async function createMentorshipRequest(req, res) {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ success: false, error: 'Only students can request mentorship' });
    const mentorId = req.path.split('/').pop();
    const topic = cleanText(req.body?.topic, 120);
    const message = cleanText(req.body?.message, 500);
    const projectDetails = cleanText(req.body?.projectDetails, 400);
    if (!isValidId(mentorId) || !topic) return res.status(400).json({ success: false, error: 'Choose a mentor and add a topic' });
    const [mentor, availability] = await Promise.all([
      User.findById(mentorId).select('role name').lean(),
      AlumniAvailability.findOne({ alumniId: mentorId, isOpen: true }).lean(),
    ]);
    if (!mentor || !['alumni', 'faculty'].includes(mentor.role) || !availability) {
      return res.status(404).json({ success: false, error: 'This mentor is not currently accepting requests' });
    }
    const weekStart = getWeekStart();
    const dayStart = getDayStart();
    const [usedSlots, usedToday] = await Promise.all([
      MentorshipRequest.countDocuments({
        alumniId: mentorId,
        weekStart,
        status: { $in: ['requested', 'completed'] },
      }),
      MentorshipRequest.countDocuments({
        alumniId: mentorId,
        createdAt: { $gte: dayStart },
        status: { $in: ['requested', 'completed'] },
      }),
    ]);
    if (usedSlots >= availability.weeklyLimit) {
      return res.status(409).json({ success: false, error: 'This mentor has filled their weekly mentoring slots' });
    }
    if (usedToday >= (availability.dailyLimit || 2)) {
      return res.status(409).json({ success: false, error: 'This mentor has filled their daily mentoring slots' });
    }
    const conversation = await getOrCreateDirectConversation(req.user.id, mentorId);
    const request = await MentorshipRequest.create({
      alumniId: mentorId,
      studentId: req.user.id,
      topic,
      message,
      projectDetails,
      weekStart,
      conversationId: conversation._id,
    });
    const confirmedUsage = await MentorshipRequest.countDocuments({
      alumniId: mentorId,
      weekStart,
      status: { $in: ['requested', 'completed'] },
    });
    if (confirmedUsage > availability.weeklyLimit) {
      await MentorshipRequest.deleteOne({ _id: request._id });
      return res.status(409).json({ success: false, error: 'This mentor has filled their weekly mentoring slots' });
    }
    await sendNotifications(
      [mentorId],
      'New mentorship request',
      `${req.user.name} requested ${topic} mentorship.`,
      `/messages/${conversation._id}`
    );
    return res.status(201).json({ success: true, request, conversationId: conversation._id });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, error: 'You already requested mentorship with this mentor this week' });
    console.error('Mentorship request error:', error);
    return res.status(500).json({ success: false, error: 'Could not submit mentorship request' });
  }
}

async function getMentorshipRequests(req, res) {
  try {
    if (!['student', 'faculty', 'alumni', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'You cannot view mentorship requests' });
    }
    const cacheKey = `mentorship:requests:${req.user.role}:${req.user.id}`;
    const cached = campusCache.get(cacheKey);
    if (cached) return res.json(cached);
    const filter = ['alumni', 'faculty'].includes(req.user.role)
      ? { alumniId: req.user.id }
      : req.user.role === 'student'
        ? { studentId: req.user.id }
        : {};
    const requests = await MentorshipRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('studentId', 'name department batch profilePhoto')
      .populate('alumniId', 'name role department designation profession company profilePhoto')
      .lean();
    const payload = { success: true, requests };
    campusCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (error) {
    console.error('Mentorship request load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load mentorship requests' });
  }
}

async function updateMentorshipRequest(req, res) {
  try {
    if (!['alumni', 'faculty', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Only the mentor can update this mentorship request' });
    }
    const requestId = req.path.split('/').pop();
    const action = req.body?.action;
    const status = action === 'complete' ? 'completed' : action === 'decline' ? 'declined' : null;
    if (!isValidId(requestId) || !status) return res.status(400).json({ success: false, error: 'Choose complete or decline' });
    const filter = { _id: requestId, status: 'requested' };
    if (['alumni', 'faculty'].includes(req.user.role)) filter.alumniId = req.user.id;
    const request = await MentorshipRequest.findOneAndUpdate(filter, { $set: { status } }, { new: true }).lean();
    if (!request) return res.status(404).json({ success: false, error: 'Open mentorship request not found' });
    await sendNotifications(
      [request.studentId],
      status === 'completed' ? 'Mentorship marked complete' : 'Mentorship request declined',
      status === 'completed' ? 'Your mentor marked the session complete.' : 'Your mentorship request was declined.',
      `/messages/${request.conversationId}`
    );
    return res.json({ success: true, request });
  } catch (error) {
    console.error('Mentorship request update error:', error);
    return res.status(500).json({ success: false, error: 'Could not update this mentorship request' });
  }
}

async function submitMentorshipFeedback(req, res) {
  try {
    const requestId = req.path.match(/^\/mentorship\/requests\/([^/]+)\/feedback$/)?.[1];
    if (!isValidId(requestId)) return res.status(400).json({ success: false, error: 'Invalid mentorship request' });
    const signals = Array.isArray(req.body?.signals)
      ? [...new Set(req.body.signals.map((s) => cleanText(s, 40)).filter(Boolean))].slice(0, 6)
      : [];
    const note = cleanText(req.body?.note, 400);
    if (signals.length === 0 && !note) {
      return res.status(400).json({ success: false, error: 'Select at least one feedback tag or add a note' });
    }
    const requestFilter = req.user.role === 'admin'
      ? { _id: requestId }
      : { _id: requestId, $or: [{ studentId: req.user.id }, { alumniId: req.user.id }] };
    const request = await MentorshipRequest.findOneAndUpdate(
      requestFilter,
      { $set: { feedbackSignals: signals, feedbackNote: note, feedbackSubmittedAt: new Date() } },
      { new: true }
    ).lean();
    if (!request) return res.status(404).json({ success: false, error: 'Mentorship request not found' });
    return res.json({ success: true, request });
  } catch (error) {
    console.error('Mentorship feedback error:', error);
    return res.status(500).json({ success: false, error: 'Could not save feedback' });
  }
}

async function endorseStudentSkill(req, res) {
  try {
    if (req.user.role !== 'faculty') return res.status(403).json({ success: false, error: 'Only faculty can endorse student skills' });
    const studentId = req.path.split('/')[2];
    const skillInput = cleanText(req.body?.skill, 40);
    const note = cleanText(req.body?.note, 300);
    if (!isValidId(studentId) || !skillInput) return res.status(400).json({ success: false, error: 'Choose a valid student and skill' });
    const [student, faculty] = await Promise.all([
      User.findById(studentId).select('role department name skills').lean(),
      User.findById(req.user.id).select('department name').lean(),
    ]);
    if (!student || student.role !== 'student') return res.status(404).json({ success: false, error: 'Student not found' });
    if (!faculty?.department || faculty.department.toLowerCase() !== String(student.department || '').toLowerCase()) {
      return res.status(403).json({ success: false, error: 'Only faculty from the student’s department can endorse skills' });
    }
    const skill = (student.skills || []).find((item) => item.toLowerCase() === skillInput.toLowerCase());
    if (!skill) return res.status(400).json({ success: false, error: 'Students can only receive endorsements for skills on their profile' });
    const endorsement = await SkillEndorsement.create({ studentId, facultyId: req.user.id, skill, note });
    await sendNotifications(
      [studentId],
      'Faculty skill endorsement',
      `${faculty.name} endorsed your ${skill} skill.`,
      `/profile/${studentId}`
    );
    return res.status(201).json({ success: true, endorsement });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, error: 'You already endorsed this skill' });
    console.error('Skill endorsement error:', error);
    return res.status(500).json({ success: false, error: 'Could not endorse this skill' });
  }
}

export async function getImpactSummary(userId, role) {
  if (role === 'faculty') {
    const [opportunitiesFromPosts, opportunitiesFromOpenings, eventsHosted, studentsEndorsed] = await Promise.all([
      Post.countDocuments({ authorId: userId, category: 'opportunity' }),
      FacultyOpening.countDocuments({ facultyId: userId }),
      Post.countDocuments({ authorId: userId, category: 'event' }),
      SkillEndorsement.distinct('studentId', { facultyId: userId }),
    ]);
    return {
      role,
      opportunitiesPosted: opportunitiesFromPosts + opportunitiesFromOpenings,
      studentsEndorsed: studentsEndorsed.length,
      eventsHosted,
      badges: [],
    };
  }
  if (role === 'alumni') {
    const [pledges, completedMentorships, referralsShared] = await Promise.all([
      AidPledge.find({ sponsorId: userId }).select('aidRequestId').lean(),
      MentorshipRequest.find({ alumniId: userId, status: 'completed' }).select('studentId').lean(),
      OpportunityApplication.countDocuments({ alumniId: userId, status: 'referred' }),
    ]);
    const requestIds = [...new Set(pledges.map((pledge) => String(pledge.aidRequestId)))];
    const aidRequests = requestIds.length
      ? await AidRequest.find({ _id: { $in: requestIds } }).select('studentId category').lean()
      : [];
    const helpedStudents = new Set([
      ...aidRequests.map((request) => String(request.studentId)),
      ...completedMentorships.map((request) => String(request.studentId)),
    ]);
    const competitionsSponsored = aidRequests.filter((request) => request.category === 'competition').length;
    const badges = [];
    if (completedMentorships.length >= 5) badges.push({ id: 'top-mentor', label: 'Top Mentor' });
    if (competitionsSponsored > 0) badges.push({ id: 'campus-patron', label: 'Campus Patron' });
    return {
      role,
      studentsHelped: helpedStudents.size,
      referralsShared,
      competitionsSponsored,
      mentorshipsCompleted: completedMentorships.length,
      pledgesMade: pledges.length,
      badges,
    };
  }
  return { role, badges: [] };
}

export async function getAlumniBadgeSummaries(alumniIds) {
  const ids = alumniIds.map(String);
  if (ids.length === 0) return new Map();
  const alumniObjectIds = ids.map((id) => new mongoose.Types.ObjectId(id));
  const [completedMentorships, pledges, referralCounts] = await Promise.all([
    MentorshipRequest.find({ alumniId: { $in: alumniObjectIds }, status: 'completed' }).select('alumniId studentId').lean(),
    AidPledge.find({ sponsorId: { $in: alumniObjectIds } }).select('sponsorId aidRequestId').lean(),
    OpportunityApplication.aggregate([
      { $match: { alumniId: { $in: alumniObjectIds }, status: 'referred' } },
      { $group: { _id: '$alumniId', count: { $sum: 1 } } },
    ]),
  ]);
  const requestIds = [...new Set(pledges.map((pledge) => String(pledge.aidRequestId)))];
  const aidRequests = requestIds.length
    ? await AidRequest.find({ _id: { $in: requestIds } }).select('_id studentId category').lean()
    : [];
  const aidRequestMap = new Map(aidRequests.map((request) => [String(request._id), request]));
  const referralsMap = new Map(referralCounts.map((row) => [String(row._id), row.count]));
  return new Map(ids.map((id) => {
    const alumniMentorships = completedMentorships.filter((request) => String(request.alumniId) === id);
    const alumniPledges = pledges.filter((pledge) => String(pledge.sponsorId) === id);
    const helpedStudents = new Set(alumniMentorships.map((request) => String(request.studentId)));
    const competitionsSponsored = new Set();
    alumniPledges.forEach((pledge) => {
      const request = aidRequestMap.get(String(pledge.aidRequestId));
      if (!request) return;
      helpedStudents.add(String(request.studentId));
      if (request.category === 'competition') competitionsSponsored.add(String(request._id));
    });
    const badges = [];
    if (alumniMentorships.length >= 5) badges.push({ id: 'top-mentor', label: 'Top Mentor' });
    if (competitionsSponsored.size > 0) badges.push({ id: 'campus-patron', label: 'Campus Patron' });
    return [id, {
      badges,
      impact: {
        studentsHelped: helpedStudents.size,
        referralsShared: referralsMap.get(id) || 0,
        competitionsSponsored: competitionsSponsored.size,
        mentorshipsCompleted: alumniMentorships.length,
      },
    }];
  }));
}

async function getImpact(req, res) {
  try {
    const userId = req.path.split('/').pop();
    if (!isValidId(userId)) return res.status(400).json({ success: false, error: 'Invalid profile' });
    const profile = await User.findById(userId).select('role').lean();
    if (!profile) return res.status(404).json({ success: false, error: 'Profile not found' });
    const impact = await getImpactSummary(userId, profile.role);
    return res.json({ success: true, impact });
  } catch (error) {
    console.error('Campus impact load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load campus impact' });
  }
}

async function recordOpportunityApplication(req, res) {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ success: false, error: 'Only students can apply to alumni opportunities' });
    const postId = req.path.split('/').pop();
    const conversationId = req.body?.conversationId;
    const messageId = req.body?.messageId;
    if (!isValidId(postId) || !isValidId(conversationId) || !isValidId(messageId)) {
      return res.status(400).json({ success: false, error: 'Invalid opportunity or conversation' });
    }
    const post = await Post.findById(postId).select('authorId authorRole category visibility').lean();
    if (!post || post.category !== 'opportunity') return res.status(404).json({ success: false, error: 'Opportunity not found' });
    if (!(await canViewPost(post, req.user))) return res.status(404).json({ success: false, error: 'Opportunity not found' });
    const alumni = await User.findById(post.authorId).select('role').lean();
    if (!alumni || alumni.role !== 'alumni') return res.status(403).json({ success: false, error: 'This listing is not an alumni opportunity' });
    const conversation = await Conversation.findOne({
      _id: conversationId,
      isGroup: false,
      participants: { $all: [req.user.id, post.authorId], $size: 2 },
    }).select('_id').lean();
    if (!conversation) return res.status(403).json({ success: false, error: 'Application chat must be between you and the opportunity author' });
    const applicationMessage = await Message.findOne({
      _id: messageId,
      conversationId,
      senderId: req.user.id,
    }).select('_id').lean();
    if (!applicationMessage) return res.status(400).json({ success: false, error: 'Send your profile card in the application chat first' });
    const application = await OpportunityApplication.create({
      postId,
      studentId: req.user.id,
      alumniId: post.authorId,
      conversationId,
    });
    return res.status(201).json({ success: true, application });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, error: 'You already applied to this opportunity' });
    console.error('Opportunity application error:', error);
    return res.status(500).json({ success: false, error: 'Could not record your application' });
  }
}

async function getOpportunityApplicationStatus(req, res) {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ success: false, error: 'Only students can check application status' });
    const postId = req.path.split('/')[2];
    if (!isValidId(postId)) return res.status(400).json({ success: false, error: 'Invalid opportunity' });
    const post = await Post.findById(postId).select('authorId category visibility').lean();
    if (!post || post.category !== 'opportunity' || !(await canViewPost(post, req.user))) {
      return res.status(404).json({ success: false, error: 'Opportunity not found' });
    }
    const applied = await OpportunityApplication.exists({ postId, studentId: req.user.id });
    return res.json({ success: true, applied: Boolean(applied) });
  } catch (error) {
    console.error('Opportunity application status error:', error);
    return res.status(500).json({ success: false, error: 'Could not check application status' });
  }
}

async function getOpportunityApplications(req, res) {
  try {
    if (!['alumni', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Only alumni can view applications to their opportunities' });
    }
    const filter = req.user.role === 'alumni' ? { alumniId: req.user.id } : {};
    const applications = await OpportunityApplication.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('studentId', 'name department batch skills bio profilePhoto')
      .populate('postId', 'content category createdAt')
      .lean();
    return res.json({ success: true, applications });
  } catch (error) {
    console.error('Opportunity application load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load opportunity applications' });
  }
}

async function referOpportunityApplicant(req, res) {
  try {
    if (req.user.role !== 'alumni') return res.status(403).json({ success: false, error: 'Only alumni can mark an application as referred' });
    const applicationId = req.path.split('/')[2];
    if (!isValidId(applicationId)) return res.status(400).json({ success: false, error: 'Invalid application' });
    const application = await OpportunityApplication.findOneAndUpdate(
      { _id: applicationId, alumniId: req.user.id, status: 'sent' },
      { $set: { status: 'referred' } },
      { new: true }
    ).lean();
    if (!application) return res.status(404).json({ success: false, error: 'Application not found' });
    return res.json({ success: true, application });
  } catch (error) {
    console.error('Opportunity referral update error:', error);
    return res.status(500).json({ success: false, error: 'Could not update the application' });
  }
}

const ENDORSEMENT_CATEGORIES = ['project', 'event', 'competition', 'research', 'certification', 'other'];
const HELPFULNESS_SIGNALS = ['Very Helpful', 'Clear Guidance', 'Fast Response', 'Great Mentor'];

function computeDominanceScore(metrics = {}) {
  const endorsements = Number(metrics.endorsementsGiven || 0);
  const chats = Number(metrics.guidanceChats || 0);
  const signals = Number(metrics.helpfulSignals || 0);
  return endorsements * 5 + chats * 3 + signals * 4;
}

async function bumpMentorMetrics(mentorId, { endorsementsDelta = 0, chatsDelta = 0, signalsDelta = 0 }) {
  const mentor = await User.findById(mentorId).select('mentorMetrics').lean();
  if (!mentor) return;
  const current = mentor.mentorMetrics || {};
  const nextMetrics = {
    endorsementsGiven: Math.max(0, Number(current.endorsementsGiven || 0) + endorsementsDelta),
    guidanceChats: Math.max(0, Number(current.guidanceChats || 0) + chatsDelta),
    helpfulSignals: Math.max(0, Number(current.helpfulSignals || 0) + signalsDelta),
  };
  nextMetrics.dominanceScore = computeDominanceScore(nextMetrics);
  await User.updateOne({ _id: mentorId }, { $set: { mentorMetrics: nextMetrics } });
}

async function getRankedMentors(req, res) {
  try {
    const requestedRole = req.query?.role;
    const roleFilter = ['faculty', 'alumni'].includes(requestedRole)
      ? requestedRole
      : { $in: ['faculty', 'alumni'] };

    const [viewer, mentors] = await Promise.all([
      User.findById(req.user.id).select('department').lean(),
      User.find({ role: roleFilter, isActive: true })
        .select('name role department profession company profilePhoto mentorMetrics')
        .sort({ 'mentorMetrics.dominanceScore': -1, name: 1 })
        .limit(100)
        .lean(),
    ]);

    const viewerDept = (viewer?.department || '').trim().toLowerCase();
    const ranked = mentors
      .map((mentor) => {
        const metrics = mentor.mentorMetrics || {};
        const baseScore = computeDominanceScore(metrics);
        const sameDept =
          viewerDept && (mentor.department || '').trim().toLowerCase() === viewerDept;
        const effectiveRankScore = baseScore + (sameDept ? 12 : 0);

        const cues = [];
        if (baseScore >= 15) cues.push('Top Mentor');
        else if (Number(metrics.guidanceChats || 0) >= 2) cues.push('Active Guide');
        if (sameDept) cues.push('Dept Match');

        return {
          _id: mentor._id,
          name: mentor.name,
          role: mentor.role,
          department: mentor.department || '',
          profession: mentor.profession || '',
          company: mentor.company || '',
          profilePhoto: mentor.profilePhoto || '',
          recommendationCues: cues,
          isRecommended: effectiveRankScore >= 12,
          _rank: effectiveRankScore,
        };
      })
      .sort((a, b) => b._rank - a._rank || a.name.localeCompare(b.name))
      .map(({ _rank, ...publicMentor }) => publicMentor);

    return res.json({ success: true, mentors: ranked });
  } catch (error) {
    console.error('Ranked mentors load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load faculty and alumni mentors' });
  }
}

async function getEndorsementRequests(req, res) {
  try {
    const cacheKey = `endorsements:${req.user.role}:${req.user.id}`;
    const cached = campusCache.get(cacheKey);
    if (cached) return res.json(cached);
    let filter = {};
    if (req.user.role === 'student') {
      filter = { studentId: req.user.id };
    } else if (['faculty', 'alumni'].includes(req.user.role)) {
      filter = { mentorId: req.user.id };
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const requests = await EndorsementRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('studentId', 'name role department batch skills profilePhoto')
      .populate('mentorId', 'name role department profession company profilePhoto')
      .lean();

    const payload = { success: true, requests };
    campusCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (error) {
    console.error('Endorsement requests load error:', error);
    return res.status(500).json({ success: false, error: 'Could not load endorsement requests' });
  }
}

async function createEndorsementRequest(req, res) {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ success: false, error: 'Only students can request endorsements' });
    }

    const mentorId = req.body?.mentorId;
    const category = ENDORSEMENT_CATEGORIES.includes(req.body?.category)
      ? req.body.category
      : 'event';
    const title = cleanText(req.body?.title, 140);
    const description = cleanText(req.body?.description, 1500);
    const postId = isValidId(req.body?.postId) ? req.body.postId : null;

    if (!isValidId(mentorId)) {
      return res.status(400).json({ success: false, error: 'Choose a faculty member or alumni mentor' });
    }
    if (!title || !description) {
      return res.status(400).json({ success: false, error: 'Provide a title and details for your endorsement request' });
    }

    const [student, mentor] = await Promise.all([
      User.findById(req.user.id).select('name department batch').lean(),
      User.findOne({ _id: mentorId, role: { $in: ['faculty', 'alumni'] }, isActive: true })
        .select('name role')
        .lean(),
    ]);

    if (!mentor) {
      return res.status(404).json({ success: false, error: 'Selected faculty or alumni mentor was not found' });
    }

    const request = await EndorsementRequest.create({
      studentId: req.user.id,
      mentorId: mentor._id,
      mentorRole: mentor.role,
      postId,
      category,
      title,
      description,
    });

    const populated = await EndorsementRequest.findById(request._id)
      .populate('studentId', 'name role department batch skills profilePhoto')
      .populate('mentorId', 'name role department profession company profilePhoto')
      .lean();

    await sendNotifications(
      [mentor._id],
      'New endorsement & guidance request',
      `${student?.name || 'A student'} requested your guidance and endorsement for "${title}".`,
      '/launchpad?tab=endorsements'
    );

    return res.status(201).json({ success: true, request: populated });
  } catch (error) {
    console.error('Create endorsement request error:', error);
    return res.status(500).json({ success: false, error: 'Could not submit your endorsement request' });
  }
}

async function initiateEndorsementChat(req, res) {
  try {
    if (!['faculty', 'alumni'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Only faculty or alumni can initiate review chats' });
    }
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) {
      return res.status(400).json({ success: false, error: 'Invalid endorsement request' });
    }

    const request = await EndorsementRequest.findOne({ _id: requestId, mentorId: req.user.id });
    if (!request) {
      return res.status(404).json({ success: false, error: 'Endorsement request not found' });
    }

    let conversationId = request.conversationId;
    if (!conversationId) {
      let conversation = await Conversation.findOne({
        participants: { $all: [req.user.id, request.studentId], $size: 2 },
      });

      if (!conversation) {
        conversation = await Conversation.create({
          participants: [req.user.id, request.studentId],
        });
      }
      conversationId = conversation._id;

      const introText = cleanText(req.body?.message, 1000)
        || `Hi! I received your ${request.category} endorsement & guidance request for "${request.title}". Let's discuss how I can guide and endorse you.`;

      const studentDoc = await User.findById(request.studentId).select('name').lean();
      const message = await Message.create({
        conversationId,
        senderId: req.user.id,
        senderName: req.user.name || 'Mentor',
        text: introText,
        card: {
          kind: 'endorsement',
          badge: 'Endorsement Review',
          title: request.title,
          subtitle: `${request.category} guidance & endorsement`,
          studentName: studentDoc?.name || 'Student',
          facultyName: req.user.role === 'faculty' ? req.user.name : '',
          alumniName: req.user.role === 'alumni' ? req.user.name : '',
          note: introText,
          actionUrl: '/launchpad?tab=endorsements',
          actionLabel: 'View Endorsement',
        },
      });

      await Conversation.updateOne(
        { _id: conversationId },
        { $set: { lastMessage: message._id, updatedAt: new Date() } }
      );

      request.conversationId = conversationId;
      if (request.status === 'pending') {
        request.status = 'in_review';
      }
      await request.save();

      await bumpMentorMetrics(req.user.id, { chatsDelta: 1 });

      await sendNotifications(
        [request.studentId],
        'Mentor started a review chat',
        `Your mentor initiated a guidance chat for "${request.title}".`,
        `/messages/${conversationId}`
      );
    }

    return res.json({ success: true, conversationId, request });
  } catch (error) {
    console.error('Initiate endorsement chat error:', error);
    return res.status(500).json({ success: false, error: 'Could not open guidance chat' });
  }
}

async function reviewEndorsementRequest(req, res) {
  try {
    if (!['faculty', 'alumni'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Only faculty or alumni can review requests' });
    }
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) {
      return res.status(400).json({ success: false, error: 'Invalid endorsement request' });
    }

    const action = req.body?.action;
    if (!['endorse', 'decline'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Choose endorse or decline' });
    }

    const guidanceNote = cleanText(req.body?.guidanceNote, 1000);
    const existing = await EndorsementRequest.findOne({ _id: requestId, mentorId: req.user.id }).lean();
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Endorsement request not found' });
    }

    const nextStatus = action === 'endorse' ? 'endorsed' : 'declined';
    const wasEndorsed = existing.status === 'endorsed';

    const updated = await EndorsementRequest.findOneAndUpdate(
      { _id: requestId, mentorId: req.user.id },
      {
        $set: {
          status: nextStatus,
          guidanceNote,
          ...(nextStatus === 'endorsed' ? { endorsedAt: new Date() } : {}),
        },
      },
      { new: true }
    )
      .populate('studentId', 'name role department batch skills profilePhoto')
      .populate('mentorId', 'name role department profession company profilePhoto')
      .lean();

    if (nextStatus === 'endorsed' && !wasEndorsed) {
      await bumpMentorMetrics(req.user.id, { endorsementsDelta: 1 });
    }
    if (nextStatus === 'endorsed' && req.user.role === 'faculty') {
      const skillName = cleanText(existing.title, 60) || 'Campus Endorsement';
      await SkillEndorsement.findOneAndUpdate(
        { studentId: existing.studentId, facultyId: req.user.id, skill: skillName },
        { $set: { note: guidanceNote || cleanText(existing.description, 300) || '' } },
        { upsert: true }
      ).catch(() => {});
      clearUserSearchCache();
    }

    await sendNotifications(
      [existing.studentId],
      nextStatus === 'endorsed' ? 'Endorsement approved!' : 'Endorsement request updated',
      nextStatus === 'endorsed'
        ? `Your mentor endorsed your request for "${existing.title}".`
        : `Your mentor reviewed "${existing.title}".`,
      '/launchpad?tab=endorsements'
    );

    return res.json({ success: true, request: updated });
  } catch (error) {
    console.error('Review endorsement error:', error);
    return res.status(500).json({ success: false, error: 'Could not update endorsement request' });
  }
}

async function submitEndorsementFeedback(req, res) {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ success: false, error: 'Only students can submit guidance feedback' });
    }
    const requestId = req.path.split('/')[2];
    if (!isValidId(requestId)) {
      return res.status(400).json({ success: false, error: 'Invalid endorsement request' });
    }

    const rawSignals = Array.isArray(req.body?.signals) ? req.body.signals : [];
    const signals = rawSignals.filter((s) => HELPFULNESS_SIGNALS.includes(s));
    const feedbackNote = cleanText(req.body?.note, 400);

    if (signals.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one helpfulness cue' });
    }

    const existing = await EndorsementRequest.findOne({ _id: requestId, studentId: req.user.id }).lean();
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Endorsement request not found' });
    }
    if (!['in_review', 'endorsed'].includes(existing.status)) {
      return res.status(409).json({ success: false, error: 'Feedback is available once your mentor reviews or chats with you' });
    }
    if (existing.feedbackSubmittedAt) {
      return res.status(409).json({ success: false, error: 'You already submitted feedback for this guidance' });
    }

    const updated = await EndorsementRequest.findOneAndUpdate(
      { _id: requestId, studentId: req.user.id, feedbackSubmittedAt: null },
      {
        $set: {
          feedbackSignals: signals,
          feedbackNote,
          feedbackSubmittedAt: new Date(),
        },
      },
      { new: true }
    )
      .populate('studentId', 'name role department batch skills profilePhoto')
      .populate('mentorId', 'name role department profession company profilePhoto')
      .lean();

    // Feed qualitative helpfulness signals into the mentor's internal dominance score
    await bumpMentorMetrics(existing.mentorId, { signalsDelta: signals.length });

    return res.json({ success: true, request: updated });
  } catch (error) {
    console.error('Submit endorsement feedback error:', error);
    return res.status(500).json({ success: false, error: 'Could not save your feedback' });
  }
}
