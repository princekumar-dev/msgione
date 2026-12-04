import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Award, BadgeCheck, BriefcaseBusiness, Coins, FileText, Handshake, HeartHandshake, MessageSquare, Paperclip, Plus, RefreshCw, ShieldCheck, UploadCloud, Users, X } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from './GlassPanel.jsx';
import { MsgiSelect } from './MsgiSelect.jsx';
import { useToast } from './ToastContext.jsx';
import StaffOpportunityModal from './StaffOpportunityModal.jsx';
import MsgiSwipeButton from './MsgiSwipeButton.jsx';
import MsgiSlidingTabs, { SmoothHeightContainer, useTabSlideDirection } from './MsgiSlidingTabs.jsx';
import { compressImageFile, readFileAsDataUrl } from '../utils/imageCompress.js';
import { getRoleColor, getRoleLabel } from '../utils/auth.js';

const fieldClass = 'w-full rounded-xl border border-[#E5EAE7] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#26363A] placeholder:text-slate-400 focus:border-[#387E89] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#387E89]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800';
const buttonClass = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#387E89] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#2D6D76] disabled:cursor-not-allowed disabled:opacity-50';
const panelClass = 'rounded-2xl border border-[#E5EAE7] bg-white p-4 dark:border-slate-700 dark:bg-slate-900';

function firstLine(text) {
  return (text || '').split('\n').find((line) => line.trim())?.trim() || 'Alumni opportunity';
}

