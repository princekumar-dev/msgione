import { useState, useRef } from 'react';
import { Image as ImageIcon, Video as VideoIcon, Smile, X, Globe, Users, Building2, GraduationCap } from 'lucide-react';
import apiClient from '../utils/apiClient.js';

const EMOJIS = ['👍', '❤️', '🎉', '🙌', '💡', '😂', '🔥', '🎓', '👏', '🚀'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function CreatePost({ currentUser, onPostCreated, compact = false, placeholder }) {
  const [content, setContent] = useState('');
  const [media, setMedia] = useState([]);
  const [visibility, setVisibility] = useState('public');
  const [category, setCategory] = useState('update');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const initials = (currentUser?.name || currentUser?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleEmoji = (emoji) => {
    setContent((prev) => (prev ? `${prev} ${emoji}` : emoji));
    setEmojiPickerOpen(false);
  };

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setError(null);
    const added = [];
    for (const file of files) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setError('Only image and video files are supported.');
        continue;
      }
      if (isImage && file.size > MAX_IMAGE_BYTES) {
        setError(`Image "${file.name}" exceeds 5 MB limit.`);
        continue;
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        setError(`Video "${file.name}" exceeds 15 MB limit.`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        added.push({ url: dataUrl, type: isVideo ? 'video' : 'image', name: file.name });
      } catch {
        setError(`Could not load "${file.name}".`);
      }
    }
    if (added.length > 0) {
      setMedia((prev) => [...prev, ...added].slice(0, 6));
    }
  };

  const removeMedia = (index) => {
    setMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && media.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.post('/api/posts/create', {
        content: content.trim(),
        media: media.map((m) => ({ url: m.url, type: m.type })),
        visibility,
        category,
      });
      if (res.success) {
        setContent('');
        setMedia([]);
        setVisibility('public');
        setCategory('update');
        onPostCreated?.(res.post);
      } else {
        setError(res.error || 'Failed to create post');
      }
    } catch (err) {
      setError(err.data?.error || 'Failed to create post');
    } finally {
      setLoading(false);
    }
  };

  const visibilityOptions = [
    { id: 'public', label: 'Everyone', icon: Globe },
    { id: 'connections-only', label: 'Connections', icon: Users },
    { id: 'department-only', label: 'Department', icon: Building2 },
    { id: 'alumni-only', label: 'Alumni', icon: GraduationCap },
  ];

  const categoryOptions = [
    { id: 'update', label: 'Update' },
    { id: 'event', label: '📅 Event' },
    { id: 'opportunity', label: '💼 Opportunity' },
    { id: 'achievement', label: '🏆 Achievement' },
  ];

  return (
    <div className="p-4 sm:p-5">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex gap-3">
          {currentUser?.profilePhoto ? (
            <img
              src={currentUser.profilePhoto}
              alt={currentUser.name || 'User'}
              className="w-10 h-10 rounded-full border-2 border-violet-200 dark:border-violet-800 object-cover flex-shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-violet-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
              {initials}
            </div>
          )}

          <div className="flex-1 min-w-0 relative">
            <textarea
              className={`w-full ${compact ? 'min-h-[68px]' : 'min-h-[96px]'} rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-slate-900 dark:text-slate-100 placeholder-slate-400 text-sm leading-relaxed resize-none focus:border-violet-500 focus:outline-none`}
              placeholder={placeholder || `Share an update, photo, or video, ${currentUser?.name?.split(' ')[0] || 'friend'}...`}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />

            {emojiPickerOpen && (
              <div className="absolute right-0 top-full mt-1 z-30 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-glass-lg p-2 w-60">
                <div className="grid grid-cols-5 gap-1">
                  {EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleEmoji(em)}
                      className="p-1.5 rounded-lg text-lg transition-transform hover:scale-110 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {media.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {media.map((m, i) => (
              <div
                key={i}
                className="relative aspect-video rounded-2xl overflow-hidden group border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900"
              >
                {m.type === 'video' ? (
                  <video src={m.url} className="w-full h-full object-cover" controls />
                ) : (
                  <img src={m.url} className="w-full h-full object-cover" alt={m.name || 'upload'} />
                )}
                <button
                  type="button"
                  onClick={() => removeMedia(i)}
                  className="absolute top-1.5 right-1.5 bg-black/70 hover:bg-black text-white rounded-full p-1 transition-opacity"
                  aria-label="Remove media"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">Tag:</span>
          {categoryOptions.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                category === c.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-colors"
            >
              <ImageIcon className="h-4 w-4" /> Photo
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/20 hover:bg-rose-100 dark:hover:bg-rose-900/30 transition-colors"
            >
              <VideoIcon className="h-4 w-4" /> Video
            </button>
            <button
              type="button"
              onClick={() => setEmojiPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
            >
              <Smile className="h-4 w-4" /> Emoji
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              aria-label="Post visibility"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              {visibilityOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={loading || (!content.trim() && media.length === 0)}
              className="btn-royal text-white px-4 py-1.5 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
