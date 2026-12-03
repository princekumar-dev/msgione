import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Briefcase,
  Calendar,
  Trophy,
  Link2,
  ImagePlus,
  Trash2,
  Eye,
  Send,
  MapPin,
  Clock,
  BadgeCheck,
  ExternalLink,
  Sparkles,
  Loader2,
  Globe,
  Building,
  FileText,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { compressImageFile } from '../utils/imageCompress.js';
import { getRoleColor, getRoleLabel } from '../utils/auth.js';
import { extractDetailsFromPoster } from '../utils/posterOcr.js';
import { useToast } from './ToastContext.jsx';
import { MsgiSelect, MsgiEventDatePicker } from './MsgiSelect.jsx';
import SkillTagInput from './SkillTagInput.jsx';

const ROLE_ACCENT_BORDER = {
  faculty: 'border-l-[#387E89]',
  alumni: 'border-l-[#D97745]',
  student: 'border-l-[#4F6D7A]',
  admin: 'border-l-[#387E89]',
};

const TYPE_OPTIONS = [
  {
    value: 'capstone',
    label: 'Capstone / Project Role',
    badgeLabel: 'Capstone Project',
    sublabel: 'Project Team',
    category: 'opportunity',
    icon: Briefcase,
    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
  },
  {
    value: 'opportunity',
    label: 'Internship / Job Referral',
    badgeLabel: 'Job / Internship',
    sublabel: 'Career',
    category: 'opportunity',
    icon: Briefcase,
    badgeCls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  },
  {
    value: 'event',
    label: 'Campus Event / Seminar',
    badgeLabel: 'Campus Event',
    sublabel: 'Event & RSVP',
    category: 'event',
    icon: Calendar,
    badgeCls: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
  },
  {
    value: 'competition',
    label: 'Competition / Hackathon',
    badgeLabel: 'Competition',
    sublabel: 'Challenge',
    category: 'event',
    icon: Trophy,
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'conference',
    label: 'Conference / Paper Presentation',
    badgeLabel: 'Conference / Paper',
    sublabel: 'Academic',
    category: 'event',
    icon: FileText,
    badgeCls: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:border-fuchsia-800',
  },
];

