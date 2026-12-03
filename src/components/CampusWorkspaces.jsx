import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Award, BadgeCheck, BriefcaseBusiness, Handshake, HeartHandshake, MessageSquare, Plus, RefreshCw, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from './GlassPanel.jsx';
import { MsgiSelect } from './MsgiSelect.jsx';
import { useToast } from './ToastContext.jsx';
import StaffOpportunityModal from './StaffOpportunityModal.jsx';

const fieldClass = 'w-full rounded-xl border border-[#E5EAE7] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#26363A] placeholder:text-slate-400 focus:border-[#387E89] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#387E89]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800';
const buttonClass = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#387E89] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#2D6D76] disabled:cursor-not-allowed disabled:opacity-50';
const panelClass = 'rounded-2xl border border-[#E5EAE7] bg-white p-4 dark:border-slate-700 dark:bg-slate-900';

function firstLine(text) {
  return (text || '').split('\n').find((line) => line.trim())?.trim() || 'Alumni opportunity';
}

export default function CampusWorkspaces({ user, embedded = false, refreshKey = 0 }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const userId = user?.id || user?._id;
  const role = user?.role;
  const [data, setData] = useState({
    aid: [],
    openings: [],
    mentors: [],
    mentorshipRequests: [],
    applications: [],
    endorsements: [],
    rankedMentors: [],
    impact: null,
    availability: { isOpen: false, weeklyLimit: 3, topics: [] },
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [aidForm, setAidForm] = useState({ title: '', category: 'competition', amountNeeded: '', purpose: '', description: '' });
  const [endorseForm, setEndorseForm] = useState({ category: 'event', mentorRoleFilter: 'all', mentorId: '', title: '', description: '' });
  const [reviewNotes, setReviewNotes] = useState({});
  const [feedbackSelections, setFeedbackSelections] = useState({});
  const [feedbackNotes, setFeedbackNotes] = useState({});
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [pledgeForms, setPledgeForms] = useState({});
  const [mentorshipTopics, setMentorshipTopics] = useState({});
  const [mentorshipMessages, setMentorshipMessages] = useState({});
  const [applicantOpening, setApplicantOpening] = useState('');
  const [applicants, setApplicants] = useState([]);
  const [applicantFilters, setApplicantFilters] = useState({ department: '', batch: '', skill: '' });
  const [saving, setSaving] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('endorsements'); // 'endorsements' | 'projects'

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
      requests.push(['mentors', '/api/campus/mentorship/availability']);
      requests.push(['mentorshipRequests', '/api/campus/mentorship/requests']);
      requests.push(['rankedMentors', '/api/campus/endorsements/mentors']);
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
      openings: [],
      mentors: [],
      mentorshipRequests: [],
      applications: [],
      endorsements: [],
      rankedMentors: [],
      impact: null,
      availability: { isOpen: false, weeklyLimit: 3, topics: [] },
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
    }), 'Your aid request was submitted for faculty verification.');
    if (response) setAidForm({ title: '', category: 'competition', amountNeeded: '', purpose: '', description: '' });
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
    if (response?.conversationId) navigate(`/messages/${response.conversationId}`);
  };

  const requestMentorship = async (mentor) => {
    const alumniId = mentor.alumniId?._id;
    const topic = (mentorshipTopics[alumniId] || '').trim();
    if (!topic) {
      showToast('Add a topic for your office-hour request.', 'error');
      return;
    }
    const response = await runAction(`mentor-${mentor.alumniId?._id}`, () => apiClient.post(
      `/api/campus/mentorship/request/${mentor.alumniId?._id}`,
      { topic, message: mentorshipMessages[alumniId] || '' }
    ), 'Your office-hour request was sent.');
    if (response?.conversationId) navigate(`/messages/${response.conversationId}`);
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
      isOpen: data.availability.isOpen,
      weeklyLimit: Number(data.availability.weeklyLimit),
      topics: typeof data.availability.topics === 'string'
        ? data.availability.topics.split(',').map((value) => value.trim()).filter(Boolean)
        : data.availability.topics,
    }), 'Your alumni office-hour availability was updated.');
    if (response?.availability) setData((current) => ({ ...current, availability: response.availability }));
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
      setEndorseForm({ category: 'event', mentorRoleFilter: 'all', mentorId: '', title: '', description: '' });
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

  const title = role === 'student'
    ? 'Student support'
    : role === 'faculty'
      ? 'Faculty workspace'
      : role === 'alumni'
        ? 'Alumni giving & mentoring'
        : 'Campus support';

  const pendingEndorsementsCount = data.endorsements.filter((e) => e.status === 'pending' || e.status === 'in_chat').length;
  const projectsMentorshipCount = role === 'alumni'
    ? data.mentorshipRequests.length + data.applications.length
    : data.openings.length + (role === 'student' ? data.mentors.length : 0);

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

      {role === 'student' && (!embedded || modalTab === 'endorsements') && (
        <GlassPanel padding="p-4 sm:p-5" className="bg-gradient-to-br from-[#F1F8F6] via-white to-[#F4F7FB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#387E89]" />
              <h3 className="text-sm font-bold text-[#26363A] dark:text-white">
                Request Endorsement &amp; Guidance
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF3F2] px-2.5 py-0.5 text-[10px] font-bold text-[#2F6A73]">
              <Sparkles className="h-3 w-3" /> Smart mentor matching
            </span>
          </div>
          <p className="mb-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Working on your own project, an interdisciplinary build, an event, or a competition? Choose any faculty mentor across departments or any alumni mentor to review, guide, and endorse you.
          </p>
          <form onSubmit={submitEndorsementRequest} className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Filter:</span>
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
                      ? 'bg-[#387E89] text-white'
                      : 'bg-[#F3F7F5] text-[#4B6165] hover:bg-[#E5EAE7]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <MsgiSelect
                value={endorseForm.category}
                onChange={(val) => setEndorseForm((prev) => ({ ...prev, category: val }))}
                options={[
                  { value: 'event', label: 'Campus / External Event' },
                  { value: 'competition', label: 'Competition / Hackathon' },
                  { value: 'research', label: 'Research / Project' },
                  { value: 'certification', label: 'Certification / Exam' },
                  { value: 'other', label: 'General Guidance' },
                ]}
                placeholder="Select category"
              />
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
            <input
              required
              maxLength={140}
              value={endorseForm.title}
              onChange={(e) => setEndorseForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Event, competition, or topic title (e.g. Smart India Hackathon 2026)"
              className={fieldClass}
            />
            <textarea
              required
              maxLength={1500}
              value={endorseForm.description}
              onChange={(e) => setEndorseForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Describe your team/work and what guidance or endorsement you need..."
              className={`${fieldClass} min-h-20`}
            />
            <button type="submit" disabled={saving === 'endorse-create'} className={buttonClass}>
              <BadgeCheck className="h-3.5 w-3.5" /> Request Endorsement &amp; Guidance
            </button>
          </form>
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

      {role === 'alumni' && (!embedded || modalTab === 'projects') && (
        <GlassPanel padding="p-4 sm:p-5" className="bg-gradient-to-br from-[#FFF4ED] via-white to-[#FAF8F2] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
          <div className="mb-3 flex items-center gap-2">
            <Handshake className="h-4 w-4 text-[#387E89]" />
            <h3 className="text-sm font-bold text-[#26363A] dark:text-white">Mentorship office hours</h3>
          </div>
          <form onSubmit={updateAvailability} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Topics (comma-separated)
              <input
                value={Array.isArray(data.availability.topics) ? data.availability.topics.join(', ') : data.availability.topics}
                onChange={(e) => setData((current) => ({ ...current, availability: { ...current.availability, topics: e.target.value } }))}
                placeholder="Resume review, mock interviews"
                className={`${fieldClass} mt-1`}
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Weekly slots
              <input
                type="number"
                min="1"
                max="20"
                value={data.availability.weeklyLimit}
                onChange={(e) => setData((current) => ({ ...current, availability: { ...current.availability, weeklyLimit: e.target.value } }))}
                className={`${fieldClass} mt-1 w-28`}
              />
            </label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={data.availability.isOpen}
                  onChange={(e) => setData((current) => ({ ...current, availability: { ...current.availability, isOpen: e.target.checked } }))}
                  className="rounded border-slate-300 text-[#387E89] focus:ring-[#387E89]"
                />
                Accept requests
              </label>
              <button type="submit" disabled={saving === 'availability'} className={buttonClass}>Save</button>
            </div>
          </form>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">Requests are capped weekly. Students can message you after asking for a slot.</p>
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
          {(!embedded || modalTab === 'endorsements') && (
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
                  return (
                    <article key={reqItem._id} className={panelClass}>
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
                    ? 'Department Project & Lab Openings'
                    : role === 'faculty'
                      ? 'Department Open Projects'
                      : 'Alumni Office Hours'}
                </span>
                <span className="rounded-full bg-[#F7F8F5] border border-[#E5EAE7] px-2 py-0.5 text-[10px] font-bold text-[#2D6D76] tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-[#8DD7CF]">
                  {role === 'alumni' ? data.mentorshipRequests.length + data.applications.length : data.openings.length}
                </span>
              </h3>
              {role === 'student' && (
                <button type="button" onClick={() => navigate('/connections?role=alumni')} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2D6D76] dark:text-[#8DD7CF]">
                  Alumni network <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
            {role === 'student' && data.openings.map((opening) => (
              <article key={opening._id} className={panelClass}>
                <p className="font-bold text-sm text-[#26363A] dark:text-white">{opening.title}</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{opening.facultyId?.name || 'Faculty'} · {opening.department} · {opening.openingType}</p>
                <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{opening.description}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(opening.requiredSkills || []).map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{skill}</span>)}
                </div>
                <button type="button" disabled={Boolean(opening.myInterest) || saving === `interest-${opening._id}`} onClick={() => runAction(
                  `interest-${opening._id}`,
                  () => apiClient.post(`/api/campus/openings/${opening._id}/interest`, {}),
                  'Your interest was shared with faculty.'
                )} className={`${buttonClass} mt-3`}>
                  <Users className="h-3.5 w-3.5" /> {opening.myInterest ? 'Interest sent' : 'I am interested'}
                </button>
              </article>
            ))}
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
            {role === 'student' && data.mentors.length > 0 && (
              <h4 className="pt-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Open alumni office hours</h4>
            )}
            {role === 'student' && data.mentors.map((mentor) => {
              const alumni = mentor.alumniId;
              if (!alumni) return null;
              return (
                <article key={alumni._id} className={panelClass}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-[#26363A] dark:text-white">{alumni.name}</p>
                      <p className="mt-1 text-[11px] text-slate-500">{alumni.profession || 'Alumni mentor'}{alumni.company ? ` · ${alumni.company}` : ''}</p>
                      <p className="mt-1 text-[10px] text-[#2D6D76]">{mentor.remainingSlots} office-hour slots left this week</p>
                    </div>
                    <button type="button" onClick={() => navigate(`/connections?role=alumni&city=${encodeURIComponent(alumni.location?.city || '')}`)} className="text-[10px] font-bold text-[#2D6D76]">City chapter</button>
                  </div>
                  <input value={mentorshipTopics[alumni._id] || ''} onChange={(e) => setMentorshipTopics((current) => ({ ...current, [alumni._id]: e.target.value }))} placeholder="What would you like help with?" className={`${fieldClass} mt-3`} />
                  <textarea value={mentorshipMessages[alumni._id] || ''} onChange={(e) => setMentorshipMessages((current) => ({ ...current, [alumni._id]: e.target.value }))} placeholder="A short note for the mentor (optional)" className={`${fieldClass} mt-2 min-h-16`} />
                  <button type="button" disabled={saving === `mentor-${alumni._id}`} onClick={() => requestMentorship(mentor)} className={`${buttonClass} mt-2`}>
                    Request an office hour
                  </button>
                </article>
              );
            })}
            {role === 'student' && data.mentorshipRequests.length > 0 && (
              <>
                <h4 className="pt-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">My office-hour requests</h4>
                {data.mentorshipRequests.map((request) => (
                  <article key={request._id} className={panelClass}>
                    <p className="text-sm font-bold text-[#26363A] dark:text-white">{request.topic}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{request.alumniId?.name || 'Alumni mentor'} · {request.status}</p>
                    <button type="button" onClick={() => navigate(`/messages/${request.conversationId}`)} className="mt-3 rounded-lg border border-[#D7E4E1] px-2.5 py-1.5 text-[10px] font-bold text-[#2D6D76]">Open chat</button>
                  </article>
                ))}
              </>
            )}
            {role === 'alumni' && data.mentorshipRequests.length > 0 && (
              <h4 className="pt-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Office-hour requests</h4>
            )}
            {role === 'alumni' && data.mentorshipRequests.map((request) => (
              <article key={request._id} className={panelClass}>
                <p className="font-bold text-sm text-[#26363A] dark:text-white">{request.studentId?.name || 'Student'} · {request.topic}</p>
                <p className="mt-1 text-[11px] text-slate-500">{request.studentId?.department} · Batch {request.studentId?.batch || '—'} · {request.status}</p>
                {request.message && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{request.message}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => navigate(`/messages/${request.conversationId}`)} className={buttonClass}>Open chat</button>
                  {request.status === 'requested' && (
                    <>
                      <button type="button" onClick={() => updateMentorship(request._id, 'complete')} className="rounded-xl border border-[#D7E4E1] px-3 py-2 text-xs font-bold text-[#2D6D76]">Mark complete</button>
                      <button type="button" onClick={() => updateMentorship(request._id, 'decline')} className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600">Decline</button>
                    </>
                  )}
                </div>
              </article>
            ))}
            {role === 'alumni' && data.applications.length > 0 && (
              <h4 className="pt-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Opportunity applications</h4>
            )}
            {role === 'alumni' && data.applications.map((application) => (
              <article key={application._id} className={panelClass}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-[#26363A] dark:text-white">{application.studentId?.name || 'Student'} · {firstLine(application.postId?.content)}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{application.studentId?.department} · Batch {application.studentId?.batch || '—'} · {application.status}</p>
                    <p className="mt-1 text-[10px] text-slate-500">{(application.studentId?.skills || []).join(', ')}</p>
                  </div>
                  <button type="button" onClick={() => navigate(`/messages/${application.conversationId}`)} className="shrink-0 rounded-lg border border-[#D7E4E1] px-2.5 py-1.5 text-[10px] font-bold text-[#2D6D76]">View chat</button>
                </div>
                {application.status === 'sent' && (
                  <button type="button" onClick={() => referApplication(application._id)} className="mt-3 rounded-lg bg-[#387E89] px-2.5 py-1.5 text-[10px] font-bold text-white">Mark referred</button>
                )}
              </article>
            ))}
            {(role === 'student' && data.openings.length === 0 && data.mentors.length === 0)
              || (role === 'faculty' && data.openings.length === 0)
              || (role === 'alumni' && data.mentorshipRequests.length === 0 && data.applications.length === 0) ? (
                <div className="rounded-2xl border border-dashed border-[#D7E4E1] bg-white/85 p-5 flex items-start gap-3.5 dark:border-slate-700 dark:bg-slate-900/70">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F5] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                    <BriefcaseBusiness className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#26363A] dark:text-white">
                      {role === 'faculty' ? 'No open lab or capstone projects yet' : 'No active opportunities or requests yet'}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {role === 'faculty'
                        ? 'Use "+ Post an opportunity" above to publish a Research Lab or Capstone role and review student applicants here.'
                        : role === 'alumni'
                        ? 'Mentorship slot requests and student job applications will appear here.'
                        : 'Open faculty research projects and alumni mentorship slots will appear here.'}
                    </p>
                  </div>
                </div>
              ) : null}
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

      {role === 'alumni' && (!embedded || modalTab === 'projects') && (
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

  if (embedded) {
    return (
      <>
        <section id="campus-workspaces" className="scroll-mt-24" aria-labelledby="campus-workspaces-title">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="relative overflow-hidden w-full rounded-2xl border border-[#CFE2DE] bg-gradient-to-br from-[#F2FAF8] via-white to-[#EEF4FA] hover:border-[#387E89]/60 hover:shadow-[0_10px_28px_rgba(56,126,137,0.12)] dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 p-3.5 sm:px-5 sm:py-4 text-left shadow-sm transition-all group space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4"
          >
            <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-[#66C7C0]/15 blur-2xl" />
            <div className="relative flex items-center justify-between gap-3 min-w-0 sm:flex-1">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#387E89] via-[#48B0A8] to-[#2D6D76] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(56,126,137,0.28)] flex-shrink-0">
                  <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#387E89]">Active Workflows</p>
                  <h2 id="campus-workspaces-title" className="text-sm font-bold text-[#26363A] dark:text-white leading-snug">
                    {role === 'faculty'
                      ? 'Endorsements & Projects'
                      : role === 'alumni'
                      ? 'Endorsements & Mentorship'
                      : 'Guidance & Mentorship'}
                  </h2>
                </div>
              </div>
              <span className="sm:hidden inline-flex items-center gap-1 rounded-xl bg-[#387E89] px-3 py-1.5 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(56,126,137,0.24)] flex-shrink-0">
                Open <ArrowRight className="h-3 w-3" />
              </span>
            </div>

            <div className="relative grid grid-cols-2 sm:flex sm:items-center gap-2 flex-shrink-0">
              <div className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 sm:py-1.5 border ${
                pendingEndorsementsCount > 0
                  ? 'bg-amber-50/90 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                  : 'bg-white/90 border-[#DCE6E3] text-[#26363A] dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200'
              }`}>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Award className="h-3.5 w-3.5 text-[#387E89]" />
                  {pendingEndorsementsCount > 0 ? 'Pending' : 'Endorsements'}
                </span>
                <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                  {pendingEndorsementsCount > 0 ? pendingEndorsementsCount : data.endorsements.length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/90 border border-[#DCE6E3] px-3 py-2 sm:py-1.5 text-[#26363A] dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <BriefcaseBusiness className="h-3.5 w-3.5 text-[#387E89]" />
                  {role === 'alumni' ? 'Mentorship' : 'Projects'}
                </span>
                <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                  {projectsMentorshipCount}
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
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#387E89]">Active Workflows</p>
                    <h2 id="workspace-modal-title" className="text-sm sm:text-base font-bold text-[#26363A] dark:text-white truncate">
                      Endorsement, Mentorship &amp; Project Guidance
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
              <div className="grid grid-cols-2 gap-2 px-4 sm:px-6 py-2.5 bg-white/80 dark:bg-slate-900/90 border-b border-[#E5EAE7] dark:border-slate-800 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setModalTab('endorsements')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    modalTab === 'endorsements'
                      ? 'bg-[#387E89] text-white shadow-sm'
                      : 'bg-[#F7F8F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-[#E5EAE7] dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>Endorsements &amp; Guidance</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                    modalTab === 'endorsements' ? 'bg-white/20 text-white' : 'bg-white text-[#2D6D76] dark:bg-slate-900 dark:text-[#8DD7CF]'
                  }`}>
                    {data.endorsements.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('projects')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    modalTab === 'projects'
                      ? 'bg-[#387E89] text-white shadow-sm'
                      : 'bg-[#F7F8F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-[#E5EAE7] dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <BriefcaseBusiness className="h-3.5 w-3.5" />
                  <span>{role === 'alumni' ? 'Mentorship & Referrals' : 'Projects & Mentorship'}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                    modalTab === 'projects' ? 'bg-white/20 text-white' : 'bg-white text-[#2D6D76] dark:bg-slate-900 dark:text-[#8DD7CF]'
                  }`}>
                    {projectsMentorshipCount}
                  </span>
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
                {workspaceBody}
              </div>
            </div>
          </div>,
          document.body
        )}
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
    </section>
  );
}
