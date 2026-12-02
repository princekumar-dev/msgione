import { useState, useEffect, useMemo } from 'react';
import {
  Rocket,
  Briefcase,
  Calendar,
  Trophy,
  GraduationCap,
  Award,
  Plus,
  Search,
  Sparkles,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import CreateComposerModal from '../components/CreateComposerModal.jsx';
import { PostsOnlySkeleton } from '../components/MsgiLoader.jsx';

const COMPETITION_REGEX = /\b(hackathon|competition|contest|challenge|coding|olympiad|ideathon|datathon|ctf|prize)\b/i;

const LAUNCHPAD_TABS = [
  { id: 'all', label: 'All', icon: Sparkles },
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
  // Opportunities are strictly provided by Faculty, Alumni, or Admin
  if (post.category === 'opportunity') return PROVIDER_ROLES.includes(role);
  if (post.category === 'event') return true;
  if (COMPETITION_REGEX.test(post.content || '')) return true;
  return false;
}

export default function Jobs({ user }) {
  const canPostOpportunity = PROVIDER_ROLES.includes(user?.role);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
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
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      const role = p.authorId?.role || p.authorRole;
      const authorName = (p.authorId?.name || p.authorName || '').toLowerCase();
      const text = (p.content || '').toLowerCase();

      if (activeTab === 'opportunity' && p.category !== 'opportunity') return false;
      if (activeTab === 'event' && p.category !== 'event') return false;
      if (activeTab === 'competition' && !COMPETITION_REGEX.test(p.content || '')) return false;
      if (activeTab === 'faculty' && role !== 'faculty') return false;
      if (activeTab === 'alumni' && role !== 'alumni') return false;

      if (q && !text.includes(q) && !authorName.includes(q)) return false;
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
    <div className="max-w-7xl mx-auto space-y-5">
      <GlassPanel padding="p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-[#F1F8F6] via-white to-[#FAF8F2] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE2DE] bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#2D6D76] dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF]">
                <ShieldCheck className="h-3.5 w-3.5" /> MSEC campus opportunities
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#26363A] dark:text-white sm:text-3xl">
                Make your next move.
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                Explore roles, events, and competitions shared by your campus community.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('opportunity')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'opportunity'
                      ? 'bg-[#387E89]/10 border-[#387E89]/40 ring-1 ring-[#387E89]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#387E89]/40'
                  }`}
                >
                  <span className="w-6 h-6 rounded-lg bg-[#387E89]/12 text-[#387E89] flex items-center justify-center">
                    <Briefcase className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                    {loading ? '—' : counts.opportunity}
                  </span>
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Opportunities
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('event')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'event'
                      ? 'bg-[#48B0A8]/12 border-[#48B0A8]/45 ring-1 ring-[#48B0A8]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#48B0A8]/40'
                  }`}
                >
                  <span className="w-6 h-6 rounded-lg bg-[#48B0A8]/15 text-[#2D6D76] dark:text-[#66C7C0] flex items-center justify-center">
                    <Calendar className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                    {loading ? '—' : counts.event}
                  </span>
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Campus Events
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('competition')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs transition-all backdrop-blur-sm border shadow-sm ${
                    activeTab === 'competition'
                      ? 'bg-[#E88B6B]/12 border-[#E88B6B]/45 ring-1 ring-[#E88B6B]/25'
                      : 'bg-white/85 dark:bg-slate-800/80 border-[#E5EAE7] dark:border-slate-700 hover:border-[#E88B6B]/40'
                  }`}
                >
                  <span className="w-6 h-6 rounded-lg bg-[#E88B6B]/15 text-[#D67352] flex items-center justify-center">
                    <Trophy className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-black text-[#26363A] dark:text-white tabular-nums">
                    {loading ? '—' : counts.competition}
                  </span>
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Competitions
                  </span>
                </button>
              </div>
            </div>

            {canPostOpportunity ? (
              <div className="flex flex-wrap gap-2 lg:justify-end">
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('opportunity')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#387E89] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#2D6D76]"
                >
                  <Plus className="h-4 w-4" /> Post an opportunity
                </button>
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('event')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D7E4E1] bg-white px-3 py-2.5 text-xs font-bold text-[#26363A] transition-colors hover:bg-[#F7F8F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#387E89]" /> Event
                </button>
                <button
                  type="button"
                  onClick={() => openComposerWithPreset('competition')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D7E4E1] bg-white px-3 py-2.5 text-xs font-bold text-[#26363A] transition-colors hover:bg-[#F7F8F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#E88B6B]" /> Competition
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 self-start rounded-xl border border-[#D7E4E1] bg-white/80 px-3 py-2.5 text-xs font-semibold text-[#2D6D76] dark:border-slate-700 dark:bg-slate-800 dark:text-[#8DD7CF] lg:self-center">
                <ShieldCheck className="h-4 w-4" /> Shared by trusted campus members
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 border-t border-[#E5EAE7] bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Launchpad"
              placeholder="Search roles, events, skills, or people"
              className="w-full rounded-xl border border-[#E5EAE7] bg-[#F7F8F5] py-3 pl-10 pr-4 text-sm text-[#26363A] transition-colors placeholder:text-slate-400 focus:border-[#387E89] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#387E89]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800"
            />
          </label>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {LAUNCHPAD_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={isActive}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-[#387E89] bg-[#387E89] text-white shadow-sm'
                      : 'border-[#E5EAE7] bg-white text-[#26363A] hover:border-[#9ABBB6] hover:bg-[#F7F8F5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span className={`text-[10px] ${isActive ? 'text-white/75' : 'text-slate-400'}`}>
                    {counts[tab.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </GlassPanel>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0 space-y-4" aria-labelledby="launchpad-list-heading">
          <div className="flex items-end justify-between gap-3 px-1">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#387E89]">Explore</p>
              <h2 id="launchpad-list-heading" className="mt-1 text-lg font-bold text-[#26363A] dark:text-white">
                {LAUNCHPAD_TABS.find((tab) => tab.id === activeTab)?.label || 'Campus Launchpad'}
              </h2>
            </div>
            {!loading && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {filteredPosts.length} {filteredPosts.length === 1 ? 'result' : 'results'}
              </span>
            )}
          </div>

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
                  <PostCard post={post} currentUser={user} />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4 xl:sticky xl:top-24">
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

      {canPostOpportunity && (
        <CreateComposerModal
          isOpen={composerState.open}
          onClose={() => setComposerState((s) => ({ ...s, open: false }))}
          currentUser={user}
          initialMode="post"
          initialCategory={composerState.category}
          initialContent={composerState.content}
          onPostCreated={(newPost) => {
            if (isLaunchpadPost(newPost)) {
              setPosts((prev) => [newPost, ...prev]);
            }
          }}
        />
      )}
    </div>
  );
}
