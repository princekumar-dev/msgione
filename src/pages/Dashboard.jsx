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
import { MsgiLoader, FeedSkeleton, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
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
  const [wishedIds, setWishedIds] = useState({});

  const handleWishBirthday = async (targetUserId) => {
    if (!targetUserId || wishedIds[targetUserId]) return;
    setWishedIds((prev) => ({ ...prev, [targetUserId]: 'sending' }));
    try {
      const res = await apiClient.post(`/api/birthday/wish/${targetUserId}`);
      if (res?.success) {
        setWishedIds((prev) => ({ ...prev, [targetUserId]: 'wished' }));
      } else {
        setWishedIds((prev) => ({ ...prev, [targetUserId]: false }));
      }
    } catch {
      setWishedIds((prev) => ({ ...prev, [targetUserId]: false }));
    }
  };
  const [activeTab, setActiveTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedLoading, startFeedLoading, finishFeedLoading] = useMinimumLoaderTime(false);

  const openComposer = (mode = 'post', category = 'update', content = '') => {
    setComposerConfig({ mode, category, content });
    setComposerOpen(true);
  };

  const loadFeed = useCallback(async (tab) => {
    startFeedLoading();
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
      await finishFeedLoading();
    }
  }, [finishFeedLoading, startFeedLoading]);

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
      <div className="max-w-7xl mx-auto">
        <FeedSkeleton />
      </div>
    );
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* MSGI ONE Clean Campus Command Hero (Desktop & Tablet) */}
      <section className="hidden md:block relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-sm p-4 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[#387E89]" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link to="/profile/self" className="flex-shrink-0">
              {currentUser?.profilePhoto ? (
                <img
                  src={currentUser.profilePhoto}
                  alt={currentUser.name}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-[#E5EAE7]"
                />
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#387E89] text-white font-black text-base flex items-center justify-center shadow-sm">
                  {initials}
                </div>
              )}
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#387E89]">
                  MSGI ONE · MSEC Campus Hub
                </p>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getRoleColor(currentUser?.role)}`}>
                  {getRoleLabel(currentUser?.role || 'student')}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#26363A] dark:text-white truncate mt-0.5">
                {greeting}, {currentUser?.name || 'Campus Member'}
              </h1>
              {(currentUser?.department || currentUser?.batch) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                  {[currentUser.department, currentUser.batch].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Frosted Glass Snapshot Tiles */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 flex-shrink-0">
            <Link
              to="/connections"
              className="rounded-2xl bg-white/75 dark:bg-slate-800/70 hover:bg-white border border-slate-200/80 dark:border-slate-700 px-3 sm:px-4 py-2 text-center shadow-sm transition-all"
            >
              <p className="text-base sm:text-lg font-black text-[#0c2342] dark:text-white">{connectionsCount}</p>
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Connections</p>
            </Link>
            <a
              href="#campus-wall"
              className="rounded-2xl bg-white/75 dark:bg-slate-800/70 hover:bg-white border border-slate-200/80 dark:border-slate-700 px-3 sm:px-4 py-2 text-center shadow-sm transition-all"
            >
              <p className="text-base sm:text-lg font-black text-[#0c2342] dark:text-white">{posts.length}</p>
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Updates</p>
            </a>
            <Link
              to="/birthday"
              className="rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 hover:bg-amber-50 border border-amber-200/80 dark:border-amber-800/40 px-3 sm:px-4 py-2 text-center shadow-sm transition-all"
            >
              <p className="text-base sm:text-lg font-black text-[#9a7425] dark:text-amber-300">{todaysBirthdays.length}</p>
              <p className="text-[10px] font-semibold text-amber-800/80 dark:text-amber-200">Birthdays</p>
            </Link>
          </div>
        </div>

        {/* Quick Action Composer Strip */}
        <div className="relative mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openComposer('post')}
            className="flex-1 min-w-[200px] text-left px-4 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/70 hover:bg-white border border-slate-200/80 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-300 transition-colors"
          >
            Share a campus update, opportunity, or milestone…
          </button>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => openComposer('post', 'event')}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-800 hover:bg-sky-50 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
            >
              📅 Event
            </button>
            <button
              type="button"
              onClick={() => openComposer('post', 'opportunity')}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-800 hover:bg-amber-50 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
            >
              💼 Opportunity
            </button>
            <button
              type="button"
              onClick={() => openComposer('story')}
              className="px-3.5 py-2 rounded-xl royal-gradient text-amber-300 hover:opacity-95 text-[11px] font-bold whitespace-nowrap transition-opacity shadow-sm"
            >
              ✨ 24h Pulse
            </button>
          </div>
        </div>
      </section>

      {/* 2-Column Asymmetric Bento Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Main Column: MSGI Pulse Deck + Campus Wall */}
        <main id="campus-wall" className="lg:col-span-8 min-w-0 space-y-4">
          {/* MSGI Pulse — Profile DP Rings with MSGI Blue-Gold Rim */}
          <GlassPanel padding="p-3 sm:p-4">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                MSGI Pulse · 24h
              </span>
              <button
                type="button"
                onClick={() => openComposer('story')}
                className="text-[11px] font-bold text-indigo-600 dark:text-amber-300 hover:underline"
              >
                + Share Pulse
              </button>
            </div>

            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar pb-1">
              {/* Your Pulse DP Ring */}
              <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => (latestMyStory ? setActiveStoryIndex(0) : openComposer('story'))}
                    className={`block w-16 h-16 rounded-full transition-transform hover:scale-105 ${
                      latestMyStory
                        ? viewedStoryIds[latestMyStory._id] ||
                          (Array.isArray(latestMyStory.viewers) &&
                            latestMyStory.viewers.some((id) => String(id) === String(currentUserId)))
                          ? 'p-[2px] bg-slate-200 dark:bg-slate-700'
                          : 'p-[2.5px] msgi-pulse-rim'
                        : 'p-[2px] border-2 border-dashed border-slate-300 dark:border-slate-600'
                    }`}
                    title={latestMyStory ? 'View your pulse' : 'Share a pulse'}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {currentUser?.profilePhoto ? (
                        <img
                          src={currentUser.profilePhoto}
                          alt={currentUser.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="w-full h-full royal-gradient text-white font-bold text-xs flex items-center justify-center">
                          {initials}
                        </span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openComposer('story')}
                    className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full royal-gradient text-white border-2 border-white dark:border-slate-900 flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
                    aria-label="Share new pulse"
                    title="Share new pulse"
                  >
                    <Plus className="h-3 w-3" strokeWidth={3} />
                  </button>
                </div>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Your Pulse</span>
              </div>

              {/* Other Members' Profile DPs with Vibrant Gradient Rim */}
              {otherStories.map((story, idx) => {
                const authorObj = typeof story.authorId === 'object' && story.authorId !== null ? story.authorId : null;
                const authorName = story.authorName || authorObj?.name || 'Member';
                const authorRole = story.authorRole || authorObj?.role || 'student';
                const authorPhoto = story.authorPhoto || authorObj?.profilePhoto || '';
                const authorInit = authorName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
                const roleTag = authorRole === 'alumni' ? 'A' : authorRole === 'faculty' ? 'F' : authorRole === 'admin' ? 'M' : 'S';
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
                    <span className="relative block">
                      <span
                        className={`block w-16 h-16 rounded-full transition-transform group-hover:scale-105 ${
                          isViewed ? 'p-[2px] bg-slate-200 dark:bg-slate-700' : 'p-[2.5px] msgi-pulse-rim'
                        }`}
                      >
                        <span className="block w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800">
                          {authorPhoto ? (
                            <img src={authorPhoto} alt={authorName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="w-full h-full brand-gold-gradient text-white font-bold text-xs flex items-center justify-center">
                              {authorInit}
                            </span>
                          )}
                        </span>
                      </span>
                      <span
                        className={`absolute -bottom-0.5 right-0 w-4 h-4 rounded-full text-[8px] font-black border border-white flex items-center justify-center shadow-sm ${
                          authorRole === 'alumni' ? 'bg-[#F1A78C] text-[#26363A]' : 'bg-[#387E89] text-white'
                        }`}
                      >
                        {roleTag}
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 max-w-[66px] truncate">
                      {authorName.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          {/* Inline Birthday Celebration Strip (Mobile & Feed — no dedicated page needed) */}
          {todaysBirthdays.length > 0 && (
            <GlassPanel padding="p-3.5" className="lg:hidden bg-gradient-to-r from-amber-50/90 via-rose-50/60 to-indigo-50/70 border-amber-200/70">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <Cake className="h-4 w-4 text-amber-500" /> Campus Birthdays Today
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {todaysBirthdays.length}
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {todaysBirthdays.map((b) => {
                  const bId = b.userId?._id || b.userId;
                  const wishState = wishedIds[bId];
                  return (
                    <div
                      key={bId}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/90 border border-amber-200/60 shadow-sm flex-shrink-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate max-w-[120px]">
                          {b.userId?.name || b.userName}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {getRoleLabel(b.userId?.role || b.userRole || 'student')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={wishState === 'sending' || wishState === 'wished'}
                        onClick={() => handleWishBirthday(bId)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                          wishState === 'wished'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'brand-gold-gradient text-white shadow-sm'
                        }`}
                      >
                        {wishState === 'wished' ? 'Wished 🎉' : 'Wish 🎂'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </GlassPanel>
          )}

          {/* Campus Wall Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
            {FEED_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'royal-gradient text-white shadow-sm'
                    : 'bg-white/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Updates Stream */}
          {feedLoading ? (
            <MsgiLoader label="Preparing your campus feed" size="md" fullHeight />
          ) : posts.length === 0 ? (
            <GlassPanel padding="p-10 text-center">
              <div className="w-14 h-14 rounded-2xl royal-gradient text-amber-300 flex items-center justify-center mx-auto mb-3 shadow-md">
                <Newspaper className="h-6 w-6" />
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

        {/* Right Campus Rail (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-24">
          {/* Role Action Hub */}
          <GlassPanel padding="p-4">
            <p className="px-1 pb-2.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {userRole === 'faculty'
                ? 'Faculty Contribution Hub'
                : userRole === 'alumni'
                ? 'Alumni Giveback Hub'
                : 'Student Launchpad'}
            </p>
            <div className="space-y-1.5">
              {roleActions.map((act) => {
                const ActIcon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    <ActIcon className={`h-4 w-4 flex-shrink-0 ${act.color}`} />
                    <span className="truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          {/* Campus Spotlight (replaces LinkedIn "People You May Know") */}
          <GlassPanel padding="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-[#b58b30]" /> Campus Spotlight
              </h3>
              <Link to="/connections" className="text-[11px] font-bold text-[#0c2342] dark:text-amber-300 hover:underline">
                Community Map →
              </Link>
            </div>
            {suggestedUsers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">You&apos;re connected with everyone suggested!</p>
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
                            className="w-9 h-9 rounded-xl object-cover flex-shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl royal-gradient text-amber-300 text-xs font-bold flex items-center justify-center flex-shrink-0">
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
                            : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900'
                        }`}
                      >
                        {status === 'sent' ? (
                          <>
                            <Check className="h-3 w-3" /> Sent
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3 text-amber-300" /> Connect
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassPanel>

          {/* Birthdays Today (Inline Wish Logic — no dedicated page) */}
          <GlassPanel padding="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Cake className="h-4 w-4 text-amber-500" /> Birthdays Today
              </h3>
              {todaysBirthdays.length > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {todaysBirthdays.length}
                </span>
              )}
            </div>
            {todaysBirthdays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No campus birthdays today.</p>
            ) : (
              <div className="space-y-2.5">
                {todaysBirthdays.map((b) => {
                  const bId = b.userId?._id || b.userId;
                  const wishState = wishedIds[bId];
                  return (
                    <div
                      key={bId}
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
                      <button
                        type="button"
                        disabled={wishState === 'sending' || wishState === 'wished'}
                        onClick={() => handleWishBirthday(bId)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-xl flex-shrink-0 transition-all ${
                          wishState === 'wished'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'brand-gold-gradient text-white shadow-sm'
                        }`}
                      >
                        {wishState === 'wished' ? 'Wished 🎉' : 'Wish 🎂'}
                      </button>
                    </div>
                  );
                })}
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
