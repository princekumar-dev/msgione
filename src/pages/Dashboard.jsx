import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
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
  Clock,
  Handshake,
  HeartHandshake,
  ArrowRight,
  Cake,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import CreateComposerModal from '../components/CreateComposerModal.jsx';
import StoryViewerModal from '../components/StoryViewerModal.jsx';
import { MsgiLoader, FeedSkeleton, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
import MsgiSlidingTabs, { useTabSlideDirection } from '../components/MsgiSlidingTabs.jsx';
import { useToast } from '../components/ToastContext.jsx';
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
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [profile, setProfile] = useState(user);
  const [posts, setPosts] = useState([]);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [stories, setStories] = useState([]);
  const [viewedStoryIds, setViewedStoryIds] = useState({});
  const [activeStoryIndex, setActiveStoryIndex] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerConfig, setComposerConfig] = useState({ mode: 'post', category: 'update', content: '' });
  const [sentRequests, setSentRequests] = useState({});
  const [activeTab, setActiveTab] = useState('all');
  const [topicFilter, setTopicFilter] = useState('');
  const [birthdays, setBirthdays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedLoading, setFeedLoading] = useState(false);
  const feedCacheRef = useRef(new Map());
  const [now, setNow] = useState(() => new Date());
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullStartRef = useRef(null);

  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(iv);
  }, []);

  const openComposer = (mode = 'post', category = 'update', content = '') => {
    setComposerConfig({ mode, category, content });
    setComposerOpen(true);
  };
  const feedSlideClass = useTabSlideDirection(activeTab, FEED_TABS.map((t) => t.id));

  const loadFeed = useCallback(async (tab, forceRefresh = false) => {
    const cached = feedCacheRef.current.get(tab);
    if (cached && !forceRefresh) {
      setPosts(cached);
      setFeedLoading(false);
    } else if (!cached) {
      // Instant client-side preview from 'all' cache when switching category/role tabs
      const allCached = feedCacheRef.current.get('all');
      if (allCached && tab !== 'all' && tab !== 'connections') {
        const preview = ['student', 'faculty', 'alumni'].includes(tab)
          ? allCached.filter((p) => p.authorRole === tab)
          : ['event', 'opportunity', 'achievement'].includes(tab)
          ? allCached.filter((p) => p.category === tab)
          : allCached;
        setPosts(preview);
        setFeedLoading(false);
      } else {
        setFeedLoading(true);
      }
    }

    try {
      const params = new URLSearchParams({ limit: '25' });
      if (tab === 'connections') {
        params.set('visibility', 'connections-only');
      } else if (['student', 'faculty', 'alumni'].includes(tab)) {
        params.set('role', tab);
      } else if (['event', 'opportunity', 'achievement'].includes(tab)) {
        params.set('category', tab);
      }
      if (forceRefresh) {
        params.set('refresh', '1');
      }
      const res = await apiClient.get(`/api/posts/feed?${params.toString()}`, { cache: false });
      if (res.success) {
        const nextPosts = res.posts || [];
        feedCacheRef.current.set(tab, nextPosts);
        setPosts(nextPosts);
      }
    } catch (e) {
      console.error('Feed load error', e);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const uid = user?.id || user?._id || '';
    feedCacheRef.current.clear();
    setProfile(user);
    setSuggestedUsers([]);
    setSentRequests({});
    const init = async () => {
      try {
        const searchParams = new URLSearchParams({ limit: '6' });
        if (user?.role === 'faculty') searchParams.set('role', 'student');
        if (user?.role === 'alumni') searchParams.set('role', 'alumni');
        const [uRes, sRes, stRes, bRes] = await Promise.allSettled([
          apiClient.get('/api/users/me'),
          apiClient.get(`/api/users/search?${searchParams.toString()}`),
          apiClient.get('/api/stories', { cache: false }),
          apiClient.get('/api/birthday/today', { cache: false }),
        ]);
        if (!mounted) return;
        if (uRes.status === 'fulfilled' && uRes.value?.user) setProfile(uRes.value.user);
        if (sRes.status === 'fulfilled') {
          const list = (sRes.value.users || []).filter((u) => !u.connectionStatus);
          setSuggestedUsers(list.slice(0, 5));
        }
        if (stRes.status === 'fulfilled' && stRes.value?.success) {
          setStories(stRes.value.stories || []);
        }
        if (bRes.status === 'fulfilled' && bRes.value?.success) {
          setBirthdays((bRes.value.birthdays || []).filter((b) => !b.isSelf));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [user?.id, user?._id, user?.role]);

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

  const handleRefreshHome = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const [, stRes, bRes] = await Promise.allSettled([
        loadFeed(activeTab, true),
        apiClient.get('/api/stories', { cache: false }),
        apiClient.get('/api/birthday/today', { cache: false }),
      ]);
      if (stRes.status === 'fulfilled' && stRes.value?.success) {
        setStories(stRes.value.stories || []);
      }
      if (bRes.status === 'fulfilled' && bRes.value?.success) {
        setBirthdays((bRes.value.birthdays || []).filter((b) => !b.isSelf));
      }
      const tabLabel = FEED_TABS.find((t) => t.id === activeTab)?.label?.replace(/^[^\w]+/, '') || 'Campus Wall';
      showToast(`You're all caught up on ${tabLabel}!`);
    } finally {
      setRefreshing(false);
      setPullDistance(0);
    }
  }, [refreshing, loadFeed, activeTab, showToast]);

  const handleTouchStart = (e) => {
    if (refreshing || window.scrollY > 4 || e.touches.length !== 1) return;
    const t = e.touches[0];
    pullStartRef.current = { x: t.clientX, y: t.clientY, pulling: false };
  };

  const handleTouchMove = (e) => {
    const start = pullStartRef.current;
    if (!start || refreshing || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.pulling) {
      if (dy <= 8 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 4) {
        if (Math.abs(dx) > 12 || dy < -8 || window.scrollY > 4) {
          pullStartRef.current = null;
        }
        return;
      }
      start.pulling = true;
    }

    if (start.pulling && dy > 0) {
      setPullDistance(Math.min(84, dy * 0.45));
    }
  };

  const handleTouchEnd = () => {
    const start = pullStartRef.current;
    pullStartRef.current = null;
    if (!start?.pulling) {
      setPullDistance(0);
      return;
    }
    if (pullDistance >= 56 && !refreshing) {
      setPullDistance(52);
      handleRefreshHome();
    } else {
      setPullDistance(0);
    }
  };

  const roleTheme = getRoleTheme(userRole);
  const roleBannerClass = roleTheme.banner;
  const roleSummary = userRole === 'faculty'
    ? 'Guide student talent, verify requests, and build your next research team.'
    : userRole === 'alumni'
      ? 'Support students, share experience, and reconnect with your alumni community.'
      : 'Find opportunities, build your network, and make progress on campus.';
  const spotlightTitle = userRole === 'faculty'
    ? 'Students to mentor'
    : userRole === 'alumni'
      ? 'Alumni city chapter'
      : 'Campus Spotlight';
  const spotlightPath = userRole === 'faculty'
    ? '/connections?role=student'
    : userRole === 'alumni'
      ? `/connections?role=alumni${currentUser?.location?.city ? `&city=${encodeURIComponent(currentUser.location.city)}` : ''}`
      : '/connections';

  const roleActions =
    userRole === 'faculty'
      ? [
        {
          label: 'Manage research & capstone openings',
          description: 'Publish lab or capstone roles, review interested students, and verify student aid requests.',
          icon: FlaskConical,
          color: 'text-violet-600',
          onClick: () => navigate('/launchpad?workspace=faculty'),
        },
        {
          label: 'Host events & track RSVPs',
          description: 'Post a seminar or event and see the expected attendee count from student RSVPs.',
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
          label: 'Endorse student skills',
          description: 'Find students in your department and endorse skills shown on their profiles.',
          icon: Users,
          color: 'text-emerald-600',
          onClick: () => navigate('/connections?role=student'),
        },
      ]
      : userRole === 'alumni'
        ? [
          {
            label: 'Sponsor verified student goals',
            description: 'Offer a pledge, fee payment, or voucher; coordinate directly with the student and faculty in chat.',
            icon: HeartHandshake,
            color: 'text-rose-600',
            onClick: () => navigate('/launchpad?workspace=alumni'),
          },
          {
            label: 'Host mentorship office hours',
            description: 'Set weekly availability and a slot limit, then respond to student mentoring requests.',
            icon: Handshake,
            color: 'text-violet-600',
            onClick: () => navigate('/launchpad?workspace=alumni'),
          },
          {
            label: 'Share a job or internship referral',
            description: 'Students can apply with a profile summary that arrives in your Chats for follow-up.',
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
            label: 'Explore your alumni city chapter',
            icon: Handshake,
            color: 'text-sky-600',
            onClick: () => navigate(`/connections?role=alumni${currentUser?.location?.city ? `&city=${encodeURIComponent(currentUser.location.city)}` : ''}`),
          },
        ]
        : [
          {
            label: 'Request student aid',
            description: 'Submit a structured request for competition, certification, hardware, or cloud costs.',
            icon: HeartHandshake,
            color: 'text-rose-600',
            onClick: () => navigate('/launchpad?workspace=student'),
          },
          {
            label: 'Find projects & alumni mentors',
            description: 'Browse faculty openings, express interest, and request a limited alumni office-hour slot.',
            icon: FlaskConical,
            color: 'text-violet-600',
            onClick: () => navigate('/launchpad?workspace=student'),
          },
          {
            label: 'Apply & RSVP on Launchpad',
            description: 'Apply to alumni opportunities with your profile summary and RSVP to campus events.',
            icon: Award,
            color: 'text-emerald-600',
            onClick: () => navigate('/launchpad'),
          },
        ];
  const roleToolsHeading = userRole === 'faculty'
    ? 'Tools for teaching & research'
    : userRole === 'alumni'
      ? 'Ways to give back'
      : 'Your student opportunities';
  const roleToolsDescription = userRole === 'faculty'
    ? 'Recruit, support, and recognize students with faculty-only workflows.'
    : userRole === 'alumni'
      ? 'Sponsor verified requests, mentor with clear boundaries, and share opportunities.'
      : 'Get verified support, find projects and mentors, and take part in campus events.';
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

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dayLabel = now.toLocaleDateString('en-US', { weekday: 'long' });
  const dateLabel = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timeLabel = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const heroTone = userRole === 'faculty'
    ? 'from-[#EAF5F2] via-white to-[#EFF4FA]'
    : userRole === 'alumni'
      ? 'from-[#FFF1E9] via-white to-[#FAF8F2]'
      : 'from-[#F1F8F6] via-white to-[#FAF8F2]';

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="max-w-7xl mx-auto space-y-5 overscroll-y-contain"
    >
      {(pullDistance > 0 || refreshing) && (
        <div
          style={{
            height: `${refreshing ? 56 : pullDistance}px`,
            opacity: refreshing ? 1 : Math.min(1, pullDistance / 36),
            transition: pullStartRef.current?.pulling ? 'none' : 'height 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
          }}
          className="flex items-center justify-center overflow-hidden"
        >
          <div className="inline-flex items-center gap-2.5 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#CFE2DE] dark:border-slate-700 px-4 py-1.5 shadow-[0_6px_20px_rgba(56,126,137,0.16)] text-xs font-bold text-[#2D6D76] dark:text-[#8DD7CF]">
            <span className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#387E89] via-[#66C7C0] to-[#E88B6B] p-[1.5px] flex items-center justify-center">
              <span className="w-full h-full rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                <RefreshCw
                  className={`h-3 w-3 text-[#387E89] dark:text-[#66C7C0] ${refreshing ? 'animate-spin' : ''}`}
                  style={!refreshing ? { transform: `rotate(${Math.round(pullDistance * 4.5)}deg)` } : undefined}
                />
              </span>
            </span>
            <span>
              {refreshing
                ? 'Refreshing latest posts…'
                : pullDistance >= 56
                  ? 'Release to refresh'
                  : 'Pull down to refresh'}
            </span>
          </div>
        </div>
      )}
      {/* MSGI ONE Campus Welcome */}
      <section className={`hidden md:block rounded-3xl bg-gradient-to-br ${heroTone} dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border border-[#E5EAE7] dark:border-slate-800 shadow-sm p-5 sm:p-6`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link to="/profile/self" className="flex-shrink-0">
              {currentUser?.profilePhoto ? (
                <img
                  src={currentUser.profilePhoto}
                  alt={currentUser.name}
                  decoding="async"
                  className="w-14 h-14 rounded-2xl object-cover border border-[#E5EAE7] shadow-sm"
                />
              ) : (
                <div className={`w-14 h-14 rounded-2xl ${roleBannerClass} text-white font-black text-base flex items-center justify-center shadow-sm`}>
                  {initials}
                </div>
              )}
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#387E89]">
                  {roleTheme.portalName} · MSEC
                </p>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getRoleColor(currentUser?.role)}`}>
                  {getRoleLabel(currentUser?.role || 'student')}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#26363A] dark:text-white truncate mt-0.5">
                {greeting}, {currentUser?.name || 'Campus Member'}
              </h1>
              {(currentUser?.department || currentUser?.batch) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {[currentUser.department, currentUser.batch].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">{roleSummary}</p>
            </div>
          </div>
          <div className="relative overflow-hidden inline-flex items-center gap-3 rounded-2xl backdrop-blur-xl bg-white/65 dark:bg-slate-800/60 border border-white/90 dark:border-slate-700/70 shadow-[0_8px_28px_rgba(56,126,137,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] px-3.5 py-2.5 flex-shrink-0">
            <span className="pointer-events-none absolute -top-6 -left-6 w-20 h-20 rounded-full bg-[#66C7C0]/30 blur-xl" />
            <span className="pointer-events-none absolute -bottom-6 -right-6 w-20 h-20 rounded-full bg-[#F1A78C]/35 blur-xl" />

            <div className="relative flex flex-col items-center justify-center min-w-[44px] rounded-xl bg-white/85 dark:bg-slate-900/75 border border-white dark:border-slate-700 px-2.5 py-1 shadow-sm">
              <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#E88B6B]">
                {now.toLocaleDateString('en-US', { month: 'short' })}
              </span>
              <span className="text-base font-black leading-none text-[#26363A] dark:text-white mt-0.5">
                {now.getDate()}
              </span>
            </div>

            <div className="relative text-center leading-tight">
              <p className="text-[11px] font-bold text-[#387E89] dark:text-[#66C7C0]">
                {dayLabel} · {now.getFullYear()}
              </p>
              <p className="text-base font-black tracking-tight text-[#26363A] dark:text-white tabular-nums mt-0.5">
                {timeLabel}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center gap-3">
          <button
            type="button"
            onClick={() => openComposer('post')}
            className="flex-1 min-w-0 flex items-center gap-3 text-left px-3.5 py-3 rounded-2xl bg-[#F7F8F5] dark:bg-slate-800/70 hover:bg-[#F1F6F4] dark:hover:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 transition-colors"
          >
            <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-700 text-[#387E89] flex items-center justify-center shadow-sm">
              <Plus className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold text-[#26363A] dark:text-white">{userRole === 'faculty' ? 'Share with your campus & network' : userRole === 'alumni' ? 'Give back to your campus' : 'Share with your campus'}</span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">{userRole === 'faculty' ? 'Post an event, update, or recognize student work across campus' : userRole === 'alumni' ? 'Share an opportunity or campus milestone' : 'Post an update, opportunity, or milestone'}</span>
            </span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {['faculty', 'alumni', 'admin'].includes(currentUser?.role) && (
              <>
                <button
                  type="button"
                  onClick={() => openComposer('post', 'event')}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                >
                  <Calendar className="h-3.5 w-3.5 text-sky-600" /> Event
                </button>
                <button
                  type="button"
                  onClick={() => openComposer('post', 'opportunity')}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                >
                  <Briefcase className="h-3.5 w-3.5 text-amber-600" /> Opportunity
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => openComposer('story')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl royal-gradient text-white hover:opacity-95 text-[11px] font-bold whitespace-nowrap transition-opacity shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" /> Share a 24h pulse
            </button>
          </div>
        </div>
      </section>

      <section className="md:hidden relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2D6D76] via-[#3B8D92] to-[#E08A6C] px-4 py-3 text-white shadow-sm">
        <span className="pointer-events-none absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/15 blur-xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/80">
              {roleTheme.portalName} · MSEC
            </p>
            <h1 className="mt-0.5 text-base font-black tracking-tight truncate">
              {greeting}, {currentUser?.name || 'Campus Member'}
            </h1>
          </div>
          <span className="flex-shrink-0 rounded-xl bg-white/18 backdrop-blur-sm border border-white/25 px-2.5 py-1 text-[11px] font-bold tabular-nums">
            {timeLabel}
          </span>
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
                className="text-[11px] font-extrabold bg-gradient-to-r from-[#387E89] via-[#48B0A8] to-[#E88B6B] bg-clip-text text-transparent hover:opacity-80 transition-opacity"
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
                    className={`block w-16 h-16 rounded-full transition-transform hover:scale-105 ${latestMyStory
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
                          decoding="async"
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
                        className={`block w-16 h-16 rounded-full transition-transform group-hover:scale-105 ${isViewed ? 'p-[2px] bg-slate-200 dark:bg-slate-700' : 'p-[2.5px] msgi-pulse-rim'
                          }`}
                      >
                        <span className="block w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800">
                          {authorPhoto ? (
                            <img src={authorPhoto} alt={authorName} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                          ) : (
                            <span className="w-full h-full brand-gold-gradient text-white font-bold text-xs flex items-center justify-center">
                              {authorInit}
                            </span>
                          )}
                        </span>
                      </span>
                      <span
                        className={`absolute -bottom-0.5 right-0 w-4 h-4 rounded-full text-[8px] font-black border border-white flex items-center justify-center shadow-sm ${authorRole === 'alumni' ? 'bg-[#F1A78C] text-[#26363A]' : 'bg-[#387E89] text-white'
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

              {otherStories.length === 0 && (
                <Link
                  to="/connections"
                  className="group flex-1 min-w-[200px] flex items-center justify-between gap-2.5 rounded-2xl border border-[#DCEAE6] dark:border-slate-700/80 bg-gradient-to-r from-[#F4FAF8] via-white to-[#FFF7F3] dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-800/80 px-3 py-2.5 shadow-[0_2px_10px_rgba(56,126,137,0.06)] hover:border-[#387E89]/50 hover:shadow-[0_6px_18px_rgba(56,126,137,0.12)] transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-[2px] rounded-full msgi-pulse-rim flex-shrink-0">
                      <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white dark:bg-slate-900 text-[#387E89] dark:text-[#66C7C0] flex items-center justify-center">
                        <Users className="h-4 w-4" />
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11.5px] sm:text-xs font-bold text-[#26363A] dark:text-white leading-snug">
                        Connect for Pulses
                      </p>
                      <p className="text-[10px] sm:text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                        See 24h updates from peers
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#387E89]/10 dark:bg-[#66C7C0]/15 text-[#2D6D76] dark:text-[#66C7C0] px-2.5 py-1 text-[10px] font-bold flex-shrink-0 group-hover:bg-[#387E89] group-hover:text-white transition-colors">
                    Discover
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              )}
            </div>
          </GlassPanel>

          {/* Campus Wall Filter Bar */}
          <div className="rounded-2xl border border-[#E5EAE7] bg-white/85 dark:border-slate-800 dark:bg-slate-900/80 p-1.5 shadow-sm">
            <MsgiSlidingTabs
              activeKey={activeTab}
              onChange={setActiveTab}
              containerClassName="flex items-center gap-1 overflow-x-auto no-scrollbar p-0.5"
              buttonClassName="px-3.5 py-1.5 text-xs font-bold flex-shrink-0"
              inactiveTextClassName="text-slate-600 dark:text-slate-300 hover:text-[#387E89] dark:hover:text-white"
              pillClassName="royal-gradient shadow-sm"
              tabs={FEED_TABS.map((tab) => ({ id: tab.id, content: tab.label }))}
            />
          </div>

          {/* Updates Stream */}
          <div key={activeTab} className={`space-y-4 ${feedSlideClass}`}>
          {topicFilter && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#CFE2DE] bg-[#F1F8F6] px-3.5 py-2 text-xs">
              <span className="font-semibold text-[#26363A]">
                Filtering feed by topic: <span className="font-bold text-[#2F6A73]">{topicFilter}</span>
              </span>
              <button
                type="button"
                onClick={() => setTopicFilter('')}
                className="font-bold text-[#387E89] hover:underline"
              >
                Clear
              </button>
            </div>
          )}
          {feedLoading ? (
            <MsgiLoader label="Preparing your campus feed" size="md" fullHeight />
          ) : (() => {
            const visiblePosts = topicFilter
              ? posts.filter((p) => (p.content || '').toLowerCase().includes(topicFilter.toLowerCase()))
              : posts;
            return visiblePosts.length === 0 ? (
              <GlassPanel padding="p-10 text-center">
                <div className="w-14 h-14 rounded-2xl royal-gradient text-amber-300 flex items-center justify-center mx-auto mb-3 shadow-md">
                  <Newspaper className="h-6 w-6" />
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">
                  {topicFilter ? `No updates matching "${topicFilter}"` : 'No campus updates yet'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  {topicFilter
                    ? 'Clear the topic filter or share a new post on this topic.'
                    : 'Share a photo, video, or campus update to kick off the conversation!'}
                </p>
                <button
                  type="button"
                  onClick={() => (topicFilter ? setTopicFilter('') : openComposer('post'))}
                  className="btn-royal text-white px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" /> {topicFilter ? 'Show All Updates' : 'Share First Update'}
                </button>
              </GlassPanel>
            ) : (
              <div className="space-y-4">
                {visiblePosts.map((post) => (
                  <PostCard key={post._id} post={post} currentUser={currentUser} />
                ))}
              </div>
            );
          })()}
          </div>
        </main>

        {/* Right Campus Rail (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-24">
          {/* Campus Spotlight (replaces LinkedIn "People You May Know") */}
          <GlassPanel padding="p-4" className="bg-gradient-to-br from-[#F1F8F6] via-white to-[#F4F7FB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-[#b58b30]" /> {spotlightTitle}
              </h3>
              <Link to={spotlightPath} className="text-[11px] font-bold text-[#0c2342] dark:text-amber-300 hover:underline">
                {userRole === 'faculty' ? 'Find students →' : userRole === 'alumni' ? 'Explore alumni →' : 'Community Map →'}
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
                            loading="lazy"
                            decoding="async"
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
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 flex-shrink-0 transition-colors ${status === 'sent'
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

          {/* Trending Topics in Campus Feed (Dashboard-only live feed pulse) */}
          {(() => {
            const TOPIC_CANDIDATES = [
              'AI', 'NLP', 'Machine Learning', 'LLM', 'Computer Vision',
              'System Design', 'DSA', 'Hackathon', 'Conference', 'Paper',
              'React', 'Python', 'Internship', 'Mentorship', 'Research',
            ];
            const counts = new Map();
            posts.forEach((p) => {
              const text = p.content || '';
              const hashtags = text.match(/#[A-Za-z0-9_]+/g) || [];
              hashtags.forEach((tag) => {
                const clean = tag.slice(1);
                if (clean.length >= 2) counts.set(clean, (counts.get(clean) || 0) + 1);
              });
              TOPIC_CANDIDATES.forEach((kw) => {
                const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
                  counts.set(kw, (counts.get(kw) || 0) + 1);
                }
              });
            });
            const trending = Array.from(counts.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 8);

            return (
              <GlassPanel padding="p-4" className="bg-gradient-to-br from-[#F4F8FB] via-white to-[#F1F8F6] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-bold text-sm text-[#26363A] dark:text-white flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-[#387E89]" /> Trending on Campus Wall
                  </h3>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {posts.length} posts
                  </span>
                </div>
                {trending.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use #hashtags or topic keywords in posts to surface trending campus discussions.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {trending.map(([topic, count]) => {
                      const active = topicFilter.toLowerCase() === topic.toLowerCase();
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setTopicFilter(active ? '' : topic)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors ${active
                            ? 'bg-[#387E89] text-white border-[#387E89]'
                            : 'bg-white dark:bg-slate-800 text-[#26363A] dark:text-slate-200 border-[#DCE5E1] dark:border-slate-700 hover:border-[#387E89]'
                            }`}
                        >
                          <span>#{topic}</span>
                          <span className={`text-[10px] ${active ? 'text-white/85' : 'text-slate-400'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </GlassPanel>
            );
          })()}

          {/* Campus Birthdays Today */}
          <GlassPanel padding="p-4" className="bg-gradient-to-br from-[#FFF5F8] via-white to-[#FFF9F2] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-bold text-sm text-[#26363A] dark:text-white flex items-center gap-1.5">
                <Cake className="h-4 w-4 text-[#E56997]" /> Campus Birthdays
              </h3>
              <span className="text-[10px] font-bold text-[#A83B6B] bg-white/90 border border-[#F5C6D6] rounded-full px-2 py-0.5">
                Today
              </span>
            </div>
            {birthdays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No campus birthdays today — check back tomorrow to send a wish!
              </p>
            ) : (
              <div className="space-y-2.5">
                {birthdays.slice(0, 4).map((b) => {
                  const bUser = b.userId && typeof b.userId === 'object' ? b.userId : null;
                  const bId = bUser?._id || b.userId;
                  const bName = bUser?.name || b.userName || 'Campus Member';
                  const bPhoto = bUser?.profilePhoto || b.userPhoto;
                  return (
                    <div key={b._id || bId || bName} className="flex items-center justify-between gap-2">
                      <Link to={bId ? `/profile/${bId}` : '#'} className="flex items-center gap-2 min-w-0">
                        {bPhoto ? (
                          <img src={bPhoto} alt={bName} loading="lazy" decoding="async" className="w-8 h-8 rounded-full object-cover border border-[#F5C6D6] flex-shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#FCE7F3] text-[#A83B6B] text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                            {bName[0]?.toUpperCase() || 'B'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#26363A] dark:text-white truncate">{bName}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {bUser?.department || getRoleLabel(bUser?.role || 'student')}
                          </p>
                        </div>
                      </Link>
                      {bId && (
                        <button
                          type="button"
                          onClick={() => navigate(`/messages?user=${encodeURIComponent(bId)}`)}
                          className="rounded-lg bg-white border border-[#F5C6D6] px-2.5 py-1 text-[10px] font-bold text-[#A83B6B] hover:bg-[#FCE7F3] transition-colors flex-shrink-0"
                        >
                          Send Wish
                        </button>
                      )}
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
