import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Rocket,
  Briefcase,
  Calendar,
  Trophy,
  GraduationCap,
  Award,
  Plus,
  Search,
  LayoutGrid,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import StaffOpportunityModal from '../components/StaffOpportunityModal.jsx';
import CampusWorkspaces from '../components/CampusWorkspaces.jsx';
import { PostsOnlySkeleton } from '../components/MsgiLoader.jsx';
import MsgiSlidingTabs, { useTabSlideDirection } from '../components/MsgiSlidingTabs.jsx';

const COMPETITION_REGEX = /\b(hackathon|competition|contest|challenge|coding|olympiad|ideathon|datathon|ctf|prize)\b/i;

const LAUNCHPAD_TABS = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'opportunity', label: 'Jobs & Internships', icon: Briefcase },
  { id: 'event', label: 'Events & Seminars', icon: Calendar },
  { id: 'competition', label: 'Competitions', icon: Trophy },
  { id: 'faculty', label: 'By Faculty', icon: GraduationCap },
  { id: 'alumni', label: 'By Alumni', icon: Award },
];

const COMPOSER_PRESETS = {
  opportunity: {
    category: 'opportunity',
    content: '💼 Job / Internship Opportunity:\nRole & Company: \nEligible Batches: \nHow to apply:',
  },
  event: {
    category: 'event',
    content: '📅 Campus Event / Seminar:\nTitle & Speaker: \nDate & Venue / Link: \nWho can attend:',
  },
  competition: {
    category: 'event',
    content: '🏆 Competition / Hackathon:\nEvent Name: \nTeam Size & Deadline: \nRegistration Link / Prizes:',
  },
};

const PROVIDER_ROLES = ['faculty', 'alumni', 'admin'];

function isLaunchpadPost(post) {
  if (!post) return false;
  const role = post.authorId?.role || post.authorRole;
  // Events, competitions, and opportunities on Launchpad are strictly provided by Faculty, Alumni, or Admin
  if (!PROVIDER_ROLES.includes(role)) return false;
  if (post.category === 'opportunity' || post.category === 'event') return true;
  if (COMPETITION_REGEX.test(post.content || '')) return true;
  return false;
}

