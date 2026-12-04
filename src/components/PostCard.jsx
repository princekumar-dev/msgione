import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Check, X, Volume2, VolumeX, Bookmark, CalendarCheck, Send, Users, Calendar, Briefcase, Trophy, BadgeCheck, Cake, FileText } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { getRoleLabel, getRoleColor, isBirthdayToday } from '../utils/auth.js';
import { encryptText } from '../utils/e2ee.js';
import MsgiSwipeButton from './MsgiSwipeButton.jsx';

function renderHighlightedText(text, query) {
  if (!text || !query || !query.trim()) return text;
  const tokens = Array.from(
    new Set(query.trim().split(/\s+/).filter(Boolean))
  ).sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return text;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  return String(text)
    .split(regex)
    .map((part, i) =>
      i % 2 === 1 ? (
        <mark
          key={i}
          className="rounded-[5px] px-1 py-0.5 font-semibold bg-transparent bg-gradient-to-r from-[#66C7C0]/35 to-[#F1A78C]/40 dark:from-[#66C7C0]/40 dark:to-[#F1A78C]/40 text-[#17282C] dark:text-white ring-1 ring-[#66C7C0]/40 dark:ring-[#F1A78C]/35"
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
}

export default function PostCard({ post, currentUser, highlightQuery = '' }) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const currentUserId = currentUser?.id || currentUser?._id;
  const [liked, setLiked] = useState(() =>
    Array.isArray(post.likes) ? post.likes.some((id) => String(id) === String(currentUserId)) : false
  );
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [comments, setComments] = useState(post.comments || []);
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [isMuted, setIsMuted] = useState(true);
  const [rsvpCount, setRsvpCount] = useState(post.eventRsvpCount || 0);
  const [hasRsvped, setHasRsvped] = useState(Boolean(post.hasRsvped));
  const [rsvping, setRsvping] = useState(false);
  const [rsvpAttendees, setRsvpAttendees] = useState([]);
  const [showRsvpAttendees, setShowRsvpAttendees] = useState(false);
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(Boolean(post.hasApplied));
  const [applyError, setApplyError] = useState('');
  const storageKey = `msgione_saved_items_${currentUserId || 'guest'}`;
  const [saved, setSaved] = useState(() => {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(list) && list.some((item) => item._id === post._id);
    } catch {
      return false;
    }
  });

  const handleToggleSave = () => {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const arr = Array.isArray(list) ? list : [];
      const exists = arr.some((item) => item._id === post._id);
      const next = exists ? arr.filter((item) => item._id !== post._id) : [post, ...arr];
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(!exists);
      window.dispatchEvent(new CustomEvent('msgione:savedUpdated'));
      showToast(!exists ? 'Saved to Saved Posts' : 'Removed from Saved Posts');
    } catch {
      setSaved((s) => !s);
    }
  };

  const authorObj = typeof post.authorId === 'object' && post.authorId !== null ? post.authorId : null;
  const authorId = authorObj?._id || post.authorId;
  const authorName = authorObj?.name || post.authorName || 'Campus Member';
  const authorRole = authorObj?.role || post.authorRole || 'student';
  const authorPhoto = authorObj?.profilePhoto || post.authorPhoto || '';
  const authorMeta = [authorObj?.department, authorObj?.batch].filter(Boolean).join(' · ');
  const canApply = currentUser?.role === 'student' && post.category === 'opportunity' && authorRole === 'alumni';
  const canViewAttendees = currentUser?.role === 'admin' || String(authorId) === String(currentUserId);
  const opportunityLines = (post.content || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const opportunityTitle = post.title
    || opportunityLines.find((line) => /^(role\s*(?:&|and)\s*company|position|title)\s*:/i.test(line))?.replace(/^(role\s*(?:&|and)\s*company|position|title)\s*:\s*/i, '').trim()
    || opportunityLines[0]
    || 'Alumni opportunity';

  const handleRSVP = async () => {
    if (rsvping) return;
    setRsvping(true);
    try {
      const attending = !hasRsvped;
      const res = await apiClient.post(`/api/campus/events/${post._id}/rsvp`, { attending });
      if (!res.success) {
        showToast(res.error || 'Could not update your RSVP.', 'error');
        return;
      }
      setHasRsvped(res.attending);
      setRsvpCount(res.count);
      showToast(res.attending ? 'You are on the attendee list.' : 'Your RSVP was removed.');
    } catch (error) {
      showToast(error.data?.error || 'Could not update your RSVP.', 'error');
    } finally {
      setRsvping(false);
    }
  };

  const handleViewAttendees = async () => {
    if (showRsvpAttendees) {
      setShowRsvpAttendees(false);
      return;
    }
    setLoadingAttendees(true);
    try {
      const response = await apiClient.get(`/api/campus/events/${post._id}/rsvp`, { cache: false });
      if (!response.success) {
        showToast(response.error || 'Could not load event attendees.', 'error');
        return;
      }
      setRsvpCount(response.count || 0);
      setRsvpAttendees(response.attendees || []);
      setShowRsvpAttendees(true);
    } catch (error) {
      showToast(error.data?.error || 'Could not load event attendees.', 'error');
    } finally {
      setLoadingAttendees(false);
    }
  };

  const handleApply = async () => {
    if (!canApply || applying || applied) return;
    setApplying(true);
    setApplyError('');
    let messageSent = false;
    let conversationId = null;
    try {
      const status = await apiClient.get(`/api/campus/applications/${post._id}/status`, { cache: false });
      if (!status.success) throw new Error(status.error || 'Could not check application status.');
      if (status.applied) {
        setApplied(true);
        showToast('You have already shared your profile for this opportunity.', 'info');
        return;
      }

      const profileRes = await apiClient.get('/api/users/me', { cache: false });
      if (!profileRes.success || !profileRes.user) throw new Error(profileRes.error || 'Could not load your profile.');
      const profile = profileRes.user;
      const conversationRes = await apiClient.post('/api/messages/conversations', { participantId: authorId });
      if (!conversationRes.success || !conversationRes.conversation?._id) {
        throw new Error(conversationRes.error || 'Could not open a chat with the opportunity author.');
      }
      const conversation = conversationRes.conversation;
      conversationId = conversation._id;
      const participants = (conversation.participants || [currentUserId, authorId])
        .map((participant) => String(participant?._id || participant));
      const profileCard = [
        'MSGI ONE opportunity application',
        `Opportunity: ${opportunityTitle}`,
        `Applicant: ${profile.name || currentUser?.name || 'Student'}`,
        `Department: ${profile.department || 'Not provided'}`,
        `Batch: ${profile.batch || 'Not provided'}`,
        `Skills: ${(profile.skills || []).join(', ') || 'Not provided'}`,
        `Bio: ${profile.bio || 'Not provided'}`,
      ].join('\n');
      const encryptedText = await encryptText(profileCard, conversationId, participants);
      const messageRes = await apiClient.post(`/api/messages/conversation/${conversationId}/send`, {
        text: encryptedText,
        media: [],
      });
      if (!messageRes.success || !messageRes.message?._id) {
        throw new Error(messageRes.error || 'Could not send your profile card.');
      }
      messageSent = true;
      const applicationRes = await apiClient.post(`/api/campus/applications/${post._id}`, {
        conversationId,
        messageId: messageRes.message._id,
      });
      if (!applicationRes.success) {
        setApplyError(applicationRes.error || 'The profile card was sent, but the application could not be recorded.');
        showToast('Your profile was sent in chat, but the application status could not be saved.', 'error');
      } else {
        setApplied(true);
        showToast('Profile shared with the alumnus. Your chat is ready.');
      }
      navigate(`/messages/${conversationId}`);
    } catch (error) {
      if (messageSent && conversationId) {
        setApplyError('Your profile card was sent, but the application record could not be confirmed.');
        showToast('Your profile was sent in chat, but the application status could not be confirmed.', 'error');
        navigate(`/messages/${conversationId}`);
      } else {
        showToast(error.data?.error || error.message || 'Could not apply to this opportunity.', 'error');
      }
    } finally {
      setApplying(false);
    }
  };

  const initials = authorName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const timeAgo = (date) => {
    const d = new Date(date);
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return d.toLocaleDateString();
  };

  const handleLike = async () => {
    try {
      const res = await apiClient.post(`/api/posts/${post._id}/like`);
      if (res.success) {
        setLiked(res.liked);
        setLikeCount(res.likeCount);
      }
    } catch {
      // ignore transient error
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setCommenting(true);
    try {
      const res = await apiClient.post(`/api/posts/${post._id}/comment`, { text: newComment.trim() });
      if (res.success && res.comment) {
        setComments((prev) => [...prev, res.comment]);
        setNewComment('');
        setShowComments(true);
      }
    } catch {
      // ignore
    } finally {
      setCommenting(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/dashboard`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${authorName} on MSGI ONE`,
          text: post.content || 'Check out this post on MSGI ONE',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // user cancelled or share unavailable; fall back to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('Post link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const roleBorderCls =
    authorRole === 'faculty' || authorRole === 'admin'
      ? 'border-l-[3px] border-l-[#387E89]'
      : authorRole === 'alumni'
        ? 'border-l-[3px] border-l-[#D97745]'
        : 'border-l-[3px] border-l-[#4F6D7A]';

  const resolveCategoryBadge = () => {
    const text = post.content || '';
    if (post.category === 'event') {
      if (/\b(conference|paper presentation|call for papers|cfp|symposium|journal|ieee|springer)\b/i.test(text)) {
        return {
          label: 'Conference / Paper',
          icon: FileText,
          cls: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 shadow-[0_1px_3px_rgba(192,38,211,0.08)] dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:border-fuchsia-800',
          cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
        };
      }
      if (/\b(hackathon|competition|contest|challenge|olympiad|ideathon|datathon|ctf|prize)\b/i.test(text)) {
        return {
          label: 'Competition',
          icon: Trophy,
          cls: 'bg-amber-50 text-amber-800 border-amber-300 shadow-[0_1px_3px_rgba(217,119,6,0.1)] dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
          cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
        };
      }
      return {
        label: 'Campus Event',
        icon: Calendar,
        cls: 'bg-violet-50 text-violet-700 border-violet-200 shadow-[0_1px_3px_rgba(109,40,217,0.08)] dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
        cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
      };
    }
    if (post.category === 'opportunity') {
      if (/\b(capstone|project role|research lab|faculty lab|lab opening)\b/i.test(text)) {
        return {
          label: 'Project / Capstone',
          icon: Briefcase,
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 shadow-[0_1px_3px_rgba(79,70,229,0.08)] dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
          cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
        };
      }
      return {
        label: 'Job / Internship',
        icon: Briefcase,
        cls: 'bg-sky-50 text-sky-700 border-sky-200 shadow-[0_1px_3px_rgba(14,165,233,0.08)] dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
        cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
      };
    }
    if (post.category === 'achievement') {
      return {
        label: 'Achievement',
        icon: Trophy,
        cls: 'bg-rose-50 text-rose-700 border-rose-200 shadow-[0_1px_3px_rgba(225,29,72,0.08)] dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
        cardCls: `bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 ${roleBorderCls}`,
      };
    }
    return null;
  };
  const tagInfo = resolveCategoryBadge();
  const TagIcon = tagInfo?.icon;
  const isVerifiedAuthor = ['faculty', 'alumni', 'admin'].includes(authorRole) || Boolean(authorObj?.emailVerified);
  const authorBirthdayToday = isBirthdayToday(authorObj?.dateOfBirth);

  return (
    <article
      className={`rounded-3xl border p-4 sm:p-5 shadow-sm transition-shadow hover:shadow-md ${tagInfo ? tagInfo.cardCls : 'glass-panel'
        }`}
    >
      {/* Author Header */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <Link to={authorId ? `/profile/${authorId}` : '#'} className="flex flex-1 items-center gap-3 min-w-0 group">
          {authorPhoto ? (
            <img
              src={authorPhoto}
              alt={authorName}
              loading="lazy"
              decoding="async"
              className="w-10 h-10 rounded-full object-cover border-2 border-[#E5EAE7] dark:border-slate-700 flex-shrink-0"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0 ${authorRole === 'alumni'
                  ? 'bg-[#2D6D76]'
                  : authorRole === 'faculty'
                    ? 'bg-[#387E89]'
                    : 'bg-[#387E89]'
                }`}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 min-w-0">
                <span className="text-sm font-bold text-[#26363A] dark:text-white group-hover:text-[#387E89] transition-colors truncate">
                  {renderHighlightedText(authorName, highlightQuery)}
                </span>
                {isVerifiedAuthor && (
                  <span
                    title="Verified MSEC Member"
                    aria-label="Verified MSEC Member"
                    className="inline-flex items-center flex-shrink-0"
                  >
                    <BadgeCheck className="h-4 w-4 fill-[#1D9BF0] text-white" />
                  </span>
                )}
              </span>
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold border px-2.5 py-0.5 rounded-full flex-shrink-0 ${getRoleColor(authorRole)}`}>
                {getRoleLabel(authorRole)}
              </span>
              {authorBirthdayToday && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0 bg-gradient-to-r from-[#FFF5F8] to-[#FCE7F3] text-[#A83B6B] border border-[#F5C6D6] shadow-[0_1px_4px_rgba(236,124,168,0.16)]">
                  <Cake className="h-3 w-3 text-[#E56997]" /> Birthday
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {authorMeta ? (
                <>
                  {renderHighlightedText(authorMeta, highlightQuery)}
                  {' · '}
                </>
              ) : (
                ''
              )}
              {timeAgo(post.createdAt)}
            </p>
          </div>
        </Link>
        {tagInfo && (
          <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold border px-2.5 py-1 rounded-full flex-shrink-0 ${tagInfo.cls}`}>
            {TagIcon && <TagIcon className="h-3 w-3" />}
            {tagInfo.label}
          </span>
        )}
      </div>

      {/* Caption / Text */}
      {post.content && (
        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed mb-3 whitespace-pre-line break-words">
          {renderHighlightedText(post.content, highlightQuery)}
        </p>
      )}

      {/* Media (Images & Videos) */}
      {post.media?.length > 0 && (
        <div
          className={`grid gap-2 mb-3 ${post.media.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
        >
          {post.media.map((m, i) => (
            <div
              key={i}
              className={`relative rounded-2xl overflow-hidden bg-slate-100/90 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70 ${post.media.length === 1 ? 'flex items-center justify-center' : 'aspect-square'
                }`}
            >
              {m.type === 'video' ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <video
                    src={m.url}
                    className={post.media.length === 1 ? 'w-full h-auto max-h-[540px] object-contain' : 'w-full h-full object-cover'}
                    autoPlay
                    muted={isMuted}
                    loop
                    playsInline
                    onClick={(e) => {
                      const vid = e.currentTarget;
                      if (vid.paused) vid.play();
                      else vid.pause();
                    }}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMuted((prev) => !prev);
                    }}
                    aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                    className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/80 transition-colors shadow-md"
                  >
                    {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
              ) : (
                <img
                  src={m.url}
                  loading="lazy"
                  decoding="async"
                  onClick={() => setLightboxUrl(m.url)}
                  className={`${
                    post.media.length === 1
                      ? 'w-full h-auto max-h-[540px] object-contain'
                      : 'w-full h-full object-cover'
                  } cursor-pointer hover:scale-[1.01] transition-transform`}
                  alt="Post media"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {(canApply || post.category === 'event') && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7F8F5] px-3 py-2.5 dark:bg-slate-800/60">
          {post.category === 'event' && (
            hasRsvped ? (
              <button
                type="button"
                onClick={handleRSVP}
                disabled={rsvping}
                className="inline-flex items-center gap-1.5 h-9 rounded-full px-3.5 text-xs font-bold bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100/70 transition-colors disabled:opacity-60 dark:from-emerald-950/40 dark:to-teal-950/30 dark:border-emerald-800 dark:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
                {rsvping ? 'Updating…' : 'Attending · Tap to cancel'}
              </button>
            ) : (
              <MsgiSwipeButton
                onConfirm={handleRSVP}
                label="Slide to RSVP"
                confirmLabel="Release to Attend"
                loadingLabel="Updating…"
                loading={rsvping}
                icon={CalendarCheck}
                variant="project"
                className="flex-1 sm:flex-initial min-w-[185px] sm:min-w-[215px]"
              />
            )
          )}
          {post.category === 'event' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{rsvpCount} attending</span>
              {canViewAttendees && (
                <button
                  type="button"
                  onClick={handleViewAttendees}
                  disabled={loadingAttendees}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D7E4E1] px-2 py-1 text-[10px] font-bold text-[#2D6D76] disabled:opacity-60 dark:border-slate-700 dark:text-[#8DD7CF]"
                >
                  <Users className="h-3 w-3" /> {loadingAttendees ? 'Loading…' : showRsvpAttendees ? 'Hide list' : 'Attendees'}
                </button>
              )}
            </div>
          )}
          {canApply && (
            <div className="flex flex-col items-start gap-1 w-full sm:w-auto">
              <MsgiSwipeButton
                onConfirm={handleApply}
                label="Slide to Apply · Share"
                confirmLabel="Release to Share Profile"
                loadingLabel="Sharing profile…"
                completedLabel="Profile shared"
                loading={applying}
                completed={applied}
                icon={Send}
              />
              {applyError && <p className="max-w-xs text-[10px] text-amber-700 dark:text-amber-300">{applyError}</p>}
            </div>
          )}
        </div>
      )}
      {showRsvpAttendees && (
        <div className="mb-3 rounded-2xl border border-[#E5EAE7] bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Event attendees</p>
          {rsvpAttendees.length ? (
            <div className="flex flex-wrap gap-1.5">
              {rsvpAttendees.map((attendee) => (
                <span key={attendee._id} className="rounded-full bg-[#F1F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#2D6D76] dark:bg-slate-800 dark:text-[#8DD7CF]">
                  {attendee.userId?.name || 'Campus member'}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">No RSVPs yet.</p>
          )}
        </div>
      )}

      {/* Engagement Bar */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleLike}
            className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${liked ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300 hover:text-rose-600'
              }`}
          >
            <Heart className={`h-5 w-5 ${liked ? 'fill-rose-600 text-rose-600' : ''}`} />
            <span>{likeCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-indigo-600 transition-colors"
          >
            <MessageCircle className="h-5 w-5" />
            <span>{comments.length}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-[#387E89] transition-colors"
          >
            {copied ? <Check className="h-5 w-5 text-emerald-600" /> : <Share2 className="h-5 w-5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleSave}
          aria-label="Save post"
          className={`p-1 rounded-lg transition-colors ${saved ? 'text-[#387E89]' : 'text-slate-600 dark:text-slate-300 hover:text-[#387E89]'
            }`}
        >
          <Bookmark className={`h-5 w-5 ${saved ? 'fill-[#387E89] text-[#387E89]' : ''}`} />
        </button>
      </div>

      {/* Comments Section */}
      {showComments && (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <form onSubmit={handleComment} className="flex gap-2">
            <input
              type="text"
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <button
              type="submit"
              disabled={commenting || !newComment.trim()}
              className="btn-royal text-white px-3 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              {commenting ? '…' : 'Post'}
            </button>
          </form>

          {comments.length > 0 && (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {comments.map((c, i) => (
                <div key={c._id || i} className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/40 px-3 py-2">
                  <div className="w-6 h-6 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    {(c.userName || 'U')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{c.userName}</span>
                      {c.userRole && (
                        <span className="text-[10px] text-slate-400">{getRoleLabel(c.userRole)}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 break-words">{c.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close image"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full view"
            decoding="async"
            className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </article>
  );
}
