import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Check, X, Volume2, VolumeX, Bookmark } from 'lucide-react';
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
  const [isMuted, setIsMuted] = useState(true);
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
      cls: 'bg-[#387E89]/10 text-[#387E89] border-[#387E89]/25 dark:bg-[#387E89]/25 dark:text-[#66C7C0]',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 border-l-[3px] border-l-[#387E89]',
    },
    opportunity: {
      label: '💼 Opportunity',
      cls: 'bg-[#F1A78C]/20 text-[#8A4632] border-[#F1A78C]/45 dark:bg-[#F1A78C]/20 dark:text-[#F1A78C]',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 border-l-[3px] border-l-[#F1A78C]',
    },
    achievement: {
      label: '🏆 Achievement',
      cls: 'bg-[#66C7C0]/18 text-[#245A62] border-[#66C7C0]/40 dark:bg-[#66C7C0]/20 dark:text-[#66C7C0]',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] dark:border-slate-800 border-l-[3px] border-l-[#66C7C0]',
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
              className="w-10 h-10 rounded-full object-cover border-2 border-[#E5EAE7] dark:border-slate-700 flex-shrink-0"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0 ${
                authorRole === 'alumni'
                  ? 'bg-[#2D6D76]'
                  : authorRole === 'faculty'
                  ? 'bg-[#387E89]'
                  : 'bg-[#387E89]'
              }`}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-[#26363A] dark:text-white group-hover:text-[#387E89] transition-colors truncate">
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
        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed mb-3 whitespace-pre-line break-words">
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
                <div className="relative w-full h-full">
                  <video
                    src={m.url}
                    className="w-full h-full max-h-[480px] object-cover"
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
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleLike}
            className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${
              liked ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300 hover:text-rose-600'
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
          className={`p-1 rounded-lg transition-colors ${
            saved ? 'text-[#387E89]' : 'text-slate-600 dark:text-slate-300 hover:text-[#387E89]'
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
            className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </article>
  );
}