export default function StaffOpportunityModal({
  isOpen,
  onClose,
  user,
  initialType = '',
  onPublished,
}) {
  const { showToast } = useToast();
  const fileInputRef = useRef(null);
  const resolvedInitialType =
    initialType && TYPE_OPTIONS.some((opt) => opt.value === initialType)
      ? initialType
      : '';
  const [type, setType] = useState(resolvedInitialType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [venue, setVenue] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [targetBatches, setTargetBatches] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [skills, setSkills] = useState([]);
  const [posterUrl, setPosterUrl] = useState('');
  const [mobileTab, setMobileTab] = useState('edit'); // 'edit' | 'preview'
  const [submitting, setSubmitting] = useState(false);
  const [scanningPoster, setScanningPoster] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [autoScanOnUpload, setAutoScanOnUpload] = useState(true);
  const [lastScanCount, setLastScanCount] = useState(null);
  const [alsoPostToWall, setAlsoPostToWall] = useState(true);
  const [wallNote, setWallNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      const nextType =
        initialType && TYPE_OPTIONS.some((opt) => opt.value === initialType)
          ? initialType
          : '';
      setType(nextType);
      setMobileTab('edit');
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedMeta = TYPE_OPTIONS.find((o) => o.value === type) || TYPE_OPTIONS[0];
  const SelectedTypeIcon = selectedMeta.icon;

  const handleScanPoster = async (imageSrc = posterUrl) => {
    if (!imageSrc || scanningPoster) return;
    setScanningPoster(true);
    setScanProgress(0);
    setLastScanCount(null);
    try {
      const extracted = await extractDetailsFromPoster(imageSrc, {
        onProgress: setScanProgress,
      });

      let filledCount = 0;

      if (extracted.title && !title.trim()) {
        setTitle(extracted.title);
        filledCount += 1;
      }
      if (extracted.description && !description.trim()) {
        setDescription(extracted.description);
        filledCount += 1;
      }
      if (extracted.eventDate && !eventDate.trim()) {
        setEventDate(extracted.eventDate);
        filledCount += 1;
      }
      if (extracted.venue && !venue.trim()) {
        setVenue(extracted.venue);
        filledCount += 1;
      }
      if (extracted.registrationUrl && !registrationUrl.trim()) {
        setRegistrationUrl(extracted.registrationUrl);
        filledCount += 1;
      }
      if (extracted.skills?.length) {
        const merged = Array.from(new Set([...skills, ...extracted.skills]));
        if (merged.length > skills.length) {
          setSkills(merged);
          filledCount += 1;
        }
      }
      if (extracted.opportunityType) {
        const typeMap = {
          'Competition': 'competition',
          'Event': 'event',
          'Research Lab': 'capstone',
          'Capstone': 'capstone',
          'Job / Internship': 'opportunity',
        };
        const mapped = typeMap[extracted.opportunityType];
        if (mapped) setType(mapped);
      }

      setLastScanCount(filledCount);
      if (filledCount > 0) {
        showToast(`Auto-filled ${filledCount} field${filledCount > 1 ? 's' : ''} from poster!`, 'success');
      } else {
        showToast('Poster scanned — no empty fields needed updating.', 'info');
      }
    } catch {
      showToast('Could not read text from this poster image.', 'error');
    } finally {
      setScanningPoster(false);
      setScanProgress(0);
    }
  };

  const handlePosterUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file for the poster.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Poster image must be under 10 MB.', 'error');
      return;
    }
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1440,
        maxHeight: 1440,
        quality: 0.82,
      });
      setPosterUrl(compressed);
      setLastScanCount(null);
      if (autoScanOnUpload) {
        await handleScanPoster(compressed);
      }
    } catch {
      showToast('Could not process poster image.', 'error');
    }
  };

  const buildFormattedContent = () => {
    const lines = [];
    if (title.trim()) lines.push(title.trim());
    if (description.trim()) lines.push('', description.trim());

    const details = [];
    if (type === 'conference') details.push('📄 Track: Conference / Paper Presentation');
    if (eventDate.trim()) details.push(`📅 Date / Deadline: ${eventDate.trim()}`);
    if (venue.trim()) details.push(`📍 Venue / Mode: ${venue.trim()}`);
    if (targetBatches.trim()) details.push(`🎓 Eligible Batches: ${targetBatches.trim()}`);
    if (skills.length > 0) details.push(`🛠️ Skills: ${skills.join(', ')}`);
    if (registrationUrl.trim()) details.push(`🔗 Register / Details: ${registrationUrl.trim()}`);

    if (details.length > 0) {
      lines.push('', ...details);
    }
    return lines.join('\n');
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!type) {
      showToast('Please select an opportunity or event type.', 'error');
      return;
    }
    if (!title.trim() || !description.trim()) {
      showToast('Please enter both a title and description.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const formattedContent = buildFormattedContent();
      const tasks = [
        apiClient.post('/api/posts/create', {
          content: formattedContent,
          category: selectedMeta.category,
          visibility,
          media: posterUrl ? [{ url: posterUrl, type: 'image', name: 'poster.webp' }] : [],
        }),
      ];

      if (user?.role === 'faculty' && ['research-lab', 'capstone'].includes(type)) {
        tasks.push(
          apiClient.post('/api/campus/faculty/openings', {
            title: title.trim(),
            openingType: type,
            description: description.trim(),
            targetBatches: targetBatches.split(',').map((b) => b.trim()).filter(Boolean),
            requiredSkills: skills,
          })
        );
      }

      if (alsoPostToWall) {
        const wallHeader = wallNote.trim()
          ? `${wallNote.trim()}\n\n📢 ${selectedMeta.badgeLabel}: ${formattedContent}`
          : `📢 ${selectedMeta.badgeLabel}: ${formattedContent}`;
        tasks.push(
          apiClient.post('/api/posts/create', {
            content: wallHeader,
            category: 'update',
            visibility,
            media: posterUrl ? [{ url: posterUrl, type: 'image', name: 'poster.webp' }] : [],
          })
        );
      }

      const [postRes] = await Promise.all(tasks);
      if (postRes?.success) {
        showToast(
          alsoPostToWall
            ? 'Published to Launchpad & shared as a Campus Wall post!'
            : 'Published to Launchpad!'
        );
        onPublished?.(postRes.post);
        setTitle('');
        setDescription('');
        setEventDate('');
        setVenue('');
        setRegistrationUrl('');
        setTargetBatches('');
        setVisibility('public');
        setSkills([]);
        setPosterUrl('');
        setWallNote('');
        onClose?.();
      } else {
        showToast(postRes?.error || 'Could not publish opportunity.', 'error');
      }
    } catch (err) {
      showToast(err.data?.error || 'Failed to publish opportunity.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const initials = (user?.name || 'M')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-4 bg-slate-950/50 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 shadow-2xl overflow-hidden animate-slideUp"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#E5EAE7] dark:border-slate-800 bg-gradient-to-r from-[#F4FAF9] via-white to-[#F7F8F5] dark:from-slate-900 dark:to-slate-900 flex-shrink-0 space-y-2.5 lg:space-y-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#387E89] to-[#2D6D76] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                <Briefcase className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-[#26363A] dark:text-white leading-snug">
                  Create Opportunity or Event
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Add poster, schedule &amp; live preview
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Edit / Preview Switcher */}
          <div className="grid grid-cols-2 gap-1.5 lg:hidden rounded-xl bg-[#F2F6F5] dark:bg-slate-800 border border-[#DCE6E3] dark:border-slate-700 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMobileTab('edit')}
              className={`py-1.5 rounded-lg transition-all ${
                mobileTab === 'edit' ? 'bg-[#387E89] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Edit Details
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`py-1.5 rounded-lg inline-flex items-center justify-center gap-1.5 transition-all ${
                mobileTab === 'preview' ? 'bg-[#387E89] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" /> Live Preview
            </button>
          </div>
        </div>

        {/* Body: Form + Live Preview */}
        <form onSubmit={handlePublish} className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Form Inputs */}
          <div
            data-lenis-prevent
            className={`${
              mobileTab === 'edit' ? 'block' : 'hidden lg:block'
            } lg:col-span-7 overflow-y-auto no-scrollbar p-5 space-y-4 border-r border-[#E5EAE7] dark:border-slate-800`}
          >
            {/* Event / Opportunity Poster Image Upload + OCR Auto-Fill (First so users can auto-fill & edit below) */}
            <div className="space-y-2.5 rounded-2xl border border-[#CFE2DE] dark:border-slate-700 bg-gradient-to-br from-[#F2FAF8] via-white to-[#F4F8FB] dark:from-slate-800/60 dark:to-slate-900 p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#2D6D76] dark:text-[#8DD7CF] uppercase tracking-wider min-w-0">
                  <Sparkles className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                  <span className="truncate">Poster Upload &amp; Auto-Fill</span>
                </label>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoScanOnUpload}
                  onClick={() => setAutoScanOnUpload((prev) => !prev)}
                  className="inline-flex items-center gap-2 text-[11px] font-bold text-[#2D6D76] dark:text-slate-300 flex-shrink-0 whitespace-nowrap"
                >
                  <span>Auto-read</span>
                  <span
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      autoScanOnUpload ? 'bg-[#387E89]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                        autoScanOnUpload ? 'translate-x-4' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePosterUpload}
                className="hidden"
              />
              {posterUrl ? (
                <div className="space-y-2">
                  <div className="relative rounded-xl overflow-hidden border border-[#E5EAE7] dark:border-slate-700 bg-slate-50">
                    <img src={posterUrl} alt="Event poster" loading="lazy" decoding="async" className="w-full max-h-44 object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setPosterUrl('');
                        setLastScanCount(null);
                      }}
                      className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-black/65 hover:bg-black/85 text-white text-[11px] font-bold backdrop-blur-sm"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE5E1] bg-white dark:bg-slate-900 px-3 py-2">
                    <span className="text-[11px] text-[#4B6165] dark:text-slate-300 font-medium">
                      {scanningPoster
                        ? `Reading poster text… ${scanProgress}%`
                        : lastScanCount !== null
                          ? `Scanned (${lastScanCount} field${lastScanCount === 1 ? '' : 's'} auto-filled) — edit below`
                          : 'Extract title, date, venue, link & skills'}
                    </span>
                    <button
                      type="button"
                      disabled={scanningPoster}
                      onClick={() => handleScanPoster(posterUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#387E89] hover:bg-[#2F6A73] disabled:opacity-60 text-white text-[11px] font-bold transition-colors flex-shrink-0"
                    >
                      {scanningPoster ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {scanningPoster ? 'Scanning…' : 'Re-scan'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border-2 border-dashed border-[#CFE2DE] dark:border-slate-700 bg-white/80 dark:bg-slate-900/50 hover:bg-[#EBF5F3]/60 py-4 px-4 flex flex-col items-center justify-center gap-1 text-center transition-colors"
                >
                  <ImagePlus className="h-5 w-5 text-[#387E89]" />
                  <span className="text-xs font-bold text-[#26363A] dark:text-slate-200">
                    Upload Event Poster or Banner Image
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Automatically reads title, date, venue, link &amp; skills so you can edit below
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Type *</label>
                <MsgiSelect
                  value={type}
                  onChange={setType}
                  placeholder="Select type..."
                  options={TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label, sublabel: o.sublabel }))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Date / Deadline
                </label>
                <MsgiEventDatePicker
                  value={eventDate}
                  onChange={setEventDate}
                  placeholder="Select date or deadline..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Title *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. MSEC AI & NLP Research Lab — Spring Cohort"
                className="input-premium text-sm font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Description &amp; Details *
              </label>
              <textarea
                required
                rows={4}
                maxLength={2500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe expectations, agenda, team size, stipend/prizes, and how students can participate..."
                className="input-premium resize-none text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Registration / Event Website Link
                </label>
                <div className="relative">
                  <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#387E89]" />
                  <input
                    type="url"
                    value={registrationUrl}
                    onChange={(e) => setRegistrationUrl(e.target.value)}
                    placeholder="https://forms.gle/... or event website"
                    className="input-premium pl-9 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Venue / Mode
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#387E89]" />
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Seminar Hall 2 / Remote"
                    className="input-premium pl-9 text-sm"
                  />
                </div>
              </div>
            </div>

            {['faculty', 'admin'].includes(user?.role) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Eligible Batches (Optional)
                  </label>
                  <input
                    type="text"
                    value={targetBatches}
                    onChange={(e) => setTargetBatches(e.target.value)}
                    placeholder="e.g. 2025, 2026, All Batches"
                    className="input-premium text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Visibility
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F7F5] p-1 border border-[#DCE5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibility('public')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-bold transition-all ${
                        visibility === 'public'
                          ? 'bg-[#387E89] text-white shadow-sm'
                          : 'text-[#4B6165] hover:text-[#26363A]'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Entire Campus
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('department-only')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-bold transition-all ${
                        visibility === 'department-only'
                          ? 'bg-[#387E89] text-white shadow-sm'
                          : 'text-[#4B6165] hover:text-[#26363A]'
                      }`}
                    >
                      <Building className="h-3.5 w-3.5" />
                      {user?.department ? `${user.department} Only` : 'Own Dept Only'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Eligible Batches (Optional)
                </label>
                <input
                  type="text"
                  value={targetBatches}
                  onChange={(e) => setTargetBatches(e.target.value)}
                  placeholder="e.g. 2025, 2026, All Batches"
                  className="input-premium text-sm"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Required / Relevant Skills
              </label>
              <SkillTagInput skills={skills} onChange={setSkills} />
            </div>

            {/* Cross-post to Campus Wall Option */}
            <div className="rounded-2xl border border-[#CFE2DE] dark:border-slate-700 bg-gradient-to-br from-[#F2FAF8] via-white to-[#F4F8FB] dark:from-slate-800/70 dark:to-slate-900 p-3.5 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#EAF3F2] dark:bg-[#387E89]/20 border border-[#CFE2DE] dark:border-[#387E89]/40 flex items-center justify-center text-[#387E89] flex-shrink-0 mt-0.5">
                    <Globe className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#26363A] dark:text-white">
                      Also share on Campus Wall
                    </p>
                    <p className="text-[11px] text-[#4B6165] dark:text-slate-400 leading-relaxed mt-0.5">
                      Cross-posts this {type ? selectedMeta.badgeLabel.toLowerCase() : 'listing'} with all details &amp; poster to the Overview feed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={alsoPostToWall}
                  aria-label="Also share on Campus Wall"
                  onClick={() => setAlsoPostToWall((prev) => !prev)}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors mt-1 ${
                    alsoPostToWall ? 'bg-[#387E89]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      alsoPostToWall ? 'translate-x-4' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              {alsoPostToWall && (
                <input
                  type="text"
                  value={wallNote}
                  onChange={(e) => setWallNote(e.target.value)}
                  placeholder="Optional intro note for the Campus Wall post..."
                  className="w-full rounded-xl border border-[#CFE2DE] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#26363A] dark:text-white placeholder:text-slate-400 focus:border-[#387E89] focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Right: Live Feed Card Preview */}
          <div
            data-lenis-prevent
            className={`${
              mobileTab === 'preview' ? 'block' : 'hidden lg:block'
            } lg:col-span-5 overflow-y-auto no-scrollbar p-5 bg-[#F7F8F5]/80 dark:bg-slate-950/60 space-y-3`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#387E89]">
                <Eye className="h-3.5 w-3.5" /> Live Feed Preview
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#DCE5E1] px-2 py-0.5 text-[10px] font-semibold text-[#4B6165]">
                {visibility === 'department-only' ? (
                  <>
                    <Building className="h-3 w-3 text-[#387E89]" />
                    {user?.department ? `${user.department} Only` : 'Department Only'}
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3 text-[#387E89]" />
                    Entire Campus
                  </>
                )}
              </span>
            </div>

            <div className={`rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 border-l-[3px] ${ROLE_ACCENT_BORDER[user?.role] || 'border-l-[#387E89]'} p-4 shadow-sm space-y-3`}>
              {/* Preview Author Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user?.profilePhoto ? (
                    <img src={user.profilePhoto} alt="" decoding="async" className="w-9 h-9 rounded-full object-cover border border-[#E5EAE7]" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#387E89] text-white text-xs font-bold flex items-center justify-center">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <span className="text-xs font-bold text-[#26363A] dark:text-white truncate">
                          {user?.name || 'Faculty Member'}
                        </span>
                        <BadgeCheck
                          title="Verified MSEC Member"
                          className="h-4 w-4 fill-[#1D9BF0] text-white flex-shrink-0"
                        />
                      </span>
                      <span className={`text-[9px] font-bold border px-2 py-0.5 rounded-full ${getRoleColor(user?.role || 'faculty')}`}>
                        {getRoleLabel(user?.role || 'faculty')}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {[user?.department, user?.batch].filter(Boolean).join(' · ') || 'MSEC Campus'} · Just now
                    </p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border flex-shrink-0 ${selectedMeta.badgeCls}`}>
                  <SelectedTypeIcon className="h-3 w-3" />
                  {selectedMeta.badgeLabel}
                </span>
              </div>

              {/* Preview Title & Description */}
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#26363A] dark:text-white leading-snug">
                  {title.trim() || 'Your opportunity or event title will appear here'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line break-words">
                  {description.trim() || 'Add details about expectations, schedule, or eligibility to preview how your announcement looks.'}
                </p>
              </div>

              {/* Preview Metadata Chips */}
              {(eventDate || venue || targetBatches) && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {eventDate && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F7F8F5] border border-[#E5EAE7] text-[10px] font-semibold text-slate-600">
                      <Clock className="h-3 w-3 text-[#387E89]" /> {eventDate}
                    </span>
                  )}
                  {venue && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F7F8F5] border border-[#E5EAE7] text-[10px] font-semibold text-slate-600">
                      <MapPin className="h-3 w-3 text-[#E88B6B]" /> {venue}
                    </span>
                  )}
                  {targetBatches && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F7F8F5] border border-[#E5EAE7] text-[10px] font-semibold text-slate-600">
                      Batches: {targetBatches}
                    </span>
                  )}
                </div>
              )}

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {skills.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-lg bg-[#F4FAF9] border border-[#CFE2DE] text-[#2D6D76] text-[10px] font-semibold">
                      {s}
                    </span>
                  ))}
                </div>
              )}

              {posterUrl && (
                <div className="rounded-2xl overflow-hidden border border-[#E5EAE7]">
                  <img src={posterUrl} alt="Poster preview" decoding="async" className="w-full max-h-52 object-cover" />
                </div>
              )}

              {registrationUrl && (
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#387E89]/10 border border-[#387E89]/25 text-[#2D6D76] text-[11px] font-bold">
                    <ExternalLink className="h-3 w-3" /> Registration / Event Page
                  </span>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2.5 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#387E89] hover:bg-[#2D6D76] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting
              ? 'Publishing…'
              : visibility === 'department-only'
                ? `Publish to ${user?.department || 'Department'}`
                : 'Publish to Campus'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
