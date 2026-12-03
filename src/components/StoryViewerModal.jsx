import { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Trash2, Heart, Send } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { getRoleLabel } from '../utils/auth.js';

export default function StoryViewerModal({
  stories,
  activeIndex,
  currentUser,
  onChangeIndex,
  onStoryViewed,
  onDeleteStory,
  onClose,
}) {
  const { showToast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [likedMap, setLikedMap] = useState({});
  const story = activeIndex !== null && activeIndex >= 0 ? stories[activeIndex] : null;

  const currentUserId = currentUser?.id || currentUser?._id;
  const authorObj =
    story && typeof story.authorId === 'object' && story.authorId !== null ? story.authorId : null;
  const authorId = authorObj?._id || story?.authorId;
  const isMine = Boolean(currentUserId && authorId && String(authorId) === String(currentUserId));

  // Mark story viewed when opened & preload next story media (IG-style instant swipe)
  useEffect(() => {
    if (!story?._id) return;
    onStoryViewed?.(story._id);
    apiClient.post(`/api/stories/${story._id}/view`).catch(() => {});
    setReplyText('');

    const nextStory = activeIndex < stories.length - 1 ? stories[activeIndex + 1] : null;
    if (nextStory?.mediaUrl && nextStory.mediaType !== 'video') {
      const preload = new Image();
      preload.src = nextStory.mediaUrl;
    }
  }, [story?._id, activeIndex, stories]);

  // Keyboard navigation
  useEffect(() => {
    if (!story) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        if (activeIndex < stories.length - 1) onChangeIndex(activeIndex + 1);
        else onClose();
      }
      if (e.key === 'ArrowLeft' && activeIndex > 0) onChangeIndex(activeIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [story, activeIndex, stories.length, onChangeIndex, onClose]);

  if (!story) return null;

  const authorName = story.authorName || authorObj?.name || 'Campus Member';
  const authorRole = story.authorRole || authorObj?.role || 'student';
  const initials = authorName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isLiked =
    likedMap[story._id] !== undefined
      ? likedMap[story._id]
      : Array.isArray(story.likes) && story.likes.some((id) => String(id) === String(currentUserId));

  const goNext = () => {
    if (activeIndex < stories.length - 1) {
      onChangeIndex(activeIndex + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (activeIndex > 0) {
      onChangeIndex(activeIndex - 1);
    }
  };

  const handleTapStory = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.3) goPrev();
    else goNext();
  };

  const handleLike = async () => {
    if (!story._id) return;
    const nextLiked = !isLiked;
    setLikedMap((prev) => ({ ...prev, [story._id]: nextLiked }));
    try {
      await apiClient.post(`/api/stories/${story._id}/like`);
    } catch {
      setLikedMap((prev) => ({ ...prev, [story._id]: !nextLiked }));
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!story._id || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await apiClient.post(`/api/stories/${story._id}/reply`, {
        text: replyText.trim(),
      });
      if (res.success) {
        setReplyText('');
        showToast(`Reply sent to ${authorName.split(' ')[0]}'s chat!`);
      } else {
        showToast(res.error || 'Failed to send reply', 'error');
      }
    } catch (err) {
      showToast(err.data?.error || 'Failed to send reply', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDelete = async () => {
    if (!story._id || deleting) return;
    setDeleting(true);
    try {
      const res = await apiClient.del(`/api/stories/${story._id}`);
      if (res.success) {
        showToast('Pulse deleted');
        onDeleteStory?.(story._id);
      } else {
        showToast(res.error || 'Could not delete pulse', 'error');
      }
    } catch {
      showToast('Could not delete pulse', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 p-3 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm aspect-[9/16] max-h-[90dvh] rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-slate-900 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Bars */}
        <div className="absolute top-3 inset-x-3 z-20 flex gap-1 pointer-events-none">
          {stories.map((s, idx) => (
            <div key={s._id || idx} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  idx <= activeIndex ? 'w-full bg-white' : 'w-0'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Author Header */}
        <div className="absolute top-6 inset-x-3 z-20 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur text-white text-xs font-bold flex items-center justify-center border border-white/30">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{authorName}</p>
              <p className="text-[10px] text-white/75">{getRoleLabel(authorRole)} · 24h Pulse</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {isMine && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="p-1.5 rounded-full bg-rose-600/80 text-white hover:bg-rose-600 disabled:opacity-50"
                aria-label="Delete story"
                title="Delete story"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60"
              aria-label="Close story"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tap-to-navigate Story Body */}
        <div
          onClick={handleTapStory}
          className={`relative flex-1 w-full h-full cursor-pointer bg-gradient-to-br ${
            story.bgGradient || 'from-slate-900 via-violet-900 to-slate-800'
          }`}
        >
          {story.mediaUrl ? (
            story.mediaType === 'video' ? (
              <video
                src={story.mediaUrl}
                style={{ filter: story.filter || 'none' }}
                className="w-full h-full object-contain"
                autoPlay
                playsInline
                onEnded={goNext}
              />
            ) : (
              <img
                src={story.mediaUrl}
                alt={story.caption || authorName}
                decoding="async"
                style={{ filter: story.filter || 'none' }}
                className="w-full h-full object-contain select-none"
              />
            )
          ) : null}

          {story.caption && (
            <div
              style={{
                left: `${typeof story.textX === 'number' ? story.textX : 50}%`,
                top: `${
                  typeof story.textY === 'number'
                    ? story.textY
                    : story.textPosition === 'top'
                    ? 18
                    : story.textPosition === 'center'
                    ? 50
                    : 78
                }%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 max-w-[85%] px-3.5 py-2 rounded-2xl bg-black/50 backdrop-blur-sm text-white text-sm font-semibold text-center shadow-lg"
            >
              {story.caption}
            </div>
          )}
        </div>

        {/* Prev / Next Controls */}
        {activeIndex > 0 && (
          <button
            type="button"
            onClick={goPrev}
            className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
            aria-label="Previous story"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {activeIndex < stories.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
            aria-label="Next story"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Bottom Like & Reply-to-Chat Bar (for other people's stories) */}
        {!isMine && (
          <form
            onSubmit={handleReply}
            className="absolute bottom-0 inset-x-0 z-20 p-3 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex items-center gap-2"
          >
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${authorName.split(' ')[0]}...`}
              className="flex-1 rounded-full bg-white/15 backdrop-blur border border-white/25 px-4 py-2 text-xs text-white placeholder-white/70 focus:outline-none focus:border-white"
            />
            <button
              type="button"
              onClick={handleLike}
              className="p-2 rounded-full bg-white/15 backdrop-blur border border-white/20 text-white hover:bg-white/25 transition-colors"
              aria-label="Like story"
            >
              <Heart className={`h-4 w-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
            <button
              type="submit"
              disabled={sendingReply || !replyText.trim()}
              className="p-2 rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors"
              aria-label="Send reply to chat"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
