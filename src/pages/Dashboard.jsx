import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  MessageSquare,
  Cake,
  Plus,
  UserPlus,
  Check,
  Newspaper,
  Compass,
  Briefcase,
  FlaskConical,
  Megaphone,
  Award,
  Calendar,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import CreateComposerModal from '../components/CreateComposerModal.jsx';
import StoryViewerModal from '../components/StoryViewerModal.jsx';
import { getRoleLabel, getRoleColor, getRoleTheme } from '../utils/auth.js';

const FEED_TABS = [
  { id: 'all', label: 'Campus Wall' },
  { id: 'student', label: 'Students' },
  { id: 'faculty', label: 'Faculty' },
  { id: 'alumni', label: 'Alumni' },
  { id: 'event', label: '📅 Events' },
  { id: 'opportunity', label: '💼 Opportunities' },
  { id: 'achievement', label: '🏆 Achievements' },
  { id: 'connections', label: 'My Network' },
];

export default function Dashboard({ user }) {
  const [profile, setProfile] = useState(user);
  const [posts, setPosts] = useState([]);
  const [connectionsCount, setConnectionsCount] = useState(0);
  const [todaysBirthdays, setTodaysBirthdays] = useState([]);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [stories, setStories] = useState([]);
  const [viewedStoryIds, setViewedStoryIds] = useState({});
  const [activeStoryIndex, setActiveStoryIndex] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerConfig, setComposerConfig] = useState({ mode: 'post', category: 'update', content: '' });
  const [sentRequests, setSentRequests] = useState({});
  const [activeTab, setActiveTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedLoading, setFeedLoading] = useState(false);

  const openComposer = (mode = 'post', category = 'update', content = '') => {
    setComposerConfig({ mode, category, content });
    setComposerOpen(true);
  };

  const loadFeed = useCallback(async (tab) => {
    setFeedLoading(true);
    try {
      const params = new URLSearchParams({ limit: '30' });
      if (tab === 'connections') {
        params.set('visibility', 'connections-only');
      } else if (['student', 'faculty', 'alumni'].includes(tab)) {
        params.set('role', tab);
      } else if (['event', 'opportunity', 'achievement'].includes(tab)) {
        params.set('category', tab);
      }
      const res = await apiClient.get(`/api/posts/feed?${params.toString()}`, { cache: false });
      if (res.success) {
        setPosts(res.posts || []);
      }
    } catch (e) {
      console.error('Feed load error', e);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const [uRes, cRes, bRes, sRes, stRes] = await Promise.allSettled([
          apiClient.get('/api/users/me'),
          apiClient.get('/api/connections/my'),
          apiClient.get('/api/birthday/today'),
          apiClient.get('/api/users/search?limit=6'),
          apiClient.get('/api/stories', { cache: false }),
        ]);
        if (!mounted) return;
        if (uRes.status === 'fulfilled' && uRes.value?.user) setProfile(uRes.value.user);
        if (cRes.status === 'fulfilled') setConnectionsCount(cRes.value.connections?.length || 0);
        if (bRes.status === 'fulfilled') setTodaysBirthdays(bRes.value.birthdays || []);
        if (sRes.status === 'fulfilled') {
          const list = (sRes.value.users || []).filter((u) => !u.connectionStatus);
          setSuggestedUsers(list.slice(0, 5));
        }
        if (stRes.status === 'fulfilled' && stRes.value?.success) {
          setStories(stRes.value.stories || []);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    loadFeed(activeTab);
  }, [activeTab, loadFeed]);

  useEffect(() => {
    const onOpenComposer = () => openComposer('post');
    window.addEventListener('msgione:openComposer', onOpenComposer);
    if (new URLSearchParams(window.location.search).get('compose') === '1') {
      openComposer('post');
    }
    return () => window.removeEventListener('msgione:openComposer', onOpenComposer);
  }, []);

  const handlePostCreated = (newPost) => {
    setComposerOpen(false);
    if (newPost) {
      setPosts((prev) => [newPost, ...prev]);
    } else {
      loadFeed(activeTab);
    }
  };

  const handleConnect = async (recipientId) => {
    setSentRequests((prev) => ({ ...prev, [recipientId]: 'sending' }));
    try {
      const res = await apiClient.post('/api/connections/send', { recipientId });
      if (res.success) {
        setSentRequests((prev) => ({ ...prev, [recipientId]: 'sent' }));
      } else {
        setSentRequests((prev) => ({ ...prev, [recipientId]: 'error' }));
      }
    } catch {
      setSentRequests((prev) => ({ ...prev, [recipientId]: 'error' }));
    }
  };

  const currentUser = profile || user;
  const userRole = currentUser?.role || 'student';
  const currentUserId = currentUser?.id || currentUser?._id;

  const roleTheme = getRoleTheme(userRole);
  const roleBannerClass = roleTheme.banner;

  const roleActions =
    userRole === 'faculty'
      ? [
          {
            label: 'Post Research / Lab Opening',
            icon: FlaskConical,
            color: 'text-violet-600',
            onClick: () =>
              openComposer(
                'post',
                'opportunity',
                '🔬 Research / Lab Opening:\nLooking for motivated students to join our project on...'
              ),
          },
          {
            label: 'Announce Dept Seminar / Event',
            icon: Megaphone,
            color: 'text-sky-600',
            onClick: () =>
              openComposer(
                'post',
                'event',
                '📢 Department Seminar / Workshop:\nTopic: \nDate & Venue: '
              ),
          },
          {
            label: 'Celebrate Student Achievement',
            icon: Award,
            color: 'text-emerald-600',
            onClick: () =>
              openComposer(
                'post',
                'achievement',
                '🏆 Proud to recognize our students for...'
              ),
          },
        ]
      : userRole === 'alumni'
      ? [
          {
            label: 'Post Job / Internship Referral',
            icon: Briefcase,
            color: 'text-amber-600',
            onClick: () =>
              openComposer(
                'post',
                'opportunity',
                '💼 Referral / Internship Opportunity:\nRole & Company: \nEligible Batches: \nHow to apply / DM me:'
              ),
          },
          {
            label: 'Host Mentorship / Mock Session',
            icon: Calendar,
            color: 'text-sky-600',
            onClick: () =>
              openComposer(
                'post',
                'event',
                '🗓️ Alumni Mentorship Session:\nHosting a 1:1 / group session on career prep & interviews this weekend!'
              ),
          },
          {
            label: 'Share Career Milestone',
            icon: Award,
            color: 'text-emerald-600',
            onClick: () =>
              openComposer(
                'post',
                'achievement',
                '🚀 Excited to share an update from my journey since MSEC...'
              ),
          },
        ]
      : [
          {
            label: 'Share Project / Achievement',
            icon: Award,
            color: 'text-emerald-600',
            onClick: () =>
              openComposer(
                'post',
                'achievement',
                '🏆 Built / achieved something new! Here is what we worked on:'
              ),
          },
          {
            label: 'Post Club / Campus Event',
            icon: Calendar,
            color: 'text-sky-600',
            onClick: () =>
              openComposer(
                'post',
                'event',
                '📅 Campus Club / Event Update:\nWhen & Where: '
              ),
          },
          {
            label: 'Ask Alumni / Faculty Advice',
            icon: Briefcase,
            color: 'text-amber-600',
            onClick: () =>
              openComposer(
                'post',
                'update',
                '💡 Looking for guidance from MSEC faculty or alumni on...'
              ),
          },
        ];
  const myStories = stories.filter((s) => {
    const aId = typeof s.authorId === 'object' && s.authorId !== null ? s.authorId._id : s.authorId;
    return currentUserId && aId && String(aId) === String(currentUserId);
  });
  const otherStories = stories.filter((s) => {
    const aId = typeof s.authorId === 'object' && s.authorId !== null ? s.authorId._id : s.authorId;
    return !currentUserId || !aId || String(aId) !== String(currentUserId);
  });
  const orderedStories = [...myStories, ...otherStories];
  const latestMyStory = myStories[0] || null;

  const initials = (currentUser?.name || currentUser?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[420px]">
        <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-violet-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: LinkedIn-style Profile & Network Summary */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-24">
          <GlassPanel padding="p-0 overflow-hidden">
            <div className={`h-16 ${roleBannerClass}`} />
            <div className="px-5 pb-5 -mt-8">
              <Link to="/profile/self" className="inline-block">
                {currentUser?.profilePhoto ? (
                  <img
                    src={currentUser.profilePhoto}
                    alt={currentUser.name}
                    className="w-16 h-16 rounded-full object-cover border-4 border-white dark:border-slate-900 shadow-md"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-violet-600 text-white font-black text-lg flex items-center justify-center border-4 border-white dark:border-slate-900 shadow-md">
                    {initials}
                  </div>
                )}
              </Link>
              <Link to="/profile/self" className="block mt-2">
                <h2 className="font-bold text-base text-slate-900 dark:text-white hover:text-violet-600 transition-colors truncate">
                  {currentUser?.name || 'Campus Member'}
                </h2>
              </Link>
              <span className={`inline-block mt-1 text-[10px] font-semibold border px-2 py-0.5 rounded-full ${getRoleColor(currentUser?.role)}`}>
                {getRoleLabel(currentUser?.role || 'student')}
              </span>
              {(currentUser?.department || currentUser?.batch) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  {[currentUser.department, currentUser.batch].filter(Boolean).join(' · ')}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
                <Link to="/connections" className="rounded-xl p-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                  <p className="text-base font-black text-slate-900 dark:text-white">{connectionsCount}</p>
                  <p className="text-[11px] text-slate-500">Connections</p>
                </Link>
                <div className="rounded-xl p-2">
                  <p className="text-base font-black text-slate-900 dark:text-white">{posts.length}</p>
                  <p className="text-[11px] text-slate-500">Feed Posts</p>
                </div>
              </div>
            </div>
          </GlassPanel>

          <GlassPanel padding="p-3.5">
            <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {userRole === 'faculty'
                ? 'Faculty Contribution Hub'
                : userRole === 'alumni'
                ? 'Alumni Giveback Hub'
                : 'Student Quick Contribute'}
            </p>
            <div className="space-y-1">
              {roleActions.map((act) => {
                const ActIcon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ActIcon className={`h-4 w-4 flex-shrink-0 ${act.color}`} />
                    <span className="truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          <GlassPanel padding="p-3">
            <nav className="space-y-1 text-xs font-semibold">
              <Link to="/connections" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors">
                <Users className="h-4 w-4 text-blue-600" /> Grow Network
              </Link>
              <Link to="/messages" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors">
                <MessageSquare className="h-4 w-4 text-violet-600" /> Messages
              </Link>
              <Link to="/birthday" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors">
                <Cake className="h-4 w-4 text-amber-500" /> Birthdays ({todaysBirthdays.length})
              </Link>
            </nav>
          </GlassPanel>
        </aside>

        {/* Center Column: Instagram / Facebook / LinkedIn Social Feed */}
        <main className="lg:col-span-6 space-y-4">
          {/* MSGI Campus 24h Pulse Strip */}
          <GlassPanel padding="p-3.5">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                MSGI Pulse · 24h
              </span>
            </div>
            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar pb-1">
              <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => (latestMyStory ? setActiveStoryIndex(0) : openComposer('story'))}
                    className={`block w-14 h-14 rounded-full transition-transform hover:scale-105 ${
                      latestMyStory
                        ? viewedStoryIds[latestMyStory._id] ||
                          (Array.isArray(latestMyStory.viewers) &&
                            latestMyStory.viewers.some((id) => String(id) === String(currentUserId)))
                          ? 'p-[2px] bg-slate-200 dark:bg-slate-700'
                          : 'p-[2.5px] bg-gradient-to-tr from-[#0c2342] via-[#b58b30] to-[#1e3a6d]'
                        : 'p-0.5 border-2 border-dashed border-slate-300 dark:border-slate-600'
                    }`}
                    title={latestMyStory ? 'View your pulse' : 'Share a pulse'}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {latestMyStory ? (
                        latestMyStory.mediaUrl ? (
                          latestMyStory.mediaType === 'video' ? (
                            <video src={latestMyStory.mediaUrl} className="w-full h-full object-cover" muted playsInline />
                          ) : (
                            <img src={latestMyStory.mediaUrl} alt="Your Pulse" className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div
                            className={`w-full h-full bg-gradient-to-br ${
                              latestMyStory.bgGradient || 'from-slate-900 via-violet-900 to-slate-800'
                            } flex items-center justify-center p-1 text-center`}
                          >
                            <span className="text-[8px] leading-tight font-bold text-white line-clamp-3">
                              {latestMyStory.caption}
                            </span>
                          </div>
                        )
                      ) : currentUser?.profilePhoto ? (
                        <img
                          src={currentUser.profilePhoto}
                          alt={currentUser.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-slate-700 dark:text-slate-200 font-bold text-xs">{initials}</span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openComposer('story')}
                    className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-slate-900 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center hover:scale-110 transition-transform"
                    aria-label="Share new pulse"
                    title="Share new pulse"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Your Pulse</span>
              </div>

              {otherStories.map((story, idx) => {
                const authorName = story.authorName || story.authorId?.name || 'Member';
                const viewerIndex = myStories.length + idx;
                const isViewed =
                  viewedStoryIds[story._id] ||
                  (Array.isArray(story.viewers) &&
                    story.viewers.some((id) => String(id) === String(currentUserId)));
                return (
                  <button
                    key={story._id || idx}
                    type="button"
                    onClick={() => setActiveStoryIndex(viewerIndex)}
                    className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
                  >
                    <div
                      className={`rounded-full group-hover:scale-105 transition-transform ${
                        isViewed
                          ? 'p-[2px] bg-slate-200 dark:bg-slate-700'
                          : 'p-[2.5px] bg-gradient-to-tr from-[#0c2342] via-[#b58b30] to-[#1e3a6d]'
                      }`}
                    >
                      <div className="w-[52px] h-[52px] rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-slate-900">
                        {story.mediaUrl ? (
                          story.mediaType === 'video' ? (
                            <video src={story.mediaUrl} className="w-full h-full object-cover" muted playsInline />
                          ) : (
                            <img src={story.mediaUrl} alt={authorName} className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div
                            className={`w-full h-full bg-gradient-to-br ${
                              story.bgGradient || 'from-slate-900 via-violet-900 to-slate-800'
                            } flex items-center justify-center p-1.5 text-center`}
                          >
                            <span className="text-[8px] leading-tight font-bold text-white line-clamp-3">
                              {story.caption}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 max-w-[60px] truncate">
                      {authorName.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          {/* Role & Network Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
            {FEED_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                    : 'bg-white/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Posts Stream */}
          {feedLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-violet-600" />
            </div>
          ) : posts.length === 0 ? (
            <GlassPanel padding="p-10 text-center">
              <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
                <Newspaper className="h-6 w-6 text-slate-700 dark:text-slate-200" />
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">No campus updates yet</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Share a photo, video, or campus update to kick off the conversation!
              </p>
              <button
                type="button"
                onClick={() => openComposer('post')}
                className="btn-royal text-white px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Share First Update
              </button>
            </GlassPanel>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <PostCard key={post._id} post={post} currentUser={currentUser} />
              ))}
            </div>
          )}
        </main>

        {/* Right Sidebar: People You May Know + Birthdays (desktop only; mobile uses Network & Birthdays tabs) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-24">
          <GlassPanel padding="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-violet-600" /> People You May Know
              </h3>
              <Link to="/connections" className="text-[11px] font-bold text-violet-600 hover:underline">
                See all
              </Link>
            </div>
            {suggestedUsers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No new suggestions right now.</p>
            ) : (
              <div className="space-y-3">
                {suggestedUsers.map((person) => {
                  const status = sentRequests[person._id];
                  const pInit = (person.name || 'U')[0].toUpperCase();
                  return (
                    <div key={person._id} className="flex items-center justify-between gap-2.5">
                      <Link to={`/profile/${person._id}`} className="flex items-center gap-2.5 min-w-0">
                        {person.profilePhoto ? (
                          <img
                            src={person.profilePhoto}
                            alt={person.name}
                            className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-violet-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                            {pInit}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{person.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {getRoleLabel(person.role)}{person.department ? ` · ${person.department}` : ''}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={status === 'sending' || status === 'sent'}
                        onClick={() => handleConnect(person._id)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 flex-shrink-0 transition-colors ${
                          status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                            : 'bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-900/30 dark:text-violet-300'
                        }`}
                      >
                        {status === 'sent' ? (
                          <>
                            <Check className="h-3 w-3" /> Sent
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" /> Connect
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassPanel>

          <GlassPanel padding="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Cake className="h-4 w-4 text-amber-500" /> Birthdays Today
              </h3>
              <Link to="/birthday" className="text-[11px] font-bold text-violet-600 hover:underline">
                View
              </Link>
            </div>
            {todaysBirthdays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No birthdays today.</p>
            ) : (
              <div className="space-y-2.5">
                {todaysBirthdays.map((b) => (
                  <div
                    key={b.userId?._id || b.userId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-800/30"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {b.userId?.name || b.userName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {getRoleLabel(b.userId?.role || b.userRole || 'student')}
                      </p>
                    </div>
                    <Link to="/birthday" className="btn-gold text-[11px] px-2.5 py-1 flex-shrink-0">
                      Wish
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </GlassPanel>
        </aside>
      </div>

      {/* Floating + Share Update / Pulse Button (desktop; mobile uses BottomNav Share) */}
      <button
        type="button"
        onClick={() => openComposer('post')}
        aria-label="Share Update or Pulse"
        title="Share Update or Pulse"
        className="hidden lg:flex fixed bottom-8 right-8 z-40 h-14 w-14 rounded-full btn-royal text-white shadow-2xl items-center justify-center hover:scale-105 active:scale-95 transition-transform"
      >
        <Plus className="h-7 w-7" />
      </button>

      {/* Unified Create Post & Story Modal with Live Preview */}
      <CreateComposerModal
        key={`${composerConfig.mode}-${composerConfig.category}-${composerConfig.content}`}
        isOpen={composerOpen}
        initialMode={composerConfig.mode}
        initialCategory={composerConfig.category}
        initialContent={composerConfig.content}
        currentUser={currentUser}
        onClose={() => setComposerOpen(false)}
        onPostCreated={handlePostCreated}
        onStoryCreated={(newStory) => setStories((prev) => [newStory, ...prev])}
      />

      {/* MSGI ONE Full-Screen Story Viewer */}
      <StoryViewerModal
        stories={orderedStories}
        activeIndex={activeStoryIndex}
        currentUser={currentUser}
        onChangeIndex={setActiveStoryIndex}
        onStoryViewed={(storyId) => {
          setViewedStoryIds((prev) => ({ ...prev, [storyId]: true }));
        }}
        onDeleteStory={(deletedId) => {
          setStories((prev) => prev.filter((s) => s._id !== deletedId));
          setActiveStoryIndex(null);
        }}
        onClose={() => setActiveStoryIndex(null)}
      />
    </div>
  );
}