export default function Jobs({ user }) {
  const location = useLocation();
  const canPostOpportunity = PROVIDER_ROLES.includes(user?.role);
  const launchpadTitle = user?.role === 'faculty'
    ? 'Build your next research team.'
    : user?.role === 'alumni'
      ? 'Give back. Mentor. Connect.'
      : 'Make your next move.';
  const launchpadDescription = user?.role === 'faculty'
    ? 'Create lab and capstone openings, verify student requests, and manage your campus events.'
    : user?.role === 'alumni'
      ? 'Support verified student goals, host office hours, and connect your campus network.'
      : 'Explore verified support, research projects, events, and career opportunities.';
  const launchpadTone = user?.role === 'faculty'
    ? 'from-[#EAF5F2] via-white to-[#EFF4FA]'
    : user?.role === 'alumni'
      ? 'from-[#FFF1E9] via-white to-[#FAF8F2]'
      : 'from-[#F1F8F6] via-white to-[#FAF8F2]';
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const launchpadSlideClass = useTabSlideDirection(activeTab, LAUNCHPAD_TABS.map((t) => t.id));
  const [searchQuery, setSearchQuery] = useState('');
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [composerState, setComposerState] = useState({
    open: false,
    category: 'opportunity',
    content: COMPOSER_PRESETS.opportunity.content,
  });

  const loadLaunchpad = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await apiClient.get('/api/posts/feed?limit=80', { cache: false });
      if (res.success) {
        setPosts((res.posts || []).filter(isLaunchpadPost));
      } else {
        setLoadError(true);
      }
    } catch (error) {
      console.error('Launchpad load error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLaunchpad();
  }, []);

  const counts = useMemo(() => {
    const map = { all: posts.length, opportunity: 0, event: 0, competition: 0, faculty: 0, alumni: 0 };
    posts.forEach((p) => {
      if (p.category === 'opportunity') map.opportunity += 1;
      if (p.category === 'event') map.event += 1;
      if (COMPETITION_REGEX.test(p.content || '')) map.competition += 1;
      const role = p.authorId?.role || p.authorRole;
      if (role === 'faculty') map.faculty += 1;
      if (role === 'alumni') map.alumni += 1;
    });
    return map;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const tokens = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return posts.filter((p) => {
      const role = p.authorId?.role || p.authorRole || '';
      const authorName = p.authorId?.name || p.authorName || '';
      const department = p.authorId?.department || p.authorDepartment || '';
      const batch = p.authorId?.batch || p.authorBatch || '';

      if (activeTab === 'opportunity' && p.category !== 'opportunity') return false;
      if (activeTab === 'event' && p.category !== 'event') return false;
      if (activeTab === 'competition' && !COMPETITION_REGEX.test(p.content || '')) return false;
      if (activeTab === 'faculty' && role !== 'faculty') return false;
      if (activeTab === 'alumni' && role !== 'alumni') return false;

      if (tokens.length > 0) {
        const searchable = [p.title, p.content, authorName, department, batch, role, p.category]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!tokens.every((token) => searchable.includes(token))) return false;
      }
      return true;
    });
  }, [posts, activeTab, searchQuery]);

  const latestOpportunities = useMemo(
    () => posts.filter((post) => post.category === 'opportunity').slice(0, 3),
    [posts]
  );

  const openComposerWithPreset = (presetKey) => {
    if (!canPostOpportunity) return;
    const preset = COMPOSER_PRESETS[presetKey] || COMPOSER_PRESETS.opportunity;
    setComposerState({ open: true, category: preset.category, content: preset.content });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-3 sm:space-y-4">
      <GlassPanel padding="p-0 overflow-hidden">
        <div className={`bg-gradient-to-br ${launchpadTone} dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 px-4 py-4 sm:px-7 sm:py-7`}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE2DE] bg-white/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#2D6D76] dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF]">
                <ShieldCheck className="h-3.5 w-3.5" /> {user?.role === 'faculty' ? 'Faculty workspace' : user?.role === 'alumni' ? 'Alumni network' : 'MSEC student Launchpad'}
              </div>
              <h1 className="mt-2 sm:mt-3 text-xl font-bold tracking-tight text-[#26363A] dark:text-white sm:text-3xl">
                {launchpadTitle}
              </h1>
              <p className="mt-1 max-w-2xl text-xs sm:text-sm leading-5 sm:leading-6 text-slate-600 dark:text-slate-300 line-clamp-2 sm:line-clamp-none">
                {launchpadDescription}
              </p>
              <div className="hidden sm:flex mt-4 flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('opportunity')}
                  className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-2xl px-2 py-2 sm:px-3.5 sm:py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'opportunity'
                      ? 'bg-[#387E89]/10 border-[#387E89]/40 ring-1 ring-[#387E89]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#387E89]/40'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-lg bg-[#387E89]/12 text-[#387E89] flex items-center justify-center">
                      <Briefcase className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                      {loading ? '—' : counts.opportunity}
                    </span>
                  </span>
                  <span className="font-semibold text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                    Opportunities
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('event')}
                  className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-2xl px-2 py-2 sm:px-3.5 sm:py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'event'
                      ? 'bg-[#48B0A8]/12 border-[#48B0A8]/45 ring-1 ring-[#48B0A8]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#48B0A8]/40'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-lg bg-[#48B0A8]/15 text-[#2D6D76] dark:text-[#66C7C0] flex items-center justify-center">
                      <Calendar className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                      {loading ? '—' : counts.event}
                    </span>
                  </span>
                  <span className="font-semibold text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                    <span className="sm:hidden">Events</span>
                    <span className="hidden sm:inline">Campus Events</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('competition')}
                  className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-2xl px-2 py-2 sm:px-3.5 sm:py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'competition'
                      ? 'bg-[#E88B6B]/12 border-[#E88B6B]/45 ring-1 ring-[#E88B6B]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#E88B6B]/40'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-lg bg-[#E88B6B]/15 text-[#D67352] flex items-center justify-center">
                      <Trophy className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                      {loading ? '—' : counts.competition}
                    </span>
                  </span>
                  <span className="font-semibold text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                    Competitions
                  </span>
                </button>
              </div>
            </div>

            {canPostOpportunity ? (
              <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap lg:justify-end">
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('opportunity')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#387E89] px-2.5 sm:px-3.5 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#2D6D76] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> <span className="sm:hidden">Opening</span><span className="hidden sm:inline">Share Opening</span>
                </button>
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('event')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#D7E4E1] bg-white px-2.5 sm:px-3 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold text-[#26363A] transition-colors hover:bg-[#F7F8F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#387E89]" /> Event
                </button>
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('competition')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#D7E4E1] bg-white px-2.5 sm:px-3 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold text-[#26363A] transition-colors hover:bg-[#F7F8F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#E88B6B]" /> <span className="sm:hidden">Compete</span><span className="hidden sm:inline">Competition</span>
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 self-start rounded-xl border border-[#D7E4E1] bg-white/80 px-3 py-2.5 text-xs font-semibold text-[#2D6D76] dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF] lg:self-center">
                <ShieldCheck className="h-4 w-4" /> Shared by trusted campus members
              </div>
            )}
          </div>
        </div>
      </GlassPanel>

      {/* Active Workflows Trigger Card (opens dedicated Endorsement, Mentorship & Guidance Modal) */}
      <CampusWorkspaces user={user} embedded refreshKey={workspaceRefreshKey} />

      {/* Search & Category Filter Bar directly above Explore cards */}
      <GlassPanel padding="p-0 overflow-hidden">
        <div className="space-y-2 sm:space-y-3 bg-white/95 backdrop-blur-sm p-2.5 dark:bg-slate-900 sm:p-4">
          <label className="relative block group">
            <Search className="pointer-events-none absolute left-3 sm:left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#387E89] transition-transform duration-200 group-focus-within:scale-110" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Launchpad"
              placeholder="Search jobs, labs, events, mentors..."
              className={`w-full rounded-xl sm:rounded-2xl border border-[#DCE6E3] bg-[#F7F8F5]/80 py-2 sm:py-2.5 pl-9 sm:pl-11 ${searchQuery ? 'pr-16' : 'pr-3 sm:pr-20'} text-xs sm:text-sm text-[#26363A] shadow-[inset_0_1px_2px_rgba(38,54,58,0.03)] transition-all placeholder:text-slate-400 hover:border-[#387E89]/40 focus:border-[#387E89] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#387E89]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg bg-[#EBF5F3] px-2 py-1 text-[10px] font-bold text-[#2D6D76] hover:bg-[#DCECE9] transition-colors"
              >
                Clear
              </button>
            ) : (
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center rounded-lg border border-[#E5EAE7] bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-900">
                {posts.length} live
              </span>
            )}
          </label>

          <MsgiSlidingTabs
            activeKey={activeTab}
            onChange={setActiveTab}
            containerClassName="flex gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-2xl bg-[#F7F8F5]/85 dark:bg-slate-800/70 border border-[#E5EAE7] dark:border-slate-700 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible sm:gap-2"
            buttonClassName="shrink-0 sm:w-full px-3 py-2 text-xs font-bold"
            inactiveTextClassName="text-[#26363A] dark:text-slate-200 hover:text-[#387E89]"
            pillClassName="bg-gradient-to-r from-[#387E89] to-[#2D6D76] shadow-[0_4px_14px_rgba(56,126,137,0.22)]"
            tabs={LAUNCHPAD_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const iconTone = isActive
                ? 'text-white'
                : tab.id === 'competition'
                ? 'text-[#D69228]'
                : tab.id === 'event'
                ? 'text-[#3898C7]'
                : tab.id === 'alumni'
                ? 'text-[#D67352]'
                : 'text-[#387E89]';
              return {
                id: tab.id,
                content: (
                  <>
                    <Icon className={`h-3.5 w-3.5 ${iconTone}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-[#2D6D76] border border-[#E5EAE7] dark:bg-slate-900 dark:border-slate-700 dark:text-[#8DD7CF]'
                      }`}
                    >
                      {counts[tab.id] ?? 0}
                    </span>
                  </>
                ),
              };
            })}
          />
        </div>
      </GlassPanel>

      <div className="space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-baseline gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#387E89]">Explore</p>
            <span className="text-slate-300 dark:text-slate-600 text-xs">·</span>
            <h2 id="launchpad-list-heading" className="text-sm sm:text-lg font-bold text-[#26363A] dark:text-white">
              {LAUNCHPAD_TABS.find((tab) => tab.id === activeTab)?.label || 'Campus Launchpad'}
            </h2>
          </div>
          {!loading && (
            <span className="inline-flex items-center rounded-full border border-[#E5EAE7] bg-white px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-[#2D6D76] tabular-nums shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF]">
              {filteredPosts.length} {filteredPosts.length === 1 ? 'result' : 'results'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section key={activeTab} className={`min-w-0 space-y-4 ${launchpadSlideClass}`} aria-labelledby="launchpad-list-heading">

          {loading ? (
            <PostsOnlySkeleton count={3} />
          ) : loadError ? (
            <GlassPanel padding="p-8 text-center">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">Launchpad could not load</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Please check your connection and try again.</p>
              <button type="button" onClick={loadLaunchpad} className="btn-royal text-white px-4 py-2 text-xs font-bold">
                Try again
              </button>
            </GlassPanel>
          ) : filteredPosts.length === 0 ? (
            <GlassPanel padding="p-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#387E89]/10 text-[#387E89]">
                <Rocket className="h-5 w-5" />
              </div>
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">No matching listings found</h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                {canPostOpportunity
                  ? 'Share an internship, campus seminar, competition, or research opening with MSEC students.'
                  : 'New opportunities shared by campus members will appear here.'}
              </p>
              {canPostOpportunity && (
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('opportunity')}
                  className="btn-royal inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" /> Post to Launchpad
                </button>
              )}
            </GlassPanel>
          ) : (
            <div className="space-y-4">
              {filteredPosts.map((post) => (
                <div key={post._id} id={`launch-post-${post._id}`} className="scroll-mt-24">
                  <PostCard post={post} currentUser={user} highlightQuery={searchQuery} />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="hidden xl:block space-y-4 xl:sticky xl:top-24">
          <GlassPanel padding="p-4 sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#387E89]">Fresh from campus</p>
                <h2 className="mt-1 text-base font-bold text-[#26363A] dark:text-white">Latest opportunities</h2>
              </div>
              <Briefcase className="mt-1 h-4 w-4 text-[#387E89]" />
            </div>

            {loading ? (
              <div className="space-y-3" aria-label="Loading latest opportunities">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="animate-pulse space-y-2 border-b border-[#E5EAE7] pb-3 last:border-0 dark:border-slate-800">
                    <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-2.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : latestOpportunities.length > 0 ? (
              <div className="space-y-1">
                {latestOpportunities.map((post) => {
                  const lines = (post.content || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
                  const firstLine = lines[0] || 'Campus opportunity';
                  const titleLine =
                    lines.length > 1 && /job|internship|opportunity/i.test(firstLine)
                      ? lines[1]
                      : firstLine;
                  const title =
                    titleLine.replace(/^(role\s*(?:&|and)\s*company|position|title)\s*:\s*/i, '').trim() ||
                    firstLine;
                  const author = post.authorId?.name || post.authorName || 'MSEC member';
                  return (
                    <a
                      key={post._id}
                      href={`#launch-post-${post._id}`}
                      className="group block rounded-xl p-3 transition-colors hover:bg-[#F7F8F5] dark:hover:bg-slate-800"
                    >
                      <p className="line-clamp-2 text-xs font-bold leading-5 text-[#26363A] group-hover:text-[#2D6D76] dark:text-white dark:group-hover:text-[#8DD7CF]">
                        {title}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">{author}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-[#F7F8F5] p-3 text-xs leading-5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                No opportunities have been posted yet. Check back for new campus listings.
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab('opportunity');
                setSearchQuery('');
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D7E4E1] px-3 py-2 text-xs font-bold text-[#2D6D76] transition-colors hover:bg-[#F1F8F6] dark:border-slate-700 dark:text-[#8DD7CF] dark:hover:bg-slate-800"
            >
              Browse all opportunities <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </GlassPanel>

          <GlassPanel padding="p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#387E89]/10 text-[#387E89] dark:text-[#8DD7CF]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#26363A] dark:text-white">Made for the MSEC network</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Find opportunities from faculty, alumni, and campus members in one place.
                </p>
              </div>
            </div>
          </GlassPanel>
        </aside>
        </div>
      </div>

      {canPostOpportunity && (
        <StaffOpportunityModal
          isOpen={composerState.open}
          onClose={() => setComposerState((s) => ({ ...s, open: false }))}
          user={user}
          initialType={
            composerState.category === 'event'
              ? composerState.content?.includes('Competition')
                ? 'competition'
                : 'event'
              : ''
          }
          onPublished={(newPost) => {
            setWorkspaceRefreshKey((k) => k + 1);
            if (isLaunchpadPost(newPost)) {
              setPosts((prev) => [newPost, ...prev]);
            }
          }}
        />
      )}
    </div>
  );
}
