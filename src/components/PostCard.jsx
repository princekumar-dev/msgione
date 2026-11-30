import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Check, X } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

export default function PostCard({ post, currentUser }) {
  const { showToast } = useToast();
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

  const authorObj = typeof post.authorId === 'object' && post.authorId !== null ? post.authorId : null;
  const authorId = authorObj?._id || post.authorId;
  const authorName = post.authorName || authorObj?.name || 'Campus Member';
  const authorRole = post.authorRole || authorObj?.role || 'student';
  const authorPhoto = post.authorPhoto || authorObj?.profilePhoto || '';
  const authorMeta = [authorObj?.department, authorObj?.batch].filter(Boolean).join(' · ');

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

  const categoryMeta = {
    event: {
      label: '📅 Event',
      cls: 'bg-sky-100/80 text-sky-800 border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-800',
      cardCls: 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200/90 dark:border-sky-800/60 border-l-4 border-l-sky-500',
    },
    opportunity: {
      label: '💼 Opportunity',
      cls: 'bg-amber-100/80 text-amber-900 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800',
      cardCls: 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200/90 dark:border-amber-800/60 border-l-4 border-l-amber-500',
    },
    achievement: {
      label: '🏆 Achievement',
      cls: 'bg-emerald-100/80 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800',
      cardCls: 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/90 dark:border-emerald-800/60 border-l-4 border-l-emerald-500',
    },
  };
  const tagInfo = post.category && categoryMeta[post.category];

  return (
    <article
      className={`rounded-3xl border p-4 sm:p-5 shadow-sm transition-shadow hover:shadow-md ${
        tagInfo ? tagInfo.cardCls : 'glass-panel'
      }`}
    >
      {/* Author Header */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <Link to={authorId ? `/profile/${authorId}` : '#'} className="flex items-center gap-3 min-w-0 group">
          {authorPhoto ? (
            <img
              src={authorPhoto}
              alt={authorName}
              className="w-10 h-10 rounded-full object-cover border-2 border-violet-200 dark:border-violet-800 flex-shrink-0"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0 ${
                authorRole === 'alumni'
                  ? 'brand-gold-gradient'
                  : authorRole === 'faculty'
                  ? 'royal-gradient'
                  : 'bg-violet-600'
              }`}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-violet-600 transition-colors truncate">
                {authorName}
              </span>
              <span className={`text-[10px] font-semibold border px-2 py-0.5 rounded-full ${getRoleColor(authorRole)}`}>
                {getRoleLabel(authorRole)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {authorMeta ? `${authorMeta} · ` : ''}
              {timeAgo(post.createdAt)}
            </p>
          </div>
        </Link>
        {tagInfo && (
          <span className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full flex-shrink-0 ${tagInfo.cls}`}>
            {tagInfo.label}
          </span>
        )}
      </div>

      {/* Caption / Text */}
      {post.content && (
        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed mb-3 whitespace-pre-line">
          {post.content}
        </p>
      )}

      {/* Media (Images & Videos) */}
      {post.media?.length > 0 && (
        <div
          className={`grid gap-2 mb-3 ${
            post.media.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {post.media.map((m, i) => (
            <div
              key={i}
              className={`relative rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70 ${
                post.media.length === 1 ? 'max-h-[480px]' : 'aspect-square'
              }`}
            >
              {m.type === 'video' ? (
                <video src={m.url} className="w-full h-full max-h-[480px] object-cover" controls playsInline />
              ) : (
                <img
                  src={m.url}
                  onClick={() => setLightboxUrl(m.url)}
                  className="w-full h-full max-h-[480px] object-cover cursor-pointer hover:scale-[1.01] transition-transform"
                  alt="Post media"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Engagement Bar */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={handleLike}
            className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${
              liked ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${liked ? 'fill-rose-600 text-rose-600' : ''}`} />
            <span>{likeCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-violet-600 transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{comments.length}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-violet-600 transition-colors"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
          <span>{copied ? 'Copied' : 'Share'}</span>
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
            className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </article>
  );
}
