import { useState, useRef } from 'react';
import { X, Image as ImageIcon, Video as VideoIcon, Clock, Sparkles } from 'lucide-react';
import apiClient from '../utils/apiClient.js';

const GRADIENTS = [
  'from-slate-900 via-blue-900 to-slate-800',
  'from-amber-500 via-orange-600 to-rose-600',
  'from-violet-700 via-purple-700 to-indigo-900',
  'from-emerald-600 via-teal-700 to-slate-900',
  'from-pink-600 via-rose-600 to-amber-500',
];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function CreateStoryModal({ isOpen, onClose, onStoryCreated }) {
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [caption, setCaption] = useState('');
  const [bgGradient, setBgGradient] = useState(GRADIENTS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  if (!isOpen) return null;

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Story media must be under 10 MB.');
      return;
    }
    setError(null);
    try {
      const url = await readFileAsDataUrl(file);
      setMediaUrl(url);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch {
      setError('Could not load selected file.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!mediaUrl && !caption.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.post('/api/stories', {
        mediaUrl,
        mediaType,
        caption: caption.trim(),
        bgGradient,
      });
      if (res.success && res.story) {
        setMediaUrl('');
        setMediaType('text');
        setCaption('');
        onStoryCreated?.(res.story);
        onClose();
      } else {
        setError(res.error || 'Failed to share story');
      }
    } catch (err) {
      setError(err.data?.error || 'Failed to share story');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-700">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-500" /> Add Campus Story
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Clock className="h-3 w-3" /> Visible for 24 hours · Use Posts for permanent updates
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Live Story Preview */}
          <div className="relative mx-auto w-56 aspect-[9/14] rounded-3xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700">
            {mediaUrl ? (
              mediaType === 'video' ? (
                <video src={mediaUrl} className="w-full h-full object-cover" controls />
              ) : (
                <img src={mediaUrl} alt="Story preview" className="w-full h-full object-cover" />
              )
            ) : (
              <div className={`w-full h-full bg-gradient-to-br ${bgGradient} flex items-center justify-center p-5 text-center`}>
                <p className="text-white font-bold text-sm leading-relaxed break-words">
                  {caption || 'Your 24h campus story preview...'}
                </p>
              </div>
            )}
            {mediaUrl && caption && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-center">
                <p className="text-white text-xs font-medium">{caption}</p>
              </div>
            )}
            {mediaUrl && (
              <button
                type="button"
                onClick={() => {
                  setMediaUrl('');
                  setMediaType('text');
                }}
                className="absolute top-2 right-2 bg-black/70 text-white rounded-full p-1"
                aria-label="Clear media"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Gradient Picker (for text stories) */}
          {!mediaUrl && (
            <div className="flex items-center justify-center gap-2">
              {GRADIENTS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setBgGradient(g)}
                  className={`w-7 h-7 rounded-full bg-gradient-to-br ${g} transition-transform ${
                    bgGradient === g ? 'ring-2 ring-slate-900 dark:ring-white scale-110' : ''
                  }`}
                  aria-label="Select story theme"
                />
              ))}
            </div>
          )}

          <input
            type="text"
            maxLength={200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={mediaUrl ? 'Add a short caption...' : 'Write a quick campus moment...'}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:border-slate-400 focus:outline-none"
          />

          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFile}
            className="hidden"
          />

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <ImageIcon className="h-4 w-4 text-emerald-600" />
              <VideoIcon className="h-4 w-4 text-rose-600" />
              <span>Photo / Video</span>
            </button>

            <button
              type="submit"
              disabled={loading || (!mediaUrl && !caption.trim())}
              className="btn-royal text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
            >
              {loading ? 'Sharing…' : 'Share Story'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

