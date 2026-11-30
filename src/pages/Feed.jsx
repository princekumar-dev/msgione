import { useState, useEffect } from 'react';
import apiClient from '../utils/apiClient.js';
import CreatePost from '../components/CreatePost.jsx';
import PostCard from '../components/PostCard.jsx';
import GlassPanel from '../components/GlassPanel.jsx';

export default function Feed({ user }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    loadPosts();
  }, [refreshKey]);

  const loadPosts = async () => {
    try {
      const res = await apiClient.get('/api/posts/feed?limit=50');
      if (res.success) setPosts(res.posts || []);
    } catch (e) {
      console.error('Feed load error', e);
    } finally {
      setLoading(false);
    }
  };

  const handlePostCreated = () => {
    setRefreshKey(k => k + 1);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[500px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-violet-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <GlassPanel padding="p-0">
        <CreatePost currentUser={user} onPostCreated={handlePostCreated} />
      </GlassPanel>

      <div className="space-y-0">
        {posts.length === 0 ? (
          <GlassPanel padding="p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-violet-50 dark:bg-violet-900/30 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">📭</span>
            </div>
            <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-2">Your feed is empty</h3>
            <p className="text-slate-500 dark:text-slate-400 mb-6 max-w-sm mx-auto">Connect with people to see their posts here. Start by building your network!</p>
            <button onClick={() => window.location.href = '/connections'} className="btn-royal text-white px-6 py-2">Find Connections</button>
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