export default function CampusWorkspaces({ user, embedded = false, refreshKey = 0 }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const userId = user?.id || user?._id;
  const role = user?.role;
  const [data, setData] = useState({
    aid: [],
    facultyVerifiers: [],
    openings: [],
    mentors: [],
    mentorshipRequests: [],
    applications: [],
    endorsements: [],
    rankedMentors: [],
    impact: null,
    availability: { isOpen: false, weeklyLimit: 3, dailyLimit: 2, usedThisWeek: 0, usedToday: 0, topics: [] },
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [aidForm, setAidForm] = useState({
    title: '',
    category: 'project-prototype',
    amountNeeded: '',
    purpose: '',
    description: '',
    eligibilityCriteria: '',
    timeline: '',
    teamMembers: '',
    attachments: [],
    assignedFacultyId: '',
  });
  const [endorseForm, setEndorseForm] = useState({ category: 'project', mentorRoleFilter: 'all', mentorId: '', title: '', description: '' });
  const [reviewNotes, setReviewNotes] = useState({});
  const [aidVerifyNotes, setAidVerifyNotes] = useState({});
  const [feedbackSelections, setFeedbackSelections] = useState({});
  const [feedbackNotes, setFeedbackNotes] = useState({});
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [pledgeForms, setPledgeForms] = useState({});
  const [mentorshipTopics, setMentorshipTopics] = useState({});
  const [mentorshipMessages, setMentorshipMessages] = useState({});
  const [mentorshipProjectDetails, setMentorshipProjectDetails] = useState({});
  const [mentorRoleTab, setMentorRoleTab] = useState('all');
  const [applicantOpening, setApplicantOpening] = useState('');
  const [applicants, setApplicants] = useState([]);
  const [applicantFilters, setApplicantFilters] = useState({ department: '', batch: '', skill: '' });
  const [saving, setSaving] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('funding'); // 'funding' | 'mentorship' | 'projects'
  const modalTabSlideClass = useTabSlideDirection(modalTab, ['funding', 'mentorship', 'projects']);
  const [aidModalOpen, setAidModalOpen] = useState(false);
  const [aidStep, setAidStep] = useState(1);
  const [selectedAidId, setSelectedAidId] = useState(null);
  const [endorseModalOpen, setEndorseModalOpen] = useState(false);
  const [endorseStep, setEndorseStep] = useState(1);
  const [bookingMentor, setBookingMentor] = useState(null);
  const [bookingStep, setBookingStep] = useState(1);

  useEffect(() => {
    const requestedTab = (searchParams.get('tab') || searchParams.get('workflow') || '').toLowerCase();
    if (!requestedTab) return;
    if (requestedTab === 'funding' || requestedTab === 'aid') {
      setModalTab('funding');
      setModalOpen(true);
    } else if (requestedTab === 'endorsements' || requestedTab === 'mentorship') {
      setModalTab('mentorship');
      setModalOpen(true);
    } else if (requestedTab === 'projects') {
      setModalTab('projects');
      setModalOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const requests = [];
    if (['student', 'faculty', 'alumni', 'admin'].includes(role)) {
      requests.push(['aid', '/api/campus/aid']);
      requests.push(['endorsements', '/api/campus/endorsements']);
    }
    if (['student', 'faculty'].includes(role)) requests.push(['openings', '/api/campus/openings']);
    if (role === 'student') {
      requests.push(['facultyVerifiers', '/api/campus/aid/faculty']);
      requests.push(['mentors', '/api/campus/mentorship/availability']);
      requests.push(['mentorshipRequests', '/api/campus/mentorship/requests']);
      requests.push(['rankedMentors', '/api/campus/endorsements/mentors']);
    }
    if (role === 'faculty') {
      requests.push(['mentorshipRequests', '/api/campus/mentorship/requests']);
      requests.push(['availability', '/api/campus/mentorship/availability?mine=true']);
    }
    if (role === 'alumni') {
      requests.push(['mentorshipRequests', '/api/campus/mentorship/requests']);
      requests.push(['applications', '/api/campus/applications']);
      requests.push(['availability', '/api/campus/mentorship/availability?mine=true']);
    }
    if (['faculty', 'alumni'].includes(role) && userId) {
      requests.push(['impact', `/api/campus/impact/${userId}`]);
    }
    const results = await Promise.allSettled(requests.map(([, url]) => apiClient.get(url, { cache: false })));
    const next = {
      aid: [],
      facultyVerifiers: [],
      openings: [],
      mentors: [],
      mentorshipRequests: [],
      applications: [],
      endorsements: [],
      rankedMentors: [],
      impact: null,
      availability: { isOpen: false, weeklyLimit: 3, dailyLimit: 2, usedThisWeek: 0, usedToday: 0, topics: [] },
    };
    let failed = false;
    results.forEach((result, index) => {
      const [key] = requests[index];
      if (result.status !== 'fulfilled' || !result.value?.success) {
        failed = true;
        return;
      }
      const value = result.value;
      if (key === 'aid') next.aid = value.requests || [];
      if (key === 'facultyVerifiers') next.facultyVerifiers = value.faculty || [];
      if (key === 'openings') {
        const openings = value.openings || [];
        next.openings = role === 'faculty'
          ? openings.filter((opening) => String(opening.facultyId?._id || opening.facultyId) === String(userId))
          : openings;
      }
      if (key === 'mentors') next.mentors = value.mentors || [];
      if (key === 'mentorshipRequests') next.mentorshipRequests = value.requests || [];
      if (key === 'applications') next.applications = value.applications || [];
      if (key === 'endorsements') next.endorsements = value.requests || [];
      if (key === 'rankedMentors') next.rankedMentors = value.mentors || [];
      if (key === 'impact') next.impact = value.impact || null;
      if (key === 'availability') next.availability = value.availability || next.availability;
    });
    setData(next);
    setLoadError(failed);
    setLoading(false);
  }, [role, userId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace, refreshKey]);

  const runAction = async (key, action, successMessage) => {
    setSaving(key);
    try {
      const response = await action();
      if (!response?.success) throw new Error(response?.error || 'This action could not be completed.');
      if (successMessage) showToast(successMessage);
      await loadWorkspace();
      return response;
    } catch (error) {
      showToast(error.data?.error || error.message || 'This action could not be completed.', 'error');
      return null;
    } finally {
      setSaving('');
    }
  };

  const submitAidRequest = async (event) => {
    event.preventDefault();
    const response = await runAction('aid-create', () => apiClient.post('/api/campus/aid', {
      ...aidForm,
      amountNeeded: Number(aidForm.amountNeeded),
    }), 'Your funding request was submitted for faculty verification.');
    if (response) {
      setAidForm({
        title: '',
        category: 'project-prototype',
        amountNeeded: '',
        purpose: '',
        description: '',
        eligibilityCriteria: '',
        timeline: '',
        teamMembers: '',
        attachments: [],
        assignedFacultyId: '',
      });
      setAidStep(1);
      setAidModalOpen(false);
    }
  };

  const handleAidAttachmentsSelected = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    for (const file of files) {
      if (file.size > 4 * 1024 * 1024) {
        showToast(`${file.name} is larger than 4 MB.`, 'error');
        continue;
      }
      try {
        const isImg = file.type.startsWith('image/');
        const url = isImg
          ? await compressImageFile(file, { maxWidth: 1080, maxHeight: 1080, quality: 0.78 })
          : await readFileAsDataUrl(file);
        setAidForm((prev) => ({
          ...prev,
          attachments: [
            ...(prev.attachments || []),
            { url, fileName: file.name, type: isImg ? 'image' : 'file' },
          ].slice(0, 3),
        }));
      } catch {
        showToast(`Could not read ${file.name}.`, 'error');
      }
    }
  };

  const verifyAid = (requestId, action = 'verify') => runAction(
    `aid-verify-${requestId}`,
    () => apiClient.post(`/api/campus/aid/${requestId}/verify`, { note: aidVerifyNotes[requestId] || '', action }),
    action === 'decline' ? 'Funding request closed.' : 'Verified and forwarded to alumni sponsors.'
  );

  const startAidChat = async (requestId, targetUserId) => {
    const response = await runAction(
      `aid-chat-${requestId}`,
      () => apiClient.post(`/api/campus/aid/${requestId}/chat`, { targetUserId })
    );
    if (response?.conversationId) {
      setBookingMentor(null);
      setBookingStep(1);
      navigate(`/messages/${response.conversationId}`);
    }
  };

  const submitAidFeedback = async (requestId) => {
    const signals = feedbackSelections[`aid-${requestId}`] || [];
    const note = (feedbackNotes[`aid-${requestId}`] || '').trim();
    if (signals.length === 0 && !note) {
      showToast('Select a feedback tag or write a short note first.', 'error');
      return;
    }
    await runAction(
      `aid-feedback-${requestId}`,
      () => apiClient.post(`/api/campus/aid/${requestId}/feedback`, { signals, note }),
      'Thank you! Your funding feedback was saved.'
    );
  };

  const submitMentorshipFeedback = async (requestId) => {
    const signals = feedbackSelections[`mentor-${requestId}`] || [];
    const note = (feedbackNotes[`mentor-${requestId}`] || '').trim();
    if (signals.length === 0 && !note) {
      showToast('Select a feedback tag or write a short note first.', 'error');
      return;
    }
    await runAction(
      `mentor-feedback-${requestId}`,
      () => apiClient.post(`/api/campus/mentorship/requests/${requestId}/feedback`, { signals, note }),
      'Thank you! Your mentorship feedback was saved.'
    );
  };

  const submitOpening = async (event) => {
    event.preventDefault();
    const response = await runAction('opening-create', () => apiClient.post('/api/campus/openings', {
      ...openingForm,
      targetBatches: openingForm.targetBatches.split(',').map((value) => value.trim()).filter(Boolean),
      requiredSkills: openingForm.requiredSkills.split(',').map((value) => value.trim()).filter(Boolean),
    }), 'Your project opening is now visible to students.');
    if (response) setOpeningForm({ title: '', openingType: 'research-lab', description: '', targetBatches: '', requiredSkills: '' });
  };

  const submitPledge = async (request) => {
    const form = pledgeForms[request._id] || { kind: 'cash', amount: request.remainingAmount, message: '' };
    if (form.kind === 'cash' && (!Number.isFinite(Number(form.amount)) || Number(form.amount) < 1)) {
      showToast('Enter a valid pledge amount.', 'error');
      return;
    }
    if (form.kind === 'cash' && Number(form.amount) > request.remainingAmount) {
      showToast('The pledge cannot exceed the remaining amount.', 'error');
      return;
    }
    if (form.kind !== 'cash' && !form.message.trim()) {
      showToast('Describe your direct-payment or voucher offer.', 'error');
      return;
    }
    const response = await runAction(`pledge-${request._id}`, () => apiClient.post(`/api/campus/aid/${request._id}/pledge`, {
      ...form,
      amount: form.kind === 'cash' ? Number(form.amount) : 0,
    }), 'Your support offer was recorded. Continue the details in the shared chat.');
    if (response?.conversationId) {
      setBookingMentor(null);
      setBookingStep(1);
      navigate(`/messages/${response.conversationId}`);
    }
  };

  const requestMentorship = async (mentor) => {
    const alumniId = mentor.alumniId?._id;
    const topic = (mentorshipTopics[alumniId] || '').trim();
    if (!topic) {
      showToast('Add a topic for your mentorship request.', 'error');
      return;
    }
    const response = await runAction(`mentor-${mentor.alumniId?._id}`, () => apiClient.post(
      `/api/campus/mentorship/request/${mentor.alumniId?._id}`,
      {
        topic,
        message: mentorshipMessages[alumniId] || '',
        projectDetails: mentorshipProjectDetails[alumniId] || '',
      }
    ), 'Your mentorship request was sent and chat opened.');
    if (response?.conversationId) {
      setBookingMentor(null);
      setBookingStep(1);
      navigate(`/messages/${response.conversationId}`);
    }
  };

  const loadApplicants = async (openingId, filters = applicantFilters) => {
    if (openingId !== applicantOpening) setApplicants([]);
    setApplicantOpening(openingId);
    setSaving(`applicants-${openingId}`);
    try {
      const params = new URLSearchParams();
      if (filters.department.trim()) params.set('department', filters.department.trim());
      if (filters.batch) params.set('batch', filters.batch);
      if (filters.skill.trim()) params.set('skill', filters.skill.trim());
      const query = params.toString();
      const response = await apiClient.get(`/api/campus/openings/${openingId}/interests${query ? `?${query}` : ''}`, { cache: false });
      if (!response.success) throw new Error(response.error || 'Could not load applicants.');
      setApplicants(response.interests || []);
    } catch (error) {
      showToast(error.data?.error || error.message || 'Could not load applicants.', 'error');
    } finally {
      setSaving('');
    }
  };

  const setOpeningInterestStatus = async (openingId, studentId, status) => {
    const response = await runAction(`interest-${studentId}`, () => apiClient.patch(
      `/api/campus/openings/${openingId}/interests/${studentId}`,
      { status }
    ), status === 'shortlisted' ? 'Student shortlisted.' : 'Interest declined.');
    if (response) await loadApplicants(openingId);
  };

  const updateAvailability = async (event) => {
    event.preventDefault();
    const response = await runAction('availability', () => apiClient.post('/api/campus/mentorship/availability', {
      isOpen: Boolean(data.availability.isOpen),
      weeklyLimit: Math.round(Number(data.availability.weeklyLimit || 3)),
      dailyLimit: Math.round(Number(data.availability.dailyLimit || 2)),
      topics: typeof data.availability.topics === 'string'
        ? data.availability.topics.split(',').map((value) => value.trim()).filter(Boolean)
        : (data.availability.topics || []),
    }), 'Your mentoring slot availability was saved.');
    if (response?.availability) {
      setData((current) => ({
        ...current,
        availability: { ...current.availability, ...response.availability },
      }));
    }
  };

  const updateMentorship = (requestId, action) => runAction(
    `mentorship-${requestId}`,
    () => apiClient.patch(`/api/campus/mentorship/requests/${requestId}`, { action }),
    action === 'complete' ? 'Mentorship marked complete.' : 'Office-hour request declined.'
  );

  const referApplication = (applicationId) => runAction(
    `application-${applicationId}`,
    () => apiClient.patch(`/api/campus/applications/${applicationId}/refer`, {}),
    'Referral recorded.'
  );

  const submitEndorsementRequest = async (event) => {
    event.preventDefault();
    if (!endorseForm.mentorId) {
      showToast('Choose a faculty member or alumni mentor first.', 'error');
      return;
    }
    const response = await runAction('endorse-create', () => apiClient.post('/api/campus/endorsements', {
      category: endorseForm.category,
      mentorId: endorseForm.mentorId,
      title: endorseForm.title,
      description: endorseForm.description,
    }), 'Endorsement & guidance request sent to your chosen mentor.');
    if (response) {
      setEndorseForm({ category: 'project', mentorRoleFilter: 'all', mentorId: '', title: '', description: '' });
      setEndorseStep(1);
      setEndorseModalOpen(false);
    }
  };

  const initiateEndorsementChat = async (request) => {
    if (request.conversationId) {
      navigate(`/messages/${request.conversationId}`);
      return;
    }
    const response = await runAction(
      `endorse-chat-${request._id}`,
      () => apiClient.post(`/api/campus/endorsements/${request._id}/chat`, {
        message: reviewNotes[request._id] || '',
      }),
      'Guidance chat started with the student.'
    );
    if (response?.conversationId) {
      navigate(`/messages/${response.conversationId}`);
    }
  };

  const reviewEndorsement = (requestId, action) => runAction(
    `endorse-review-${requestId}`,
    () => apiClient.patch(`/api/campus/endorsements/${requestId}/review`, {
      action,
      guidanceNote: reviewNotes[requestId] || '',
    }),
    action === 'endorse' ? 'Student endorsed!' : 'Request declined.'
  );

  const toggleFeedbackSignal = (requestId, signal) => {
    setFeedbackSelections((current) => {
      const existing = current[requestId] || [];
      const next = existing.includes(signal)
        ? existing.filter((s) => s !== signal)
        : [...existing, signal];
      return { ...current, [requestId]: next };
    });
  };

  const submitEndorsementFeedback = (requestId) => {
    const signals = feedbackSelections[requestId] || [];
    if (signals.length === 0) {
      showToast('Select at least one helpfulness cue.', 'error');
      return;
    }
    return runAction(
      `endorse-feedback-${requestId}`,
      () => apiClient.post(`/api/campus/endorsements/${requestId}/feedback`, {
        signals,
        note: feedbackNotes[requestId] || '',
      }),
      'Thank you! Your feedback helps surface great mentors.'
    );
  };

  const roleMeta = {
    student: {
      eyebrow: 'Student Hub',
      title: 'Funding & Mentorship',
      subtitle: 'Request project or fee funds & book mentors',
    },
    faculty: {
      eyebrow: 'Faculty Hub',
      title: 'Review & Mentorship',
      subtitle: 'Verify student funding & manage mentoring slots',
    },
    alumni: {
      eyebrow: 'Alumni Hub',
      title: 'Sponsor & Mentor',
      subtitle: 'Fund verified students & host mentoring slots',
    },
    admin: {
      eyebrow: 'Admin Hub',
      title: 'Campus Oversight',
      subtitle: 'Monitor verifications, sponsorships & mentoring',
    },
  };
  const { eyebrow, title, subtitle } = roleMeta[role] || roleMeta.student;

  const pendingEndorsementsCount = data.endorsements.filter((e) => e.status === 'pending' || e.status === 'in_chat').length;
  const fundingCount = role === 'faculty'
    ? data.aid.filter((a) => a.status === 'pending').length
    : data.aid.length;
  const mentorshipCount = role === 'student'
    ? data.mentors.length + data.mentorshipRequests.length
    : data.mentorshipRequests.length;
  const projectsMentorshipCount = data.endorsements.length + data.openings.length;

  const workspaceBody = (
    <div className="space-y-4">
      {loadError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Some campus tools could not be loaded. Retry to refresh them.
        </div>
      )}

      {!embedded && data.impact && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(data.impact)
            .filter(([key, value]) => key !== 'role' && key !== 'badges' && typeof value === 'number')
            .map(([key, value]) => (
              <div key={key} className="rounded-2xl border border-[#E5EAE7] bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-900">
                <p className="text-lg font-black tabular-nums text-[#26363A] dark:text-white">{value}</p>
                <p className="text-[10px] font-semibold capitalize text-slate-500 dark:text-slate-400">{key.replace(/([A-Z])/g, ' $1')}</p>
              </div>
            ))}
        </div>
      )}

      {role === 'student' && (!embedded || modalTab === 'projects') && (
        <GlassPanel padding="p-0 overflow-hidden shadow-[0_6px_22px_rgba(38,54,58,0.05)]" className="bg-gradient-to-br from-[#F1F8F6] via-white to-[#F4F7FB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border border-[#CFE2DE] dark:border-slate-700">
          <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
          <div className="p-3.5 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                <Award className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#26363A] dark:text-white leading-tight truncate">
                  Project &amp; Endorsement
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Get faculty or alumni guidance
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setEndorseStep(1); setEndorseModalOpen(true); }}
              className={`${buttonClass} flex-shrink-0 whitespace-nowrap shadow-[0_4px_12px_rgba(56,126,137,0.22)]`}
            >
              <Plus className="h-3.5 w-3.5" /> New
            </button>
          </div>
        </GlassPanel>
      )}

      {role === 'faculty' && !embedded && (
        <GlassPanel padding="p-4 sm:p-5" className="bg-gradient-to-br from-[#EAF5F2] via-white to-[#EFF4FA] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E8F4F1] dark:bg-[#387E89]/20 text-[#2D6D76] dark:text-[#8DD7CF] flex items-center justify-center flex-shrink-0">
                <BriefcaseBusiness className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#26363A] dark:text-white">
                  Post an Opportunity, Event or Research Lab
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Publish with poster image, registration link, schedule &amp; live preview
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpeningModalOpen(true)}
              className={`${buttonClass} self-start sm:self-auto whitespace-nowrap`}
            >
              <Plus className="h-3.5 w-3.5" /> Post an opportunity
            </button>
          </div>
          <StaffOpportunityModal
            isOpen={openingModalOpen}
            onClose={() => setOpeningModalOpen(false)}
            user={user}
            initialType="research-lab"
            onPublished={() => loadWorkspace()}
          />
        </GlassPanel>
      )}

      {['alumni', 'faculty'].includes(role) && (!embedded || modalTab === 'mentorship') && (
        <GlassPanel padding="p-0 overflow-hidden shadow-[0_8px_28px_rgba(38,54,58,0.06)]" className="bg-gradient-to-br from-[#F4FAF9] via-white to-[#FAF8F2] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
          <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                  <Handshake className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#26363A] dark:text-white leading-tight">
                    Mentoring Capacity &amp; Slot Limits
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Set your weekly &amp; daily mentoring bandwidth
                  </p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold border flex-shrink-0 ${
                data.availability.isOpen
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${data.availability.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                {data.availability.isOpen ? 'Live' : 'Paused'}
              </span>
            </div>

            {/* Live Capacity Meters */}
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Weekly Slots',
                  used: data.availability.usedThisWeek || 0,
                  limit: Number(data.availability.weeklyLimit || 3),
                  barCls: 'from-[#66C7C0] to-[#387E89]',
                },
                {
                  label: "Today's Slots",
                  used: data.availability.usedToday || 0,
                  limit: Number(data.availability.dailyLimit || 2),
                  barCls: 'from-[#66C7C0] to-[#F1A78C]',
                },
              ].map((meter) => {
                const pct = Math.min(100, Math.round((meter.used / Math.max(1, meter.limit)) * 100));
                return (
                  <div key={meter.label} className="rounded-xl bg-white/90 dark:bg-slate-800/80 border border-[#DCEAE7] dark:border-slate-700 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">{meter.label}</span>
                      <span className="font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                        {meter.used}/{meter.limit}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAF3F2] dark:bg-slate-700">
                      <div className={`h-full rounded-full bg-gradient-to-r ${meter.barCls} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={updateAvailability} className="space-y-3.5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Mentoring Topics
                </p>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {['Internship Guidance', 'Project Mentoring', 'Resume Review', 'Research', 'Mock Interviews', 'Career Advice'].map((topic) => {
                    const currentList = Array.isArray(data.availability.topics)
                      ? data.availability.topics
                      : String(data.availability.topics || '').split(',').map((s) => s.trim()).filter(Boolean);
                    const active = currentList.some((t) => t.toLowerCase() === topic.toLowerCase());
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => {
                          const nextList = active
                            ? currentList.filter((t) => t.toLowerCase() !== topic.toLowerCase())
                            : [...currentList, topic];
                          setData((current) => ({ ...current, availability: { ...current.availability, topics: nextList } }));
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition-all ${
                          active
                            ? 'bg-[#387E89] text-white border-[#387E89] shadow-[0_2px_8px_rgba(56,126,137,0.25)]'
                            : 'bg-white dark:bg-slate-800 text-[#4B6165] dark:text-slate-300 border-[#DCE5E1] dark:border-slate-700 hover:border-[#387E89] hover:bg-[#F4FAF9]'
                        }`}
                      >
                        {active ? `✓ ${topic}` : `+ ${topic}`}
                      </button>
                    );
                  })}
                </div>
                <input
                  value={Array.isArray(data.availability.topics) ? data.availability.topics.join(', ') : data.availability.topics}
                  onChange={(e) => setData((current) => ({ ...current, availability: { ...current.availability, topics: e.target.value } }))}
                  placeholder="Or type custom topics (comma-separated)"
                  className={fieldClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { key: 'weeklyLimit', label: 'Weekly Limit', min: 1, max: 20, fallback: 3 },
                  { key: 'dailyLimit', label: 'Daily Limit', min: 1, max: 10, fallback: 2 },
                ].map((cfg) => {
                  const val = Number(data.availability[cfg.key] ?? cfg.fallback);
                  const setVal = (next) => {
                    const clamped = Math.max(cfg.min, Math.min(cfg.max, next));
                    setData((current) => ({ ...current, availability: { ...current.availability, [cfg.key]: clamped } }));
                  };
                  return (
                    <div key={cfg.key} className="rounded-xl bg-white dark:bg-slate-800/80 border border-[#DCE5E1] dark:border-slate-700 p-2.5">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">{cfg.label}</p>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setVal(val - 1)}
                          disabled={val <= cfg.min}
                          aria-label={`Decrease ${cfg.label}`}
                          className="h-7 w-7 rounded-lg bg-[#F4FAF9] dark:bg-slate-700 text-[#2D6D76] dark:text-[#8DD7CF] font-bold text-sm hover:bg-[#E0F0ED] disabled:opacity-40 transition-colors"
                        >
                          −
                        </button>
                        <span className="text-sm font-black tabular-nums text-[#26363A] dark:text-white">{val}</span>
                        <button
                          type="button"
                          onClick={() => setVal(val + 1)}
                          disabled={val >= cfg.max}
                          aria-label={`Increase ${cfg.label}`}
                          className="h-7 w-7 rounded-lg bg-[#F4FAF9] dark:bg-slate-700 text-[#2D6D76] dark:text-[#8DD7CF] font-bold text-sm hover:bg-[#E0F0ED] disabled:opacity-40 transition-colors"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-800/80 border border-[#DCEAE7] dark:border-slate-700 px-3.5 py-2.5 shadow-sm">
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(data.availability.isOpen)}
                  onClick={() => setData((current) => ({ ...current, availability: { ...current.availability, isOpen: !current.availability.isOpen } }))}
                  className="inline-flex items-center gap-2.5 text-left"
                >
                  <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${data.availability.isOpen ? 'bg-[#387E89]' : 'bg-slate-300 dark:bg-slate-600'}`}>
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${data.availability.isOpen ? 'translate-x-4 ml-0.5' : 'translate-x-0.5'}`} />
                  </span>
                  <span className="text-xs font-bold text-[#26363A] dark:text-white">
                    {data.availability.isOpen ? 'Open for mentoring' : 'Mentoring paused'}
                  </span>
                </button>
                <button type="submit" disabled={saving === 'availability'} className={`${buttonClass} shadow-[0_4px_12px_rgba(56,126,137,0.22)]`}>
                  Save Availability
                </button>
              </div>
            </form>
          </div>
        </GlassPanel>
      )}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2 animate-contentReveal">
          {[0, 1].map((col) => (
            <div key={col} className="rounded-2xl border border-[#E5EAE7] bg-white p-4 space-y-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <div className="h-4 w-36 rounded-full msgi-shimmer" />
                <div className="h-5 w-8 rounded-full msgi-shimmer" />
              </div>
              <div className="flex items-center gap-3 pt-1">
                <div className="w-10 h-10 rounded-xl msgi-shimmer flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-44 rounded-full msgi-shimmer" />
                  <div className="h-3 w-full rounded-full msgi-shimmer" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`grid gap-4 ${embedded ? 'grid-cols-1' : 'lg:grid-cols-2'} items-start animate-contentReveal`}>
          {(!embedded || modalTab === 'funding') && (
          <div className="space-y-4">
            {role === 'student' && (
              <GlassPanel padding="p-0 overflow-hidden shadow-[0_6px_22px_rgba(38,54,58,0.05)]" className="bg-gradient-to-br from-[#F2FAF8] via-white to-[#F7F8F5] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border border-[#CFE2DE] dark:border-slate-700">
                <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
                <div className="p-3.5 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                      <Coins className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#26363A] dark:text-white leading-tight truncate">
                        Project &amp; Fee Funding
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Faculty-verified alumni support
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setAidStep(1); setAidModalOpen(true); }}
                    className={`${buttonClass} flex-shrink-0 whitespace-nowrap shadow-[0_4px_12px_rgba(56,126,137,0.22)]`}
                  >
                    <Plus className="h-3.5 w-3.5" /> Request
                  </button>
                </div>
              </GlassPanel>
            )}

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#26363A] dark:text-white flex items-center gap-2">
                <Coins className="h-4 w-4 text-[#387E89]" />
                <span>
                  {role === 'faculty'
                    ? 'Student Funding & Fee Verification Queue'
                    : role === 'alumni'
                      ? 'Faculty-Verified Student Funding Requests'
                      : 'Funding & Fee Support Requests'}
                </span>
                <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-[#8DD7CF]">
                  {data.aid.length}
                </span>
              </h3>
            </div>

            {data.aid.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F5] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                  <Coins className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#26363A] dark:text-white">
                    {role === 'alumni' ? 'No verified funding requests yet' : 'No funding requests in queue'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {role === 'student'
                      ? 'Submit a project or fee support request above and choose a faculty verifier.'
                      : role === 'faculty'
                        ? 'Student funding and fee requests from your department or assigned to you will appear here.'
                        : 'Faculty-verified student funding and fee requests will appear here for sponsorship.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {data.aid.map((reqItem) => {
                  const pct = Math.min(100, Math.round(((reqItem.committedAmount || 0) / Math.max(1, reqItem.amountNeeded)) * 100));
                  const pledgeForm = pledgeForms[reqItem._id] || { kind: 'cash', amount: reqItem.remainingAmount || reqItem.amountNeeded, message: '' };
                  const selectedAidSignals = feedbackSelections[`aid-${reqItem._id}`] || [];
                  const isClosed = reqItem.status === 'closed';
                  const isVerified = reqItem.status === 'verified';
                  const hasPledges = (reqItem.committedAmount || 0) > 0 || (reqItem.pledgeCount || 0) > 0;
                  const isFullyFunded = !!reqItem.isFullyPledged || pct >= 100;
                  const statusTone = isVerified
                    ? 'bg-[#EAF6F4] text-[#2D6D76] border-[#BBE2DC] dark:bg-[#387E89]/20 dark:text-[#8DD7CF] dark:border-[#387E89]/40'
                    : isClosed
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50'
                      : 'bg-[#FFF5EE] text-[#B85B38] border-[#F6D3C3] dark:bg-[#E88B6B]/15 dark:text-[#F5B096] dark:border-[#E88B6B]/30';
                  const statusLabel = isClosed
                    ? 'Closed by Faculty'
                    : isFullyFunded
                      ? 'Fully Pledged'
                      : isVerified
                        ? 'Faculty Verified · Open to Alumni'
                        : 'Awaiting Faculty Verification';

                  const stepperSteps = [
                    { key: 'submitted', label: 'Submitted', done: true, active: false },
                    {
                      key: 'review',
                      label: isClosed ? 'Declined' : 'Faculty Review',
                      done: isVerified,
                      active: !isVerified && !isClosed,
                      closed: isClosed,
                    },
                    {
                      key: 'open',
                      label: 'Alumni Open',
                      done: isVerified && hasPledges,
                      active: isVerified && !hasPledges,
                    },
                    {
                      key: 'funded',
                      label: isFullyFunded ? 'Funded' : 'Pledging',
                      done: isFullyFunded,
                      active: isVerified && hasPledges && !isFullyFunded,
                    },
                  ];

                  return (
                    <button
                      key={reqItem._id}
                      type="button"
                      onClick={() => setSelectedAidId(reqItem._id)}
                      className={`${panelClass} w-full text-left relative overflow-hidden pt-4 shadow-[0_6px_22px_rgba(38,54,58,0.05)] border-[#DCEAE6] dark:border-slate-700/80 hover:border-[#387E89]/60 hover:shadow-[0_10px_26px_rgba(56,126,137,0.12)] transition-all group`}
                    >
                      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#E88B6B]" />
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#EAF3F2] dark:bg-[#387E89]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2D6D76] dark:text-[#8DD7CF]">
                              {reqItem.category.replace('-', ' ')}
                            </span>
                            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusTone}`}>
                              {!isClosed && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isVerified ? 'bg-[#387E89] animate-pulse' : 'bg-[#E88B6B] animate-pulse'
                                  }`}
                                />
                              )}
                              {statusLabel}
                            </span>
                            {reqItem.assignedFacultyId && String(reqItem.assignedFacultyId._id || reqItem.assignedFacultyId) === String(userId) && (
                              <span className="rounded-full bg-[#387E89] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                Assigned to you
                              </span>
                            )}
                          </div>
                          <h4 className="mt-2 text-[15px] font-extrabold tracking-tight text-[#26363A] dark:text-white truncate">
                            {reqItem.title}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {reqItem.studentId?.name || 'Student'} · {reqItem.department}{reqItem.batch ? ` · Batch ${reqItem.batch}` : ''}
                            {reqItem.timeline ? ` · ${reqItem.timeline}` : ''}
                          </p>
                        </div>
                        <div className="w-full sm:w-auto flex sm:block items-center justify-between gap-2 rounded-2xl bg-gradient-to-br from-[#F4FAF9] to-[#FFF7F3] dark:from-slate-800/90 dark:to-slate-800/70 border border-[#DCEAE7] dark:border-slate-700 px-3 py-1.5 sm:text-right">
                          <p className="text-sm font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                            ₹{Number(reqItem.amountNeeded || 0).toLocaleString('en-IN')}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            ₹{Number(reqItem.committedAmount || 0).toLocaleString('en-IN')} pledged · {pct}%
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EEEC] dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#387E89] via-[#66C7C0] to-[#E88B6B] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-slate-500 dark:text-slate-400">
                          {reqItem.verifiedBy
                            ? `Verified by ${reqItem.verifiedBy.name}`
                            : reqItem.myPledge
                              ? 'You pledged support'
                              : `${reqItem.pledgeCount || 0} ${reqItem.pledgeCount === 1 ? 'sponsor' : 'sponsors'}`}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#2D6D76] dark:text-[#8DD7CF] flex-shrink-0 group-hover:translate-x-0.5 transition-transform">
                          {role === 'faculty' && reqItem.status === 'pending'
                            ? 'Review & Verify'
                            : role === 'alumni' && !reqItem.myPledge && !reqItem.isFullyPledged
                              ? 'Sponsor / Chat'
                              : 'View Details'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {(!embedded || modalTab === 'projects') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#26363A] dark:text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-[#387E89]" />
                <span>
                  {role === 'student'
                    ? 'My Endorsement & Guidance Requests'
                    : 'Endorsement & Guidance Queue'}
                </span>
                <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-[#8DD7CF]">
                  {data.endorsements.length}
                </span>
              </h3>
            </div>

            {data.endorsements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F4F1] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                  <MessageSquare className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#26363A] dark:text-white">
                    {role === 'student' ? 'No endorsement requests yet' : 'All caught up on endorsements'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {role === 'student'
                      ? 'Use the form above to request guidance and endorsement from a department faculty member or any alumni mentor.'
                      : 'When students choose you for event, competition, or project endorsement, their requests appear here so you can initiate chat, guide, and endorse them.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {data.endorsements.map((reqItem) => {
                  const isMentor = role === 'faculty' || role === 'alumni';
                  const person = isMentor ? reqItem.studentId : reqItem.mentorId;
                  const selectedSignals = feedbackSelections[reqItem._id] || [];
                  const isFeaturedAid = reqItem.status === 'verified' || (role === 'faculty' && reqItem.status === 'pending');

                  return (
                    <article key={reqItem._id} className={`${panelClass} ${isFeaturedAid ? 'relative overflow-hidden pt-5 shadow-[0_6px_22px_rgba(38,54,58,0.05)]' : ''}`}>
                      {isFeaturedAid && (
                        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#EAF3F2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#2F6A73]">
                              {reqItem.category}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                reqItem.status === 'endorsed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : reqItem.status === 'in_review'
                                    ? 'bg-sky-50 text-sky-700'
                                    : reqItem.status === 'declined'
                                      ? 'bg-rose-50 text-rose-600'
                                      : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {reqItem.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="mt-1.5 font-bold text-sm text-[#26363A] dark:text-white">
                            {reqItem.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {isMentor ? 'From: ' : 'Mentor: '}
                            <span className="font-semibold text-[#26363A] dark:text-slate-200">
                              {person?.name || 'Member'}
                            </span>
                            {person?.department ? ` · ${person.department}` : ''}
                            {person?.batch ? ` · Batch ${person.batch}` : ''}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
                        {reqItem.description}
                      </p>

                      {reqItem.guidanceNote && (
                        <div className="mt-2.5 rounded-xl bg-[#F3F8F7] border border-[#DCE5E1] px-3 py-2 text-xs text-[#26363A]">
                          <span className="font-bold text-[#2F6A73]">Mentor note: </span>
                          {reqItem.guidanceNote}
                        </div>
                      )}

                      {isMentor && (
                        <div className="mt-3 space-y-2 border-t border-[#E5EAE7] pt-3 dark:border-slate-700">
                          {reqItem.status !== 'endorsed' && reqItem.status !== 'declined' && (
                            <input
                              value={reviewNotes[reqItem._id] || ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [reqItem._id]: e.target.value }))
                              }
                              placeholder="Add guidance or endorsement note (optional)..."
                              className={fieldClass}
                            />
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={saving === `endorse-chat-${reqItem._id}`}
                              onClick={() => initiateEndorsementChat(reqItem)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#387E89] bg-white px-3 py-1.5 text-xs font-bold text-[#2F6A73] hover:bg-[#EAF3F2] transition-colors"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              {reqItem.conversationId ? 'Continue Chat' : 'Initiate Chat & Guide'}
                            </button>
                            {reqItem.status !== 'endorsed' && reqItem.status !== 'declined' && (
                              <>
                                <button
                                  type="button"
                                  disabled={saving === `endorse-review-${reqItem._id}`}
                                  onClick={() => reviewEndorsement(reqItem._id, 'endorse')}
                                  className={buttonClass}
                                >
                                  <BadgeCheck className="h-3.5 w-3.5" /> Endorse Student
                                </button>
                                <button
                                  type="button"
                                  disabled={saving === `endorse-review-${reqItem._id}`}
                                  onClick={() => reviewEndorsement(reqItem._id, 'decline')}
                                  className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                                >
                                  Decline
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {role === 'student' && (
                        <div className="mt-3 space-y-2 border-t border-[#E5EAE7] pt-3 dark:border-slate-700">
                          {reqItem.conversationId && (
                            <button
                              type="button"
                              onClick={() => navigate(`/messages/${reqItem.conversationId}`)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#387E89] bg-white px-3 py-1.5 text-xs font-bold text-[#2F6A73] hover:bg-[#EAF3F2] transition-colors"
                            >
                              <MessageSquare className="h-3.5 w-3.5" /> Open Guidance Chat
                            </button>
                          )}

                          {['in_review', 'endorsed'].includes(reqItem.status) && !reqItem.feedbackSubmittedAt && (
                            <div className="rounded-xl bg-[#F7F9F8] border border-[#DCE5E1] p-2.5 space-y-2">
                              <p className="text-[11px] font-semibold text-[#26363A]">
                                How was this guidance? (Private signal — helps surface helpful mentors, no public rating shown)
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {['Very Helpful', 'Clear Guidance', 'Fast Response', 'Great Mentor'].map((sig) => {
                                  const active = selectedSignals.includes(sig);
                                  return (
                                    <button
                                      key={sig}
                                      type="button"
                                      onClick={() => toggleFeedbackSignal(reqItem._id, sig)}
                                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold border transition-colors ${
                                        active
                                          ? 'bg-[#387E89] text-white border-[#387E89]'
                                          : 'bg-white text-[#4B6165] border-[#DCE5E1] hover:border-[#387E89]'
                                      }`}
                                    >
                                      {sig}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  value={feedbackNotes[reqItem._id] || ''}
                                  onChange={(e) =>
                                    setFeedbackNotes((prev) => ({ ...prev, [reqItem._id]: e.target.value }))
                                  }
                                  placeholder="Optional appreciation note..."
                                  className={`${fieldClass} py-1.5 text-xs`}
                                />
                                <button
                                  type="button"
                                  disabled={saving === `endorse-feedback-${reqItem._id}`}
                                  onClick={() => submitEndorsementFeedback(reqItem._id)}
                                  className={`${buttonClass} py-1.5 whitespace-nowrap`}
                                >
                                  Send
                                </button>
                              </div>
                            </div>
                          )}

                          {reqItem.feedbackSubmittedAt && (
                            <p className="text-[11px] font-medium text-emerald-700">
                              Feedback recorded — thank you for helping improve mentor recommendations.
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {(!embedded || modalTab === 'projects') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#26363A] dark:text-white flex items-center gap-2">
                <BriefcaseBusiness className="h-4 w-4 text-[#387E89]" />
                <span>
                  {role === 'student'
                    ? 'Department & Campus Projects'
                    : role === 'faculty'
                      ? 'Department & Campus Projects'
                      : 'Job & Referral Applications'}
                </span>
                <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-[#8DD7CF]">
                  {role === 'alumni' ? data.applications.length : data.openings.length}
                </span>
              </h3>
              {role === 'student' && (
                <button type="button" onClick={() => navigate('/connections?role=alumni')} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2D6D76] dark:text-[#8DD7CF] whitespace-nowrap flex-shrink-0">
                  Alumni network <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
            {role === 'student' && data.openings.map((opening) => {
              const typeLabel = opening.openingType === 'research-lab'
                ? 'Department Research'
                : opening.openingType === 'capstone'
                  ? 'Capstone Project'
                  : 'Campus Project';
              const interestStatus = opening.myInterest?.status;
              return (
                <article key={opening._id} className={`${panelClass} relative overflow-hidden pt-5 shadow-[0_6px_20px_rgba(38,54,58,0.05)]`}>
                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span className="rounded-full bg-[#EAF3F2] px-2.5 py-0.5 text-[10px] font-bold text-[#2D6D76]">
                          {typeLabel}
                        </span>
                        {opening.department && (
                          <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
                            {opening.department}
                          </span>
                        )}
                        {interestStatus && (
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            interestStatus === 'shortlisted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : interestStatus === 'declined'
                                ? 'bg-rose-50 text-rose-600 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {interestStatus === 'shortlisted'
                              ? 'Shortlisted by Faculty'
                              : interestStatus === 'declined'
                                ? 'Not Selected'
                                : 'Interest Sent · Pending Review'}
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-sm text-[#26363A] dark:text-white leading-snug">{opening.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{opening.facultyId?.name || 'Faculty'}</span>
                        <span className={`inline-flex items-center text-[9px] font-bold border px-2 py-0.5 rounded-full ${getRoleColor('faculty')}`}>
                          {getRoleLabel('faculty')}
                        </span>
                        {opening.interestCount > 0 && <span>· {opening.interestCount} interested</span>}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-5 text-slate-600 dark:text-slate-300">{opening.description}</p>
                  {opening.requiredSkills?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {opening.requiredSkills.map((skill) => (
                        <span key={skill} className="rounded-full bg-[#F7F8F5] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E5EAE7] pt-3 dark:border-slate-800">
                    <MsgiSwipeButton
                      onConfirm={() =>
                        runAction(
                          `interest-${opening._id}`,
                          () => apiClient.post(`/api/campus/openings/${opening._id}/interest`, {}),
                          'Interest sent! Faculty has been notified and can shortlist or message you.'
                        )
                      }
                      label="Slide if Interested"
                      confirmLabel="Release to Send Interest"
                      loadingLabel="Sending…"
                      completedLabel={interestStatus === 'shortlisted' ? 'Shortlisted' : 'Interest Sent'}
                      loading={saving === `interest-${opening._id}`}
                      completed={Boolean(opening.myInterest)}
                      icon={Users}
                      variant="project"
                    />
                    {opening.facultyId?._id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/messages?user=${encodeURIComponent(opening.facultyId._id)}`)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#387E89] bg-white px-3 py-2 text-xs font-bold text-[#2F6A73] hover:bg-[#EAF3F2] transition-colors"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Message Faculty
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            {role === 'faculty' && data.openings.map((opening) => (
              <article key={opening._id} className={panelClass}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-[#26363A] dark:text-white">{opening.title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{opening.openingType} · {(opening.targetBatches || []).join(', ') || 'All batches'} · {opening.interestCount} interested</p>
                  </div>
                  <button type="button" onClick={() => loadApplicants(opening._id)} className="text-[10px] font-bold text-[#2D6D76] dark:text-[#8DD7CF]">View applicants</button>
                </div>
                {applicantOpening === opening._id && (
                  <div className="mt-3 space-y-2 border-t border-[#E5EAE7] pt-3 dark:border-slate-700">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input value={applicantFilters.department} onChange={(e) => setApplicantFilters((current) => ({ ...current, department: e.target.value }))} placeholder="Filter department" className={fieldClass} />
                      <input value={applicantFilters.batch} onChange={(e) => setApplicantFilters((current) => ({ ...current, batch: e.target.value }))} placeholder="Filter batch" className={fieldClass} />
                      <input value={applicantFilters.skill} onChange={(e) => setApplicantFilters((current) => ({ ...current, skill: e.target.value }))} placeholder="Filter skill" className={fieldClass} />
                    </div>
                    <button type="button" onClick={() => loadApplicants(opening._id)} className="text-[10px] font-bold text-[#2D6D76]">Apply filters</button>
                    {saving === `applicants-${opening._id}` && <p className="text-xs text-slate-500">Loading applicants…</p>}
                    {applicants.map((interest) => {
                      const student = interest.studentId;
                      if (!student) return null;
                      return (
                        <div key={interest._id} className="rounded-xl bg-[#F7F8F5] p-3 dark:bg-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#26363A] dark:text-white">{student.name}</p>
                              <p className="text-[10px] text-slate-500">{student.department} · Batch {student.batch || '—'} · {(student.skills || []).join(', ')}</p>
                            </div>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => navigate(`/messages?user=${encodeURIComponent(student._id)}`)} className="rounded-lg border border-[#D7E4E1] px-2 py-1 text-[10px] font-bold text-[#2D6D76]">Message</button>
                              <button type="button" disabled={interest.status === 'shortlisted'} onClick={() => setOpeningInterestStatus(opening._id, student._id, 'shortlisted')} className="rounded-lg bg-[#387E89] px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50">{interest.status === 'shortlisted' ? 'Shortlisted' : 'Shortlist'}</button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {!saving.startsWith('applicants-') && applicants.length === 0 && <p className="text-xs text-slate-500">No applicants match these filters.</p>}
                  </div>
                )}
              </article>
            ))}
            {(role === 'student' && data.openings.length === 0 && data.endorsements.length === 0)
              || (role === 'faculty' && data.openings.length === 0 && data.endorsements.length === 0)
              || (role === 'alumni' && data.applications.length === 0 && data.endorsements.length === 0) ? (
                <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F5] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                    <BriefcaseBusiness className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#26363A] dark:text-white">
                      {role === 'faculty'
                        ? 'No department or campus projects yet'
                        : role === 'alumni'
                          ? 'No job or referral applications yet'
                          : 'No department or campus projects yet'}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {role === 'faculty'
                        ? 'Publish a Department or Campus Project opening to review student applicants here.'
                        : role === 'alumni'
                          ? 'Students who apply to your Launchpad job or internship referral posts will appear here so you can chat and mark them referred.'
                          : 'Set up your project above or explore open department and campus projects here.'}
                    </p>
                  </div>
                </div>
              ) : null}
          </div>
          )}

          {(!embedded || modalTab === 'mentorship') && (
          <div className="space-y-4">
            {role === 'student' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#26363A] dark:text-white flex items-center gap-2">
                    <Handshake className="h-4 w-4 text-[#387E89]" />
                    <span>Book Faculty &amp; Alumni Mentorship</span>
                    <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-[#8DD7CF]">
                      {data.mentors.length}
                    </span>
                  </h3>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'faculty', label: 'Faculty' },
                      { id: 'alumni', label: 'Alumni' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMentorRoleTab(opt.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          mentorRoleTab === opt.id
                            ? 'bg-[#387E89] text-white'
                            : 'bg-[#F3F7F5] text-[#4B6165] hover:bg-[#E5EAE7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {data.mentors.filter((m) => mentorRoleTab === 'all' || (m.mentorRole || m.alumniId?.role) === mentorRoleTab).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F5] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                      <Handshake className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#26363A] dark:text-white">No mentors with open slots right now</p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Faculty and alumni mentors who open weekly/daily slots will appear here for internship, project, and resume mentoring.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.mentors
                      .filter((m) => mentorRoleTab === 'all' || (m.mentorRole || m.alumniId?.role) === mentorRoleTab)
                      .map((mentor) => {
                        const mentorUser = mentor.alumniId;
                        if (!mentorUser) return null;
                        const mRole = mentor.mentorRole || mentorUser.role || 'alumni';
                        const topicSuggestions = mentor.topics?.length
                          ? mentor.topics
                          : ['Internship Guidance', 'Project Mentoring', 'Resume Review', 'Research'];
                        return (
                          <article key={mentorUser._id} className={`${panelClass} relative overflow-hidden pt-5 shadow-[0_6px_20px_rgba(38,54,58,0.04)]`}>
                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-bold text-sm text-[#26363A] dark:text-white truncate">{mentorUser.name}</p>
                                  <span className={`inline-flex items-center gap-1 text-[10px] font-bold border px-2.5 py-0.5 rounded-full flex-shrink-0 ${getRoleColor(mRole)}`}>
                                    {getRoleLabel(mRole)}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                                  {mRole === 'faculty'
                                    ? [mentorUser.designation || 'Faculty', mentorUser.department].filter(Boolean).join(' · ')
                                    : [mentorUser.profession || 'Alumni Mentor', mentorUser.company].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!mentorshipTopics[mentorUser._id] && topicSuggestions[0]) {
                                    setMentorshipTopics((current) => ({ ...current, [mentorUser._id]: topicSuggestions[0] }));
                                  }
                                  setBookingStep(1);
                                  setBookingMentor(mentor);
                                }}
                                className={`${buttonClass} flex-shrink-0 whitespace-nowrap shadow-[0_4px_12px_rgba(56,126,137,0.22)]`}
                              >
                                <MessageSquare className="h-3.5 w-3.5" /> Book &amp; Chat
                              </button>
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1.5">
                                {topicSuggestions.slice(0, 4).map((t) => (
                                  <button
                                    key={t}
                                    type="button"
                                    onClick={() => {
                                      setMentorshipTopics((current) => ({ ...current, [mentorUser._id]: t }));
                                      setBookingStep(1);
                                      setBookingMentor(mentor);
                                    }}
                                    className="rounded-full bg-[#F7F8F5] dark:bg-slate-800 border border-[#DCE5E1] dark:border-slate-700 px-2.5 py-0.5 text-[10px] font-bold text-[#4B6165] dark:text-slate-300 hover:border-[#387E89] hover:text-[#2D6D76] transition-colors"
                                  >
                                    {t}
                                  </button>
                                ))}
                              </div>
                              <span className="rounded-full bg-[#EAF3F2] px-2.5 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums">
                                {mentor.remainingSlots} wk · {mentor.remainingToday ?? mentor.dailyLimit ?? 2} today
                              </span>
                            </div>
                          </article>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {role === 'student' ? 'My Mentorship Sessions' : 'Incoming Mentorship Requests'}
              </h4>
              {data.mentorshipRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F5] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                    <Handshake className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#26363A] dark:text-white">
                      {role === 'student' ? 'No mentorship sessions booked yet' : 'No mentorship requests yet'}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {role === 'student'
                        ? 'Your requested faculty & alumni mentoring sessions will appear here.'
                        : 'Turn on "Open for mentoring" above so students can book your weekly/daily slots and start a chat.'}
                    </p>
                  </div>
                </div>
              ) : (
                data.mentorshipRequests.map((request) => {
                  const selectedMentorSignals = feedbackSelections[`mentor-${request._id}`] || [];
                  return (
                    <article key={request._id} className={panelClass}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#26363A] dark:text-white">
                            {role === 'student'
                              ? `${request.topic}`
                              : `${request.studentId?.name || 'Student'} · ${request.topic}`}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {role === 'student'
                              ? `${request.alumniId?.name || 'Mentor'} (${request.alumniId?.role || 'mentor'}) · ${request.status}`
                              : `${request.studentId?.department || 'Dept'} · Batch ${request.studentId?.batch || '—'} · ${request.status}`}
                          </p>
                        </div>
                      </div>
                      {request.projectDetails && (
                        <p className="mt-2 rounded-xl bg-[#F7F8F5] dark:bg-slate-800/70 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-bold text-[#2D6D76]">Project / Team:</span> {request.projectDetails}
                        </p>
                      )}
                      {request.message && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{request.message}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => navigate(`/messages/${request.conversationId}`)} className={buttonClass}>
                          <MessageSquare className="h-3.5 w-3.5" /> Open Chat
                        </button>
                        {['alumni', 'faculty'].includes(role) && request.status === 'requested' && (
                          <>
                            <button type="button" onClick={() => updateMentorship(request._id, 'complete')} className="rounded-xl border border-[#D7E4E1] px-3 py-2 text-xs font-bold text-[#2D6D76]">Mark Complete</button>
                            <button type="button" onClick={() => updateMentorship(request._id, 'decline')} className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600">Decline</button>
                          </>
                        )}
                      </div>

                      {!request.feedbackSubmittedAt && request.status !== 'declined' && (
                        <div className="mt-3 rounded-xl bg-[#F7F9F8] dark:bg-slate-800/70 border border-[#DCE5E1] dark:border-slate-700 p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-[#26363A] dark:text-slate-200">
                            Post-chat feedback ({role === 'student' ? 'Rate Faculty / Alumni mentoring' : 'Session note / feedback'})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {['Very Helpful', 'Great Project Advice', 'Actionable Resume Tips', 'Fast Response'].map((sig) => {
                              const active = selectedMentorSignals.includes(sig);
                              return (
                                <button
                                  key={sig}
                                  type="button"
                                  onClick={() => toggleFeedbackSignal(`mentor-${request._id}`, sig)}
                                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold border transition-colors ${
                                    active ? 'bg-[#387E89] text-white border-[#387E89]' : 'bg-white text-[#4B6165] border-[#DCE5E1]'
                                  }`}
                                >
                                  {sig}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex gap-2">
                            <input
                              value={feedbackNotes[`mentor-${request._id}`] || ''}
                              onChange={(e) => setFeedbackNotes((prev) => ({ ...prev, [`mentor-${request._id}`]: e.target.value }))}
                              placeholder="Share feedback after your mentoring chat..."
                              className={`${fieldClass} py-1.5 text-xs`}
                            />
                            <button
                              type="button"
                              disabled={saving === `mentor-feedback-${request._id}`}
                              onClick={() => submitMentorshipFeedback(request._id)}
                              className={`${buttonClass} py-1.5 whitespace-nowrap`}
                            >
                              Send
                            </button>
                          </div>
                        </div>
                      )}
                      {request.feedbackSubmittedAt && (
                        <p className="mt-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          Feedback recorded{request.feedbackNote ? `: "${request.feedbackNote}"` : '.'}
                        </p>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>
          )}
        </div>
      )}

      {role === 'faculty' && !embedded && (
        <GlassPanel padding="p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#387E89]" />
              <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">Faculty can endorse a student’s listed skills from their Community profile. Endorsements are limited to your department.</p>
            </div>
            <button type="button" onClick={() => navigate('/connections?role=student')} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#2D6D76] dark:text-[#8DD7CF]">
              Find students <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </GlassPanel>
      )}

      {role === 'alumni' && !embedded && (
        <GlassPanel padding="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#387E89]" />
              <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">Sponsored requests are verified by department faculty. Pledges and offers open a shared chat with the student and endorsing faculty; no money is handled in MSGI ONE.</p>
            </div>
            <button type="button" onClick={() => navigate(`/connections?role=alumni${user?.location?.city ? `&city=${encodeURIComponent(user.location.city)}` : ''}`)} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#2D6D76] dark:text-[#8DD7CF]">
              Alumni city chapter <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </GlassPanel>
      )}
    </div>
  );

  const activeAidItem = (data.aid || []).find((item) => item._id === selectedAidId) || null;
  const aidDetailModal = activeAidItem && (() => {
    const reqItem = activeAidItem;
    const pct = Math.min(100, Math.round(((reqItem.committedAmount || 0) / Math.max(1, reqItem.amountNeeded)) * 100));
    const pledgeForm = pledgeForms[reqItem._id] || { kind: 'cash', amount: reqItem.remainingAmount || reqItem.amountNeeded, message: '' };
    const selectedAidSignals = feedbackSelections[`aid-${reqItem._id}`] || [];
    const isClosed = reqItem.status === 'closed';
    const isVerified = reqItem.status === 'verified';
    const hasPledges = (reqItem.committedAmount || 0) > 0 || (reqItem.pledgeCount || 0) > 0;
    const isFullyFunded = !!reqItem.isFullyPledged || pct >= 100;
    const statusTone = isVerified
      ? 'bg-[#EAF6F4] text-[#2D6D76] border-[#BBE2DC] dark:bg-[#387E89]/20 dark:text-[#8DD7CF] dark:border-[#387E89]/40'
      : isClosed
        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50'
        : 'bg-[#FFF5EE] text-[#B85B38] border-[#F6D3C3] dark:bg-[#E88B6B]/15 dark:text-[#F5B096] dark:border-[#E88B6B]/30';
    const statusLabel = isClosed
      ? 'Closed by Faculty'
      : isFullyFunded
        ? 'Fully Pledged'
        : isVerified
          ? 'Faculty Verified · Open to Alumni'
          : 'Awaiting Faculty Verification';

    const stepperSteps = [
      { key: 'submitted', label: 'Submitted', done: true, active: false },
      {
        key: 'review',
        label: isClosed ? 'Declined' : 'Faculty Review',
        done: isVerified,
        active: !isVerified && !isClosed,
        closed: isClosed,
      },
      {
        key: 'open',
        label: 'Alumni Open',
        done: isVerified && hasPledges,
        active: isVerified && !hasPledges,
      },
      {
        key: 'funded',
        label: isFullyFunded ? 'Funded' : 'Pledging',
        done: isFullyFunded,
        active: isVerified && hasPledges && !isFullyFunded,
      },
    ];

    return createPortal(
      <div
        className="fixed inset-0 z-[128] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        onClick={() => setSelectedAidId(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="aid-detail-modal-title"
          className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
        >
          <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#E88B6B]" />
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[#EAF3F2] dark:bg-[#387E89]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2D6D76] dark:text-[#8DD7CF]">
                  {reqItem.category.replace('-', ' ')}
                </span>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusTone}`}>
                  {!isClosed && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isVerified ? 'bg-[#387E89] animate-pulse' : 'bg-[#E88B6B] animate-pulse'}`} />
                  )}
                  {statusLabel}
                </span>
              </div>
              <h2 id="aid-detail-modal-title" className="mt-1.5 text-base font-extrabold tracking-tight text-[#26363A] dark:text-white leading-snug">
                {reqItem.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {reqItem.studentId?.name || 'Student'} · {reqItem.department}{reqItem.batch ? ` · Batch ${reqItem.batch}` : ''}
                {reqItem.timeline ? ` · Timeline: ${reqItem.timeline}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAidId(null)}
              aria-label="Close funding details"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-gradient-to-br from-[#F4FAF9] to-[#FFF7F3] dark:from-slate-800/90 dark:to-slate-800/70 border border-[#DCEAE7] dark:border-slate-700 px-4 py-2.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Requested Amount</p>
                <p className="text-lg font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                  ₹{Number(reqItem.amountNeeded || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold text-[#26363A] dark:text-white tabular-nums">
                  ₹{Number(reqItem.committedAmount || 0).toLocaleString('en-IN')} pledged ({pct}%)
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  ₹{Number(reqItem.remainingAmount ?? Math.max(0, (reqItem.amountNeeded || 0) - (reqItem.committedAmount || 0))).toLocaleString('en-IN')} remaining
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FBFA] dark:bg-slate-800/60 border border-[#E5EEEC] dark:border-slate-700/80 px-3.5 py-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {stepperSteps.map((step) => (
                  <div key={step.key} className="flex flex-col items-center text-center">
                    <div
                      className={`w-full h-1.5 rounded-full mb-1.5 transition-all ${
                        step.closed
                          ? 'bg-rose-400'
                          : step.done
                            ? 'bg-gradient-to-r from-[#387E89] to-[#66C7C0]'
                            : step.active
                              ? 'bg-gradient-to-r from-[#E88B6B] to-[#F1A78C]'
                              : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                    <span
                      className={`text-[9.5px] leading-tight font-bold ${
                        step.closed
                          ? 'text-rose-600 dark:text-rose-400'
                          : step.done
                            ? 'text-[#2D6D76] dark:text-[#8DD7CF]'
                            : step.active
                              ? 'text-[#C86643] dark:text-[#F5B096]'
                              : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EEEC] dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#387E89] via-[#66C7C0] to-[#E88B6B] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FBFA] dark:bg-slate-800/50 border border-[#E5EEEC] dark:border-slate-700/70 p-3 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#387E89]">Purpose &amp; Breakdown</p>
              <p className="text-xs font-bold text-[#26363A] dark:text-slate-100">{reqItem.purpose}</p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">{reqItem.description}</p>
            </div>

            {reqItem.eligibilityCriteria && (
              <div className="rounded-xl bg-[#F7F8F5] dark:bg-slate-800/70 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-bold text-[#2D6D76] dark:text-[#8DD7CF]">Eligibility &amp; Criteria: </span>
                {reqItem.eligibilityCriteria}
              </div>
            )}
            {reqItem.teamMembers && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-bold">Team:</span> {reqItem.teamMembers}
              </p>
            )}
            {Array.isArray(reqItem.attachments) && reqItem.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {reqItem.attachments.map((att, idx) =>
                  att.type === 'image' && att.url ? (
                    <a
                      key={idx}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative block w-16 h-16 rounded-xl overflow-hidden border border-[#DCEAE7] dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                      title={att.fileName || 'Supporting image'}
                    >
                      <img src={att.url} alt={att.fileName || 'Proof'} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                    </a>
                  ) : att.url ? (
                    <a
                      key={idx}
                      href={att.url}
                      download={att.fileName || 'supporting-document'}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEAE7] dark:border-slate-700 bg-[#F8FBFA] dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6D76] dark:text-[#8DD7CF] hover:bg-[#EAF3F2]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span className="max-w-[140px] truncate">{att.fileName || 'Document'}</span>
                    </a>
                  ) : null
                )}
              </div>
            )}
            {reqItem.verifiedBy && (
              <div className="flex items-start gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 to-[#EAF6F4] px-3 py-2 text-[11px] text-emerald-800 dark:border-emerald-900 dark:from-emerald-950/35 dark:to-slate-800/60 dark:text-emerald-200">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold">Verified by {reqItem.verifiedBy.name}</span>
                  {reqItem.verifiedBy.department ? ` (${reqItem.verifiedBy.department})` : ''}
                  {reqItem.verificationNote ? ` — "${reqItem.verificationNote}"` : ''}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-[#E5EAE7] pt-3 dark:border-slate-800">
              {role === 'faculty' && (
                <>
                  <button
                    type="button"
                    disabled={saving === `aid-chat-${reqItem._id}`}
                    onClick={() => startAidChat(reqItem._id, reqItem.studentId?._id)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#387E89]/40 bg-[#F4FAF9] px-3.5 py-2 text-xs font-bold text-[#2D6D76] hover:bg-[#EAF3F2] transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Chat with Student
                  </button>
                  {reqItem.status === 'pending' && (
                    <div className="w-full mt-1 space-y-2.5">
                      <input
                        value={aidVerifyNotes[reqItem._id] || ''}
                        onChange={(e) => setAidVerifyNotes((prev) => ({ ...prev, [reqItem._id]: e.target.value }))}
                        placeholder="Verification note for alumni sponsors (e.g. Bonafide & scope verified)..."
                        className={fieldClass}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving === `aid-verify-${reqItem._id}`}
                          onClick={() => verifyAid(reqItem._id, 'verify')}
                          className={buttonClass}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Verify &amp; Forward to Alumni
                        </button>
                        <button
                          type="button"
                          disabled={saving === `aid-verify-${reqItem._id}`}
                          onClick={() => verifyAid(reqItem._id, 'decline')}
                          className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {role === 'alumni' && (
                <div className="w-full space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={saving === `aid-chat-${reqItem._id}`}
                      onClick={() => startAidChat(reqItem._id, reqItem.studentId?._id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#387E89]/40 bg-[#F4FAF9] px-3 py-2 text-xs font-bold text-[#2D6D76] hover:bg-[#EAF3F2] transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5 flex-shrink-0" />
                      <span className="truncate">Chat Student</span>
                    </button>
                    {reqItem.verifiedBy?._id && (
                      <button
                        type="button"
                        disabled={saving === `aid-chat-${reqItem._id}`}
                        onClick={() => startAidChat(reqItem._id, reqItem.verifiedBy._id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE6E3] bg-white px-3 py-2 text-xs font-bold text-[#26363A] hover:bg-[#F7F8F5] transition-colors"
                      >
                        <MessageSquare className="h-3.5 w-3.5 flex-shrink-0 text-[#E88B6B]" />
                        <span className="truncate">Chat Faculty</span>
                      </button>
                    )}
                  </div>

                  {reqItem.myPledge ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <BadgeCheck className="h-4 w-4 text-emerald-600" /> You pledged support for this request
                      </span>
                    </div>
                  ) : !reqItem.isFullyPledged && (
                    <div className="rounded-2xl bg-gradient-to-br from-[#F4FAF9] via-white to-[#FFF7F3] dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-800/70 border border-[#DCEAE7] dark:border-slate-700 p-3.5 space-y-2.5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#2D6D76] dark:text-[#8DD7CF]">
                          Sponsor Support
                        </span>
                        {pledgeForm.kind === 'cash' && (reqItem.remainingAmount || reqItem.amountNeeded) > 0 && (
                          <div className="flex items-center gap-1">
                            {[
                              { label: '25%', pctVal: 0.25 },
                              { label: '50%', pctVal: 0.5 },
                              { label: 'Full', pctVal: 1 },
                            ].map((preset) => {
                              const rem = Number(reqItem.remainingAmount || reqItem.amountNeeded || 0);
                              const amt = Math.max(1, Math.round(rem * preset.pctVal));
                              const isChosen = Number(pledgeForm.amount) === amt;
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    setPledgeForms((prev) => ({
                                      ...prev,
                                      [reqItem._id]: { ...pledgeForm, amount: amt },
                                    }))
                                  }
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold border transition-colors ${
                                    isChosen
                                      ? 'bg-[#387E89] text-white border-[#387E89]'
                                      : 'bg-white dark:bg-slate-800 text-[#2D6D76] dark:text-slate-300 border-[#DCEAE7] dark:border-slate-700 hover:border-[#387E89]'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className={`grid gap-2 ${pledgeForm.kind === 'cash' ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            Support Type
                          </label>
                          <MsgiSelect
                            value={pledgeForm.kind}
                            onChange={(val) => setPledgeForms((prev) => ({ ...prev, [reqItem._id]: { ...pledgeForm, kind: val } }))}
                            options={[
                              { value: 'cash', label: 'Cash Pledge' },
                              { value: 'direct-payment', label: 'Direct Fee Pay' },
                              { value: 'voucher', label: 'Grant / Voucher' },
                            ]}
                          />
                        </div>
                        {pledgeForm.kind === 'cash' && (
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Amount (₹)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max={reqItem.remainingAmount || reqItem.amountNeeded}
                              value={pledgeForm.amount}
                              onChange={(e) => setPledgeForms((prev) => ({ ...prev, [reqItem._id]: { ...pledgeForm, amount: e.target.value } }))}
                              placeholder="Enter amount (₹)"
                              className={fieldClass}
                            />
                          </div>
                        )}
                      </div>

                      <input
                        value={pledgeForm.message}
                        onChange={(e) => setPledgeForms((prev) => ({ ...prev, [reqItem._id]: { ...pledgeForm, message: e.target.value } }))}
                        placeholder={
                          pledgeForm.kind === 'cash'
                            ? 'Optional note for student & faculty...'
                            : 'Describe your direct fee payment or voucher offer...'
                        }
                        className={fieldClass}
                      />

                      <MsgiSwipeButton
                        onConfirm={() => submitPledge(reqItem)}
                        label="Slide to Sponsor & Chat"
                        confirmLabel="Release to Sponsor"
                        loadingLabel="Recording…"
                        loading={saving === `pledge-${reqItem._id}`}
                        icon={Coins}
                        variant="sponsor"
                      />
                    </div>
                  )}
                </div>
              )}

              {role === 'student' && (reqItem.verifiedBy?._id || reqItem.assignedFacultyId?._id) && (
                <button
                  type="button"
                  disabled={saving === `aid-chat-${reqItem._id}`}
                  onClick={() => startAidChat(reqItem._id, reqItem.verifiedBy?._id || reqItem.assignedFacultyId?._id)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#387E89]/40 bg-[#F4FAF9] px-4 py-2 text-xs font-bold text-[#2D6D76] shadow-sm hover:bg-[#EAF3F2] transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Chat with Faculty Verifier</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-75" />
                </button>
              )}
            </div>

            {role === 'student' && !reqItem.feedbackSubmittedAt && reqItem.status === 'verified' && (
              <div className="rounded-2xl bg-gradient-to-br from-[#F4FAF9] via-white to-[#FFF7F3] dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-800/70 border border-[#DCEAE7] dark:border-slate-700 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2D6D76] dark:text-[#8DD7CF]">
                    Post-Chat Feedback
                  </p>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Faculty &amp; Alumni coordination
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Clear Details', 'Helpful Guidance', 'Fast Verification', 'Smooth Support'].map((sig) => {
                    const active = selectedAidSignals.includes(sig);
                    return (
                      <button
                        key={sig}
                        type="button"
                        onClick={() => toggleFeedbackSignal(`aid-${reqItem._id}`, sig)}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-bold border transition-all ${
                          active
                            ? 'bg-[#387E89] text-white border-[#387E89] shadow-sm scale-[1.02]'
                            : 'bg-white dark:bg-slate-800 text-[#4B6165] dark:text-slate-300 border-[#DCE5E1] dark:border-slate-700 hover:border-[#66C7C0]'
                        }`}
                      >
                        {sig}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    value={feedbackNotes[`aid-${reqItem._id}`] || ''}
                    onChange={(e) => setFeedbackNotes((prev) => ({ ...prev, [`aid-${reqItem._id}`]: e.target.value }))}
                    placeholder="Optional note on verification & support..."
                    className={`${fieldClass} py-2 text-xs`}
                  />
                  <button
                    type="button"
                    disabled={saving === `aid-feedback-${reqItem._id}`}
                    onClick={() => submitAidFeedback(reqItem._id)}
                    className={`${buttonClass} px-4 py-2 whitespace-nowrap`}
                  >
                    Send
                  </button>
                </div>
              </div>
            )}
            {reqItem.feedbackSubmittedAt && (
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Feedback saved{reqItem.feedbackNote ? `: "${reqItem.feedbackNote}"` : '.'}
              </p>
            )}
          </div>
        </div>
      </div>,
      document.body
    );
  })();

  const aidStepModal = aidModalOpen && role === 'student' && createPortal(
    <div
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
      onClick={() => setAidModalOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aid-step-modal-title"
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
              <Coins className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#387E89]">
                Step {aidStep} of 3 · {aidStep === 1 ? 'Type & Verifier' : aidStep === 2 ? 'Criteria & Team' : 'Breakdown & Review'}
              </p>
              <h2 id="aid-step-modal-title" className="text-sm font-bold text-[#26363A] dark:text-white leading-snug">
                New Funding Request
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAidModalOpen(false)}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Gliding Stepper Bar */}
        <div className="px-5 pt-3">
          <div className="relative grid grid-cols-3 rounded-2xl bg-[#F3F6F5] dark:bg-slate-800/80 p-1 border border-[#E2EAE7] dark:border-slate-700">
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(${(aidStep - 1) * 100}%, 0, 0)`,
                transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-[#387E89] shadow-sm"
            />
            {[
              { num: 1, label: '1. Basics' },
              { num: 2, label: '2. Criteria' },
              { num: 3, label: '3. Submit' },
            ].map((s) => (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (s.num < aidStep) setAidStep(s.num);
                }}
                className={`relative z-10 rounded-xl py-1.5 text-[11px] font-bold transition-colors ${
                  aidStep === s.num
                    ? 'text-white'
                    : aidStep > s.num
                      ? 'text-[#2D6D76] dark:text-[#8DD7CF]'
                      : 'text-slate-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submitAidRequest} data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
          {aidStep === 1 && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Funding Category *
                </label>
                <MsgiSelect
                  value={aidForm.category}
                  onChange={(val) => setAidForm((prev) => ({ ...prev, category: val }))}
                  options={[
                    { value: 'project-prototype', label: 'Project / Prototype Funding' },
                    { value: 'tuition-fees', label: 'College Tuition Fee Support' },
                    { value: 'exam-fees', label: 'Exam / Semester Fee Support' },
                    { value: 'competition', label: 'Hackathon / Competition Travel' },
                    { value: 'hardware', label: 'Hardware / Lab Components' },
                    { value: 'certification', label: 'Certification / Course Fee' },
                    { value: 'cloud', label: 'Cloud / API Credits' },
                    { value: 'other', label: 'Other Academic Need' },
                  ]}
                  placeholder="Select category"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Choose Faculty Verifier
                </label>
                <MsgiSelect
                  value={aidForm.assignedFacultyId}
                  onChange={(val) => setAidForm((prev) => ({ ...prev, assignedFacultyId: val }))}
                  options={(data.facultyVerifiers || []).map((f) => ({
                    value: f._id,
                    label: f.name,
                    sublabel: [f.department, f.designation].filter(Boolean).join(' · '),
                  }))}
                  placeholder="Select faculty verifier (optional)"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Request Title *
                </label>
                <input
                  required
                  maxLength={120}
                  value={aidForm.title}
                  onChange={(e) => setAidForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Autonomous Rover Prototype"
                  className={fieldClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Amount Needed (₹) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="1000000"
                    value={aidForm.amountNeeded}
                    onChange={(e) => setAidForm((prev) => ({ ...prev, amountNeeded: e.target.value }))}
                    placeholder="e.g. 15000"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Timeline / Due Date
                  </label>
                  <input
                    maxLength={120}
                    value={aidForm.timeline}
                    onChange={(e) => setAidForm((prev) => ({ ...prev, timeline: e.target.value }))}
                    placeholder="e.g. Jan 2027"
                    className={fieldClass}
                  />
                </div>
              </div>
            </>
          )}

          {aidStep === 2 && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Short Purpose *
                </label>
                <input
                  required
                  maxLength={240}
                  value={aidForm.purpose}
                  onChange={(e) => setAidForm((prev) => ({ ...prev, purpose: e.target.value }))}
                  placeholder="e.g. Motor drivers & LiPo battery"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Eligibility &amp; Verification Criteria
                </label>
                <textarea
                  maxLength={800}
                  value={aidForm.eligibilityCriteria}
                  onChange={(e) => setAidForm((prev) => ({ ...prev, eligibilityCriteria: e.target.value }))}
                  placeholder="CGPA, attendance, bonafide status, or milestone details..."
                  className={`${fieldClass} min-h-24`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Team Members &amp; Roles (Optional)
                </label>
                <input
                  maxLength={300}
                  value={aidForm.teamMembers}
                  onChange={(e) => setAidForm((prev) => ({ ...prev, teamMembers: e.target.value }))}
                  placeholder="e.g. Arun (Hardware), Priya (ML)"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Supporting Media / Proof (Optional · Max 3)
                </label>
                <label className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#CFE2DE] dark:border-slate-700 bg-[#F7FBFA] dark:bg-slate-800/60 px-4 py-4 text-center cursor-pointer hover:border-[#387E89] hover:bg-[#EFF7F5] dark:hover:bg-slate-800 transition-colors">
                  <span className="w-9 h-9 rounded-full bg-[#387E89]/10 text-[#387E89] dark:text-[#66C7C0] flex items-center justify-center group-hover:scale-105 transition-transform">
                    <UploadCloud className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[#26363A] dark:text-white">
                    Tap to upload receipt, bonafide, or prototype photo
                  </span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    PNG, JPG, WebP or PDF · up to 4 MB each
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf"
                    onChange={handleAidAttachmentsSelected}
                    className="hidden"
                  />
                </label>
                {(aidForm.attachments || []).length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {aidForm.attachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="relative flex items-center gap-2 rounded-xl border border-[#DCEAE7] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 pr-7 text-[11px] shadow-sm"
                      >
                        {att.type === 'image' ? (
                          <img src={att.url} alt={att.fileName} className="w-7 h-7 rounded-lg object-cover flex-shrink-0" />
                        ) : (
                          <Paperclip className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                        )}
                        <span className="max-w-[120px] truncate font-semibold text-[#26363A] dark:text-slate-200">
                          {att.fileName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAidForm((prev) => ({
                              ...prev,
                              attachments: prev.attachments.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label={`Remove ${att.fileName}`}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {aidStep === 3 && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Cost Breakdown &amp; Expected Outcome *
                </label>
                <textarea
                  required
                  maxLength={1500}
                  value={aidForm.description}
                  onChange={(e) => setAidForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Itemized cost breakdown, expected outcome, and utilization plan..."
                  className={`${fieldClass} min-h-28`}
                />
              </div>
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#F4FAF9] via-white to-[#FFF7F3] dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-800/70 border border-[#DCEAE7] dark:border-slate-700 p-4 space-y-2 text-xs">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#E88B6B]" />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#387E89]">Review Summary</p>
                  <span className="rounded-full bg-[#EAF3F2] dark:bg-[#387E89]/20 px-2 py-0.5 text-[10px] font-bold uppercase text-[#2D6D76] dark:text-[#8DD7CF]">
                    {aidForm.category.replace('-', ' ')}
                  </span>
                </div>
                <p className="text-sm font-extrabold text-[#26363A] dark:text-white">{aidForm.title || 'Untitled Request'}</p>
                {aidForm.purpose && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{aidForm.purpose}</p>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="rounded-xl bg-white/80 dark:bg-slate-800/80 border border-[#E5EAE7] dark:border-slate-700 px-2.5 py-1.5">
                    <span className="block text-[9.5px] font-bold uppercase text-slate-400">Amount</span>
                    <span className="font-black text-[#2D6D76] dark:text-[#8DD7CF] tabular-nums">
                      ₹{Number(aidForm.amountNeeded || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-slate-800/80 border border-[#E5EAE7] dark:border-slate-700 px-2.5 py-1.5">
                    <span className="block text-[9.5px] font-bold uppercase text-slate-400">Timeline</span>
                    <span className="font-bold text-[#26363A] dark:text-white truncate block">
                      {aidForm.timeline || 'Flexible'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Verifier: {(data.facultyVerifiers || []).find((f) => f._id === aidForm.assignedFacultyId)?.name || 'Department faculty'}
                  </span>
                  {(aidForm.attachments || []).length > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2D6D76] dark:text-[#8DD7CF]">
                      <Paperclip className="h-3 w-3" /> {aidForm.attachments.length} file{aidForm.attachments.length > 1 ? 's' : ''} attached
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5EAE7] dark:border-slate-800">
            {aidStep > 1 ? (
              <button
                type="button"
                onClick={() => setAidStep((s) => s - 1)}
                className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-[#26363A] dark:text-white hover:bg-[#F7F8F5]"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAidModalOpen(false)}
                className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-slate-500 hover:bg-[#F7F8F5]"
              >
                Cancel
              </button>
            )}

            {aidStep < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (aidStep === 1 && (!aidForm.title.trim() || Number(aidForm.amountNeeded) < 1)) {
                    showToast('Enter a title and valid amount to continue.', 'error');
                    return;
                  }
                  if (aidStep === 2 && !aidForm.purpose.trim()) {
                    showToast('Add a short purpose before continuing.', 'error');
                    return;
                  }
                  setAidStep((s) => s + 1);
                }}
                className={buttonClass}
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button type="submit" disabled={saving === 'aid-create'} className={buttonClass}>
                <Coins className="h-3.5 w-3.5" /> Submit for Faculty Verification
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );

  const endorseStepModal = endorseModalOpen && role === 'student' && createPortal(
    <div
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
      onClick={() => setEndorseModalOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="endorse-step-modal-title"
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
              <Award className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#387E89]">
                Step {endorseStep} of 2 · {endorseStep === 1 ? 'Category & Mentor' : 'Project Details & Submit'}
              </p>
              <h2 id="endorse-step-modal-title" className="text-sm font-bold text-[#26363A] dark:text-white leading-snug">
                Project Setup &amp; Endorsement
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEndorseModalOpen(false)}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 px-5 pt-3">
          {[
            { num: 1, label: '1. Category & Mentor' },
            { num: 2, label: '2. Details & Submit' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => { if (s.num < endorseStep) setEndorseStep(s.num); }}
              className={`rounded-lg py-1.5 text-[11px] font-bold transition-all ${
                endorseStep === s.num
                  ? 'bg-[#387E89] text-white shadow-sm'
                  : endorseStep > s.num
                    ? 'bg-[#EAF3F2] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]'
                    : 'bg-[#F7F8F5] text-slate-400 dark:bg-slate-800'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <form onSubmit={submitEndorsementRequest} data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
          {endorseStep === 1 && (
            <>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Filter Mentors</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: 'All Mentors' },
                    { id: 'faculty', label: 'Faculty' },
                    { id: 'alumni', label: 'Alumni' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setEndorseForm((prev) => ({ ...prev, mentorRoleFilter: tab.id, mentorId: '' }))}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        endorseForm.mentorRoleFilter === tab.id
                          ? 'bg-[#387E89] text-white shadow-sm'
                          : 'bg-[#F3F7F5] text-[#4B6165] hover:bg-[#E5EAE7]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Category *
                </label>
                <MsgiSelect
                  value={endorseForm.category}
                  onChange={(val) => setEndorseForm((prev) => ({ ...prev, category: val }))}
                  options={[
                    { value: 'project', label: 'Project Setup & Endorsement' },
                    { value: 'event', label: 'Campus / External Event' },
                    { value: 'competition', label: 'Competition / Hackathon' },
                    { value: 'research', label: 'Research / Lab Work' },
                    { value: 'certification', label: 'Certification / Exam' },
                    { value: 'other', label: 'General Guidance' },
                  ]}
                  placeholder="Select category"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Choose Faculty or Alumni Mentor *
                </label>
                <MsgiSelect
                  value={endorseForm.mentorId}
                  onChange={(val) => setEndorseForm((prev) => ({ ...prev, mentorId: val }))}
                  options={(data.rankedMentors || [])
                    .filter((m) => endorseForm.mentorRoleFilter === 'all' || m.role === endorseForm.mentorRoleFilter)
                    .map((m) => ({
                      value: m._id,
                      label: `${m.name} (${m.role === 'faculty' ? 'Faculty' : 'Alumni'})`,
                      sublabel: [m.department || m.company, m.recommendationCues?.[0]].filter(Boolean).join(' · '),
                    }))}
                  placeholder="Choose Faculty or Alumni mentor..."
                />
              </div>
            </>
          )}

          {endorseStep === 2 && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Project / Event / Competition Title *
                </label>
                <input
                  required
                  maxLength={140}
                  value={endorseForm.title}
                  onChange={(e) => setEndorseForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Smart India Hackathon 2026 / AI Campus Assistant"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Team, Work &amp; Guidance Needed *
                </label>
                <textarea
                  required
                  maxLength={1500}
                  value={endorseForm.description}
                  onChange={(e) => setEndorseForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe your team/work and what guidance or endorsement you need..."
                  className={`${fieldClass} min-h-28`}
                />
              </div>
              <div className="rounded-2xl bg-[#F4FAF9] dark:bg-slate-800/80 border border-[#DCEAE7] dark:border-slate-700 p-3 space-y-1 text-xs">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#387E89]">Selected Mentor</p>
                <p className="font-bold text-[#26363A] dark:text-white">
                  {(data.rankedMentors || []).find((m) => m._id === endorseForm.mentorId)?.name || 'Mentor selected'}
                </p>
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5EAE7] dark:border-slate-800">
            {endorseStep > 1 ? (
              <button
                type="button"
                onClick={() => setEndorseStep(1)}
                className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-[#26363A] dark:text-white hover:bg-[#F7F8F5]"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEndorseModalOpen(false)}
                className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-slate-500 hover:bg-[#F7F8F5]"
              >
                Cancel
              </button>
            )}

            {endorseStep === 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (!endorseForm.mentorId) {
                    showToast('Choose a faculty or alumni mentor first.', 'error');
                    return;
                  }
                  setEndorseStep(2);
                }}
                className={buttonClass}
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button type="submit" disabled={saving === 'endorse-create'} className={buttonClass}>
                <BadgeCheck className="h-3.5 w-3.5" /> Request Endorsement &amp; Guidance
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );

  const mentorBookModal = bookingMentor?.alumniId && role === 'student' && createPortal(
    (() => {
      const mentorUser = bookingMentor.alumniId;
      const mRole = bookingMentor.mentorRole || mentorUser.role || 'alumni';
      const topicSuggestions = bookingMentor.topics?.length
        ? bookingMentor.topics
        : ['Internship Guidance', 'Project Mentoring', 'Resume Review', 'Research'];
      return (
        <div
          className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
          onClick={() => setBookingMentor(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mentor-book-modal-title"
            className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
          >
            <div className="h-1 w-full bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                  <Handshake className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#387E89]">
                    Step {bookingStep} of 2 · {getRoleLabel(mRole)} Mentor
                  </p>
                  <h2 id="mentor-book-modal-title" className="text-sm font-bold text-[#26363A] dark:text-white leading-snug truncate">
                    Book {mentorUser.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBookingMentor(null)}
                aria-label="Close modal"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 px-5 pt-3">
              {[
                { num: 1, label: '1. Choose Topic' },
                { num: 2, label: '2. Details & Chat' },
              ].map((s) => (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => { if (s.num < bookingStep) setBookingStep(s.num); }}
                  className={`rounded-lg py-1.5 text-[11px] font-bold transition-all ${
                    bookingStep === s.num
                      ? 'bg-[#387E89] text-white shadow-sm'
                      : bookingStep > s.num
                        ? 'bg-[#EAF3F2] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]'
                        : 'bg-[#F7F8F5] text-slate-400 dark:bg-slate-800'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
              {bookingStep === 1 && (
                <>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Quick Topics
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-2.5">
                      {topicSuggestions.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setMentorshipTopics((current) => ({ ...current, [mentorUser._id]: t }))}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition-all ${
                            mentorshipTopics[mentorUser._id] === t
                              ? 'bg-[#387E89] text-white border-[#387E89] shadow-sm'
                              : 'bg-[#F7F8F5] dark:bg-slate-800 text-[#4B6165] dark:text-slate-300 border-[#DCE5E1] dark:border-slate-700 hover:border-[#387E89]'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <input
                      value={mentorshipTopics[mentorUser._id] || ''}
                      onChange={(e) => setMentorshipTopics((current) => ({ ...current, [mentorUser._id]: e.target.value }))}
                      placeholder="Or type a custom topic..."
                      className={fieldClass}
                    />
                  </div>
                </>
              )}

              {bookingStep === 2 && (
                <>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Project / Team or Resume Link (Optional)
                    </label>
                    <input
                      value={mentorshipProjectDetails[mentorUser._id] || ''}
                      onChange={(e) => setMentorshipProjectDetails((current) => ({ ...current, [mentorUser._id]: e.target.value }))}
                      placeholder="GitHub, portfolio, or project summary"
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Note for Mentor (Optional)
                    </label>
                    <textarea
                      value={mentorshipMessages[mentorUser._id] || ''}
                      onChange={(e) => setMentorshipMessages((current) => ({ ...current, [mentorUser._id]: e.target.value }))}
                      placeholder="What specific help do you need?"
                      className={`${fieldClass} min-h-24`}
                    />
                  </div>
                  <div className="rounded-2xl bg-[#F4FAF9] dark:bg-slate-800/80 border border-[#DCEAE7] dark:border-slate-700 p-3 space-y-1 text-xs">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#387E89]">Session Summary</p>
                    <p className="font-bold text-[#26363A] dark:text-white">{mentorshipTopics[mentorUser._id] || 'Mentorship'}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      With {mentorUser.name} · {bookingMentor.remainingSlots} slots left this week
                    </p>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5EAE7] dark:border-slate-800">
                {bookingStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setBookingStep(1)}
                    className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-[#26363A] dark:text-white hover:bg-[#F7F8F5]"
                  >
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBookingMentor(null)}
                    className="rounded-xl border border-[#DCE5E1] px-4 py-2 text-xs font-bold text-slate-500 hover:bg-[#F7F8F5]"
                  >
                    Cancel
                  </button>
                )}

                {bookingStep === 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!(mentorshipTopics[mentorUser._id] || '').trim()) {
                        showToast('Choose or enter a mentorship topic first.', 'error');
                        return;
                      }
                      setBookingStep(2);
                    }}
                    className={buttonClass}
                  >
                    Next <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving === `mentor-${mentorUser._id}`}
                    onClick={() => requestMentorship(bookingMentor)}
                    className={buttonClass}
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Request &amp; Start Chat
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    })(),
    document.body
  );

  if (embedded) {
    return (
      <>
        <section id="campus-workspaces" className="scroll-mt-24" aria-labelledby="campus-workspaces-title">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="relative overflow-hidden w-full rounded-2xl border border-[#CFE2DE] bg-gradient-to-br from-[#F2FAF8] via-white to-[#EEF4FA] hover:border-[#387E89]/60 hover:shadow-[0_10px_28px_rgba(56,126,137,0.12)] dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 p-3.5 sm:px-5 sm:py-4 text-left shadow-sm transition-all group space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4"
          >
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
            <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-[#66C7C0]/15 blur-2xl" />
            <div className="relative flex items-center justify-between gap-3 min-w-0 sm:flex-1">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#387E89] via-[#48B0A8] to-[#2D6D76] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(56,126,137,0.28)] flex-shrink-0">
                  {role === 'faculty' ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : role === 'alumni' ? (
                    <HeartHandshake className="h-5 w-5" />
                  ) : (
                    <BriefcaseBusiness className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#387E89]">
                    {eyebrow}
                  </p>
                  <h2 id="campus-workspaces-title" className="text-sm font-bold text-[#26363A] dark:text-white leading-snug">
                    {title}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">{subtitle}</p>
                </div>
              </div>
              <span className="sm:hidden inline-flex items-center gap-1 rounded-xl bg-[#387E89] px-3 py-1.5 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(56,126,137,0.24)] flex-shrink-0">
                Open <ArrowRight className="h-3 w-3" />
              </span>
            </div>

            <div className="relative grid grid-cols-3 sm:flex sm:items-center gap-2 flex-shrink-0">
              <div className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 sm:py-1.5 border ${
                fundingCount > 0
                  ? 'bg-amber-50/90 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                  : 'bg-white/90 border-[#DCE6E3] text-[#26363A] dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200'
              }`}>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Coins className="h-3.5 w-3.5 text-[#387E89]" />
                  Funding
                </span>
                <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">{fundingCount}</span>
              </div>
              <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/90 border border-[#DCE6E3] px-2.5 py-2 sm:py-1.5 text-[#26363A] dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Handshake className="h-3.5 w-3.5 text-[#387E89]" />
                  Mentors
                </span>
                <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">{mentorshipCount}</span>
              </div>
              <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/90 border border-[#DCE6E3] px-2.5 py-2 sm:py-1.5 text-[#26363A] dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Award className="h-3.5 w-3.5 text-[#387E89]" />
                  Projects
                </span>
                <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                  {pendingEndorsementsCount > 0 ? pendingEndorsementsCount : projectsMentorshipCount}
                </span>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-[#387E89] px-3.5 py-2 text-xs font-bold text-white shadow-[0_4px_12px_rgba(56,126,137,0.24)] group-hover:bg-[#2D6D76] transition-colors">
                Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>
        </section>

        {modalOpen && createPortal(
          <div
            className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
            onClick={() => setModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="workspace-modal-title"
              className="w-full sm:max-w-3xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F8F5] dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-white dark:bg-slate-900 border-b border-[#E5EAE7] dark:border-slate-800 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#387E89] via-[#48B0A8] to-[#2D6D76] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(56,126,137,0.28)] flex-shrink-0">
                    {role === 'faculty' ? (
                      <ShieldCheck className="h-5 w-5" />
                    ) : role === 'alumni' ? (
                      <HeartHandshake className="h-5 w-5" />
                    ) : (
                      <BriefcaseBusiness className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#387E89]">
                      {eyebrow}
                    </p>
                    <h2 id="workspace-modal-title" className="text-sm sm:text-base font-bold text-[#26363A] dark:text-white leading-snug">
                      {title}
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={loadWorkspace}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2DE] bg-[#F4FAF9] hover:bg-[#EBF5F3] px-2.5 py-1.5 text-[11px] font-bold text-[#2D6D76] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{loading ? 'Refreshing…' : 'Refresh'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label="Close modal"
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Tabs */}
              <div className="px-3 sm:px-6 py-2.5 bg-white/80 dark:bg-slate-900/90 border-b border-[#E5EAE7] dark:border-slate-800 flex-shrink-0">
                <MsgiSlidingTabs
                  activeKey={modalTab}
                  onChange={setModalTab}
                  containerClassName="grid grid-cols-3 gap-1.5 sm:gap-2 rounded-xl bg-[#F7F8F5] dark:bg-slate-800/80 p-1 border border-[#E5EAE7] dark:border-slate-700"
                  buttonClassName="py-2 px-1.5 sm:px-3 text-[11px] sm:text-xs font-bold"
                  inactiveTextClassName="text-slate-600 dark:text-slate-300 hover:text-[#387E89]"
                  tabs={[
                    {
                      id: 'funding',
                      content: (
                        <>
                          <Coins className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="sm:hidden">Funding</span>
                          <span className="hidden sm:inline">Funding &amp; Fees</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                              modalTab === 'funding'
                                ? 'bg-white/20 text-white'
                                : 'bg-white text-[#2D6D76] dark:bg-slate-900 dark:text-[#8DD7CF]'
                            }`}
                          >
                            {fundingCount}
                          </span>
                        </>
                      ),
                    },
                    {
                      id: 'mentorship',
                      content: (
                        <>
                          <Handshake className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="sm:hidden">Mentors</span>
                          <span className="hidden sm:inline">Mentorship</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                              modalTab === 'mentorship'
                                ? 'bg-white/20 text-white'
                                : 'bg-white text-[#2D6D76] dark:bg-slate-900 dark:text-[#8DD7CF]'
                            }`}
                          >
                            {mentorshipCount}
                          </span>
                        </>
                      ),
                    },
                    {
                      id: 'projects',
                      content: (
                        <>
                          <Award className="h-3.5 w-3.5 flex-shrink-0" />
                          <span>Projects</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                              modalTab === 'projects'
                                ? 'bg-white/20 text-white'
                                : 'bg-white text-[#2D6D76] dark:bg-slate-900 dark:text-[#8DD7CF]'
                            }`}
                          >
                            {projectsMentorshipCount}
                          </span>
                        </>
                      ),
                    },
                  ]}
                />
              </div>

              {/* Scrollable Modal Body */}
              <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain">
                <SmoothHeightContainer>
                  <div key={modalTab} className={`p-4 sm:p-6 ${modalTabSlideClass}`}>
                    {workspaceBody}
                  </div>
                </SmoothHeightContainer>
              </div>
            </div>
          </div>,
          document.body
        )}
        {aidDetailModal}
        {aidStepModal}
        {endorseStepModal}
        {mentorBookModal}
      </>
    );
  }

  return (
    <section id="campus-workspaces" className="scroll-mt-24 space-y-4" aria-labelledby="campus-workspaces-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#387E89]">Trusted campus workflows</p>
          <h2 id="campus-workspaces-title" className="mt-1 text-xl font-bold text-[#26363A] dark:text-white">{title}</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500 dark:text-slate-400">
            Requests are role-verified and coordinated with the right people, not processed as in-app payments.
          </p>
        </div>
        <button
          type="button"
          onClick={loadWorkspace}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2DE] bg-gradient-to-r from-[#F4FAF9] to-[#EBF5F3] hover:from-[#EBF5F3] hover:to-[#E0F0ED] px-3.5 py-2 text-xs font-bold text-[#2D6D76] shadow-[0_1px_3px_rgba(56,126,137,0.08)] transition-all active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:from-slate-800 dark:to-slate-800 dark:text-[#8DD7CF]"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#387E89] dark:text-[#66C7C0] ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing…' : 'Refresh workspace'}</span>
        </button>
      </div>
      {workspaceBody}
      {aidDetailModal}
      {aidStepModal}
      {endorseStepModal}
      {mentorBookModal}
    </section>
  );
}
