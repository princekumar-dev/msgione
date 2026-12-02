import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Newspaper, Users } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import CreatePost from '../components/CreatePost.jsx';
import PostCard from '../components/PostCard.jsx';
import GlassPanel from '../components/GlassPanel.jsx';
import { PostsOnlySkeleton } from '../components/MsgiLoader.jsx';

export default function Feed({ user }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    loadPosts();
  }, [refreshKey]);

  const loadPosts = async () => {
    setLoadError(false);
    try {
      const res = await apiClient.get('/api/posts/feed?limit=50');
      if (res.success) {
        setPosts(res.posts || []);
      } else {
        setLoadError(true);
      }
    } catch (e) {
      console.error('Feed load error', e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const handlePostCreated = () => {
    setRefreshKey(k => k + 1);
  };

  if (loading) {
    return <PostsOnlySkeleton count={3} />;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#387E89]">MSGI ONE · MSEC</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#26363A] dark:text-white">Campus feed</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Updates and conversations from your campus community.</p>
      </div>

      <GlassPanel padding="p-0">
        <CreatePost currentUser={user} onPostCreated={handlePostCreated} />
      </GlassPanel>

      <div className="space-y-4">
        {loadError ? (
          <GlassPanel padding="p-8 text-center">
            <h2 className="font-bold text-base text-slate-900 dark:text-white mb-2">Your feed could not load</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Check your connection and try again.</p>
            <button type="button" onClick={() => setRefreshKey((key) => key + 1)} className="btn-royal text-white px-5 py-2 text-sm font-bold">
              Try again
            </button>
          </GlassPanel>
        ) : posts.length === 0 ? (
          <GlassPanel padding="p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#387E89]/10 text-[#387E89] flex items-center justify-center mx-auto mb-4">
              <Newspaper className="h-6 w-6" />
            </div>
            <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-2">Your campus feed is ready for its first post</h3>
            <p className="text-slate-500 dark:text-slate-400 mb-6 max-w-sm mx-auto">Connect with classmates and share an update to get the conversation started.</p>
            <Link to="/connections" className="btn-royal text-white px-5 py-2.5 inline-flex items-center gap-2 text-sm font-bold">
              <Users className="h-4 w-4" /> Find people <ArrowRight className="h-4 w-4" />
            </Link>
          </GlassPanel>
        ) : (
          posts.map(post => (
            <PostCard key={post._id} post={post} currentUser={user} />
          ))
        )}
      </div>
    </div>
  );
}
