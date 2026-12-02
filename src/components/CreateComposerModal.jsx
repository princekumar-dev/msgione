import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Image as ImageIcon,
  Video as VideoIcon,
  Smile,
  Globe,
  Users,
  Building2,
  GraduationCap,
  Heart,
  MessageCircle,
  Share2,
  Clock,
  Eye,
  FilePlus2,
  Camera,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

const EMOJIS = ['👍', '❤️', '🎉', '🙌', '💡', '😂', '🔥', '🎓', '👏', '🚀'];
const GRADIENTS = [
  'from-slate-900 via-blue-900 to-slate-800',
  'from-amber-500 via-orange-600 to-rose-600',
  'from-violet-700 via-purple-700 to-indigo-900',
  'from-emerald-600 via-teal-700 to-slate-900',
  'from-pink-600 via-rose-600 to-amber-500',
];

import { compressImageFile, readFileAsDataUrl } from '../utils/imageCompress.js';

export default function CreateComposerModal({
  isOpen,
  initialMode = 'post',
  initialCategory = 'update',
  initialContent = '',
  currentUser,
  onClose,
  onPostCreated,
  onStoryCreated,
}) {
  const { showToast } = useToast();
  const [mode, setMode] = useState(initialMode); // 'post' | 'story'

  // Post state
  const [content, setContent] = useState(initialContent);
  const [media, setMedia] = useState([]);
  const [visibility, setVisibility] = useState('public');
  const [category, setCategory] = useState(initialCategory);
  const [emojiOpen, setEmojiOpen] = useState(false);

  // Story state
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyMediaType, setStoryMediaType] = useState('text');
  const [storyCaption, setStoryCaption] = useState('');
  const [bgGradient, setBgGradient] = useState(GRADIENTS[0]);
  const [storyFilter, setStoryFilter] = useState('none');
  const [textPosition, setTextPosition] = useState('bottom');
  const [textCoords, setTextCoords] = useState({ x: 50, y: 82 });
  const [draggingText, setDraggingText] = useState(false);
  const [fitContain, setFitContain] = useState(false);
  const storyPreviewRef = useRef(null);

  const STORY_FILTERS = [
    { id: 'none', label: 'Normal', css: 'none' },
    { id: 'vivid', label: 'Vivid', css: 'saturate(1.45) contrast(1.08)' },
    { id: 'warm', label: 'Warm', css: 'sepia(0.28) saturate(1.25)' },
    { id: 'cool', label: 'Cool', css: 'hue-rotate(15deg) saturate(1.1) contrast(1.05)' },
    { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.15)' },
  ];
  const activeFilterCss = STORY_FILTERS.find((f) => f.id === storyFilter)?.css || 'none';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const postImageRef = useRef(null);
  const postVideoRef = useRef(null);
  const storyFileRef = useRef(null);

  if (!isOpen) return null;

  const authorName = currentUser?.name || 'Campus Member';
  const authorRole = currentUser?.role || 'student';
  const initials = authorName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handlePostFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setError(null);
    const added = [];
    for (const file of files) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) continue;
      if (isImage && file.size > 5 * 1024 * 1024) {
        setError(`Image "${file.name}" exceeds 5 MB limit.`);
        continue;
      }
      if (isVideo && file.size > 15 * 1024 * 1024) {
        setError(`Video "${file.name}" exceeds 15 MB limit.`);
        continue;
      }
      try {
        const url = isImage
          ? await compressImageFile(file, { maxWidth: 1440, maxHeight: 1440, quality: 0.82 })
          : await readFileAsDataUrl(file);
        added.push({ url, type: isVideo ? 'video' : 'image', name: file.name });
      } catch {
        setError(`Could not read "${file.name}".`);
      }
    }
    if (added.length > 0) setMedia((prev) => [...prev, ...added].slice(0, 6));
  };

  const handleStoryFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Story media must be under 10 MB.');
      return;
    }
    setError(null);
    try {
      const isVideo = file.type.startsWith('video/');
      const url = isVideo
        ? await readFileAsDataUrl(file)
        : await compressImageFile(file, { maxWidth: 1080, maxHeight: 1920, quality: 0.82 });
      setStoryMediaUrl(url);
      setStoryMediaType(isVideo ? 'video' : 'image');
    } catch {
      setError('Could not load story file.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (mode === 'post') {
      if (!content.trim() && media.length === 0) return;
      setLoading(true);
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
          setCategory('update');
          setVisibility('public');
          showToast('Post published to feed!');
          onPostCreated?.(res.post);
          onClose();
        } else {
          setError(res.error || 'Failed to publish post');
        }
      } catch (err) {
        setError(err.data?.error || 'Failed to publish post');
      } finally {
        setLoading(false);
      }
    } else {
      if (!storyMediaUrl && !storyCaption.trim()) return;
      setLoading(true);
      try {
        const res = await apiClient.post('/api/stories', {
          mediaUrl: storyMediaUrl,
          mediaType: storyMediaType,
          caption: storyCaption.trim(),
          bgGradient,
          filter: activeFilterCss,
          textPosition,
          textX: Math.round(textCoords.x),
          textY: Math.round(textCoords.y),
        });
        if (res.success && res.story) {
          setStoryMediaUrl('');
          setStoryMediaType('text');
          setStoryCaption('');
          setStoryFilter('none');
          setTextPosition('bottom');
          setTextCoords({ x: 50, y: 82 });
          showToast('MSGI Pulse shared for 24 hours!');
          onStoryCreated?.(res.story);
          onClose();
        } else {
          setError(res.error || 'Failed to share pulse');
        }
      } catch (err) {
        setError(err.data?.error || 'Failed to share pulse');
      } finally {
        setLoading(false);
      }
    }
  };

  const categoryMeta = {
    event: {
      label: '📅 Event',
      cls: 'bg-[#387E89]/10 text-[#387E89] border-[#387E89]/25',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] border-l-[3px] border-l-[#387E89]',
    },
    opportunity: {
      label: '💼 Opportunity',
      cls: 'bg-[#F1A78C]/20 text-[#8A4632] border-[#F1A78C]/45',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] border-l-[3px] border-l-[#F1A78C]',
    },
    achievement: {
      label: '🏆 Achievement',
      cls: 'bg-[#66C7C0]/18 text-[#245A62] border-[#66C7C0]/40',
      cardCls: 'bg-white dark:bg-slate-900 border-[#E5EAE7] border-l-[3px] border-l-[#66C7C0]',
    },
  };
  const tagBadge = categoryMeta[category];

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/60 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        data-lenis-prevent
        className="w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Single-Row Modal Header with Update / Pulse Switcher */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex-shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setMode('post');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                mode === 'post'
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5 flex-shrink-0" /> Share Update
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('story');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                mode === 'story'
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Camera className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" /> MSGI Pulse (24h)
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable 2-Column Body: Composer (Left) + Live Preview (Right) */}
        <form
          onSubmit={handleSubmit}
          data-lenis-prevent
          className="flex-1 overflow-y-auto overscroll-contain grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800"
        >
          {/* Left: Composer Controls */}
          <div className="lg:col-span-7 p-5 space-y-4">
            {mode === 'post' ? (
              <>
                <div className="relative">
                  <textarea
                    rows={4}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={`Share an update, photo, video, event, or opportunity, ${authorName.split(' ')[0]}...`}
                    className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 text-sm text-slate-900 dark:text-white resize-none focus:border-slate-400 focus:outline-none"
                  />
                  {emojiOpen && (
                    <div className="absolute right-2 top-full mt-1 z-20 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-2 grid grid-cols-5 gap-1">
                      {EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setContent((prev) => (prev ? `${prev} ${em}` : em));
                            setEmojiOpen(false);
                          }}
                          className="p-1.5 rounded-lg text-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tag Selector */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Tag:</span>
                  {[
                    { id: 'update', label: 'Update' },
                    ...(currentUser?.role !== 'student'
                      ? [
                          { id: 'event', label: '📅 Event' },
                          { id: 'opportunity', label: '💼 Opportunity' },
                        ]
                      : []),
                    { id: 'achievement', label: '🏆 Achievement' },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                        category === c.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Media Upload Buttons + Visibility */}
                <input ref={postImageRef} type="file" accept="image/*" multiple onChange={handlePostFiles} className="hidden" />
                <input ref={postVideoRef} type="file" accept="video/*" multiple onChange={handlePostFiles} className="hidden" />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => postImageRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                    >
                      <ImageIcon className="h-4 w-4" /> Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => postVideoRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100"
                    >
                      <VideoIcon className="h-4 w-4" /> Video
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmojiOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100"
                    >
                      <Smile className="h-4 w-4" /> Emoji
                    </button>
                  </div>

                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <option value="public">Everyone</option>
                    <option value="connections-only">Connections</option>
                    <option value="department-only">Department</option>
                    <option value="alumni-only">Alumni</option>
                  </select>
                </div>

                {media.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {media.map((m, i) => (
                      <div key={i} className="relative aspect-video rounded-xl overflow-hidden border border-slate-200">
                        {m.type === 'video' ? (
                          <video src={m.url} className="w-full h-full object-cover" />
                        ) : (
                          <img src={m.url} alt="" decoding="async" className="w-full h-full object-cover" />
                        )}
                        <button
                          type="button"
                          onClick={() => setMedia((prev) => prev.filter((_, idx) => idx !== i))}
                          className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-amber-500" />
                  MSGI Pulse appears in the top 24h Pulse bar and expires automatically after 24 hours.
                </p>

                <input
                  type="text"
                  maxLength={200}
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                  placeholder={storyMediaUrl ? 'Add a caption overlay...' : 'Write your 24h campus pulse...'}
                  className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-slate-400 focus:outline-none"
                />

                {/* Quick Stickers */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Stickers:</span>
                  {['🔥', '🎓', '✨', '🎉', '📍 Campus', '❤️'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStoryCaption((prev) => (prev ? `${prev} ${st}` : st))}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs hover:bg-slate-200 transition-colors"
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {/* Backdrop Gradient Selector (always available) */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Backdrop:</span>
                  {GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setBgGradient(g)}
                      className={`w-7 h-7 rounded-full bg-gradient-to-br ${g} transition-transform ${
                        bgGradient === g ? 'ring-2 ring-slate-900 dark:ring-white scale-110' : 'hover:scale-105'
                      }`}
                      aria-label="Select backdrop"
                    />
                  ))}
                </div>

                {/* Filters & Text Position when media is uploaded */}
                {storyMediaUrl && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-400 mr-1">Filter:</span>
                      {STORY_FILTERS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStoryFilter(f.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                            storyFilter === f.id
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400 mr-1">Text Pos:</span>
                        {[
                          { id: 'top', y: 18 },
                          { id: 'center', y: 50 },
                          { id: 'bottom', y: 82 },
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => {
                              setTextPosition(pos.id);
                              setTextCoords({ x: 50, y: pos.y });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                              textPosition === pos.id
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {pos.id}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setFitContain((v) => !v)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        {fitContain ? 'Fit: Full' : 'Fit: Fill'}
                      </button>
                    </div>
                  </div>
                )}

                <input ref={storyFileRef} type="file" accept="image/*,video/*" onChange={handleStoryFile} className="hidden" />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => storyFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                  >
                    <ImageIcon className="h-4 w-4 text-emerald-600" />
                    <VideoIcon className="h-4 w-4 text-rose-600" />
                    <span>Upload Photo / Video</span>
                  </button>
                  {storyMediaUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setStoryMediaUrl('');
                        setStoryMediaType('text');
                      }}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove Media
                    </button>
                  )}
                </div>
              </>
            )}

            {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={
                  loading ||
                  (mode === 'post' ? !content.trim() && media.length === 0 : !storyMediaUrl && !storyCaption.trim())
                }
                className="btn-royal text-white px-6 py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {loading ? 'Publishing…' : mode === 'post' ? 'Share Update' : 'Share Pulse'}
              </button>
            </div>
          </div>

          {/* Right: Live Preview */}
          <div className="lg:col-span-5 p-5 bg-slate-50/70 dark:bg-slate-950/50">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-slate-500" /> Live {mode === 'post' ? 'Update' : 'Pulse'} Preview
            </p>

            {mode === 'post' ? (
              <div
                className={`rounded-2xl border p-4 shadow-sm space-y-3 transition-colors ${
                  tagBadge
                    ? tagBadge.cardCls
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {currentUser?.profilePhoto ? (
                      <img src={currentUser.profilePhoto} alt="" decoding="async" className="w-9 h-9 rounded-full object-cover" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{authorName}</span>
                        <span className={`text-[9px] font-semibold border px-1.5 py-0.5 rounded-full ${getRoleColor(authorRole)}`}>
                          {getRoleLabel(authorRole)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400">Just now · {visibility}</p>
                    </div>
                  </div>
                  {tagBadge && (
                    <span className={`text-[9px] font-bold border px-2 py-0.5 rounded-full ${tagBadge.cls}`}>
                      {tagBadge.label}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">
                  {content.trim() || 'Your campus update preview will appear here...'}
                </p>

                {media.length > 0 && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 max-h-48">
                    {media[0].type === 'video' ? (
                      <video src={media[0].url} className="w-full h-44 object-cover" controls />
                    ) : (
                      <img src={media[0].url} alt="preview" decoding="async" className="w-full h-44 object-cover" />
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-400">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" /> Like</span>
                    <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> Comment</span>
                  </div>
                  <span className="flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> Share</span>
                </div>
              </div>
            ) : (
              <div
                ref={storyPreviewRef}
                onPointerMove={(e) => {
                  if (!draggingText || !storyPreviewRef.current) return;
                  const rect = storyPreviewRef.current.getBoundingClientRect();
                  const x = Math.max(12, Math.min(88, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
                  setTextCoords({ x, y });
                }}
                onPointerUp={() => setDraggingText(false)}
                onPointerLeave={() => setDraggingText(false)}
                className={`mx-auto w-44 sm:w-56 aspect-[9/14] rounded-3xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700 relative bg-gradient-to-br ${bgGradient} select-none`}
              >
                {storyMediaUrl ? (
                  storyMediaType === 'video' ? (
                    <video
                      src={storyMediaUrl}
                      style={{ filter: activeFilterCss }}
                      className={`w-full h-full ${fitContain ? 'object-contain' : 'object-cover'}`}
                      controls
                    />
                  ) : (
                    <img
                      src={storyMediaUrl}
                      alt="Story preview"
                      decoding="async"
                      style={{ filter: activeFilterCss }}
                      className={`w-full h-full pointer-events-none ${fitContain ? 'object-contain' : 'object-cover'}`}
                    />
                  )
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-5 text-center">
                    {!storyCaption && (
                      <p className="text-white/75 font-bold text-xs leading-relaxed">
                        Your 24h pulse preview...
                      </p>
                    )}
                  </div>
                )}
                {storyCaption && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingText(true);
                    }}
                    style={{ left: `${textCoords.x}%`, top: `${textCoords.y}%` }}
                    title="Drag text anywhere"
                    className={`absolute -translate-x-1/2 -translate-y-1/2 max-w-[85%] px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-sm text-white text-xs font-semibold text-center cursor-grab active:cursor-grabbing transition-shadow ${
                      draggingText ? 'ring-2 ring-amber-400 scale-105' : 'hover:ring-2 hover:ring-white/70'
                    }`}
                  >
                    {storyCaption}
                  </div>
                )}
                {storyCaption && (
                  <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/45 text-[9px] font-semibold text-white/90">
                    Drag text anywhere
                  </span>
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

