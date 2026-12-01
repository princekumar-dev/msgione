import { useState, useEffect } from 'react';
import { Briefcase, Plus } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import CreateComposerModal from '../components/CreateComposerModal.jsx';
import { PostsOnlySkeleton } from '../components/MsgiLoader.jsx';

export default function Jobs({ user }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/api/posts/feed?limit=40&category=opportunity', { cache: false });
      if (res.success) {
        setJobs(res.posts || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {loading ? (
        <PostsOnlySkeleton count={3} />
      ) : jobs.length === 0 ? (
        <GlassPanel padding="p-10 text-center">
          <div className="w-12 h-12 rounded-2xl msgi-pulse-rim text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
            <Briefcase className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">No job openings posted yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Share an internship, alumni referral, or project role with the MSEC community!
          </p>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="btn-royal text-white px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Share First Opportunity
          </button>
        </GlassPanel>
      ) : (
        <div className="space-y-4">
          {jobs.map((post) => (
            <PostCard key={post._id} post={post} currentUser={user} />
          ))}
        </div>
      )}

      <CreateComposerModal
        isOpen={composerOpen}
        onClose={() => setComposerOpen(false)}
        user={user}
        initialMode="post"
        initialCategory="opportunity"
        initialContent="💼 Referral / Internship Opportunity:\nRole & Company: \nEligible Batches: \nHow to apply:"
        onPostCreated={(newPost) => {
          if (newPost.category === 'opportunity') {
            setJobs((prev) => [newPost, ...prev]);
          }
        }}
      />
    </div>
  );
}
