import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ArrowLeft } from 'lucide-react';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';

export default function Saved({ user }) {
  const currentUserId = user?.id || user?._id || 'guest';
  const storageKey = `msgione_saved_items_${currentUserId}`;
  const [savedPosts, setSavedPosts] = useState([]);

  const loadSaved = useCallback(() => {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
      setSavedPosts(Array.isArray(list) ? list : []);
    } catch {
      setSavedPosts([]);
    }
  }, [storageKey]);

  useEffect(() => {
    loadSaved();
    window.addEventListener('msgione:savedUpdated', loadSaved);
    return () => window.removeEventListener('msgione:savedUpdated', loadSaved);
  }, [loadSaved]);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#387E89]/10 text-[#387E89] flex items-center justify-center flex-shrink-0">
            <Bookmark className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-black text-[#26363A] dark:text-white flex items-center gap-2">
              Saved Posts
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#387E89]/10 text-[#387E89]">
                {savedPosts.length}
              </span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Bookmarked campus updates, events &amp; opportunities
            </p>
          </div>
        </div>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5EAE7] text-xs font-bold text-[#26363A] hover:bg-[#F7F8F5] flex-shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Feed
        </Link>
      </div>

      {savedPosts.length === 0 ? (
        <GlassPanel padding="p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#387E89]/10 text-[#387E89] flex items-center justify-center mx-auto mb-3">
            <Bookmark className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-sm text-[#26363A] dark:text-white mb-1">No saved posts yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Tap the Bookmark icon on any update, event, or job opportunity to save it here.
          </p>
          <Link to="/dashboard" className="btn-royal text-white px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5">
            Explore Campus Wall
          </Link>
        </GlassPanel>
      ) : (
        <div className="space-y-4">
          {savedPosts.map((post) => (
            <PostCard key={post._id} post={post} currentUser={user} />
          ))}
        </div>
      )}
    </div>
  );
}
