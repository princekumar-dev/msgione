import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  UserPlus,
  Bell,
  Users,
  MessageSquare,
  ShieldCheck,
  Check,
  X,
  MapPin,
  Building,
  GraduationCap,
  SlidersHorizontal,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import WorldNetworkMap from '../components/WorldNetworkMap.jsx';
import { DirectorySkeleton } from '../components/MsgiLoader.jsx';
import { MsgiSelect, DEPARTMENT_OPTIONS } from '../components/MsgiSelect.jsx';
import MsgiSlidingTabs, { useTabSlideDirection } from '../components/MsgiSlidingTabs.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleColor, getRoleLabel } from '../utils/auth.js';

const communityMemoryCache = new Map();
const communityFilterCache = new Map();

if (typeof window !== 'undefined') {
  window.addEventListener('authStateChanged', () => {
    communityMemoryCache.clear();
    communityFilterCache.clear();
  });
}

function readCommunityCache(userId) {
  if (!userId) return null;
  if (communityMemoryCache.has(userId)) return communityMemoryCache.get(userId);
  try {
    const raw = sessionStorage.getItem(`msgione_community_swr_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    communityMemoryCache.set(userId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCommunityCache(userId, data) {
  if (!userId) return;
  communityMemoryCache.set(userId, data);
  try {
    sessionStorage.setItem(`msgione_community_swr_${userId}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export default function Connections({ user }) {
  const userId = user?.id || user?._id || 'anon';
  const initialSearchParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const hasInitialFilters = ['q', 'role', 'batch', 'department', 'skill', 'city', 'facultyEndorsed']
    .some((key) => initialSearchParams.has(key));
  const initialCache = !hasInitialFilters ? readCommunityCache(userId) : null;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [roleFilter, setRoleFilter] = useState(() => searchParams.get('role') || 'all');
  const [batchFilter, setBatchFilter] = useState(() => searchParams.get('batch') || 'all');
  const [deptFilter, setDeptFilter] = useState(() => searchParams.get('department') || 'all');
  const [skillFilter, setSkillFilter] = useState(() => searchParams.get('skill') || '');
  const [cityFilter, setCityFilter] = useState(() => searchParams.get('city') || '');
  const [facultyEndorsedOnly, setFacultyEndorsedOnly] = useState(() => searchParams.get('facultyEndorsed') === 'true');
  const [showFilters, setShowFilters] = useState(false);
  const [results, setResults] = useState(() => initialCache?.results || []);
  const [pending, setPending] = useState(() => initialCache?.pending || []);
  const [myConnections, setMyConnections] = useState(() => initialCache?.myConnections || []);
  const [sentRequests, setSentRequests] = useState({});
  const [endorsingSkill, setEndorsingSkill] = useState('');
  const [tab, setTab] = useState('discover');
  const tabSlideClass = useTabSlideDirection(tab, ['discover', 'requests', 'network']);
  const roleSlideClass = useTabSlideDirection(roleFilter, ['all', 'student', 'faculty', 'alumni']);
  const [loading, setLoading] = useState(() => !initialCache);
  const [loadError, setLoadError] = useState(false);
  const allUsersPoolRef = useRef(initialCache?.results || []);

  const loadAll = useCallback(async (filters = {}) => {
    const activeFilters = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value && value !== 'all')
    );
    const hasFilters = Object.keys(activeFilters).length > 0;
    const filterKey = `${userId}:${JSON.stringify(activeFilters)}`;
    const cached = !hasFilters ? readCommunityCache(userId) : null;
    const filterCached = hasFilters ? communityFilterCache.get(filterKey) : null;
    if (cached) {
      allUsersPoolRef.current = cached.results || [];
      setResults(cached.results || []);
      setPending(cached.pending || []);
      setMyConnections(cached.myConnections || []);
      setLoading(false);
    } else if (filterCached) {
      setResults(filterCached);
      setLoading(false);
    } else if (hasFilters && allUsersPoolRef.current.length > 0) {
      setResults(allUsersPoolRef.current);
      setLoading(false);
    } else {
      setResults((prev) => {
        if (prev.length === 0) setLoading(true);
        return prev;
      });
    }
    setLoadError(false);
    try {
      const qs = new URLSearchParams({ limit: '50', ...activeFilters });
      const [uRes, pRes, cRes] = await Promise.allSettled([
        apiClient.get(`/api/users/search?${qs.toString()}`),
        apiClient.get('/api/connections/pending'),
        apiClient.get('/api/connections/my'),
      ]);
      let failed = false;
      const nextResults = uRes.status === 'fulfilled' && uRes.value?.success ? uRes.value.users || [] : null;
      const nextPending = pRes.status === 'fulfilled' && pRes.value?.success
        ? pRes.value.pending || pRes.value.requests || pRes.value.connections || []
        : null;
      const nextConns = cRes.status === 'fulfilled' && cRes.value?.success ? cRes.value.connections || [] : null;

      if (nextResults) {
        if (!hasFilters) allUsersPoolRef.current = nextResults;
        setResults((prev) => {
          const prevIds = prev.map((u) => `${u._id}:${u.connectionStatus || ''}`).join(',');
          const nextIds = nextResults.map((u) => `${u._id}:${u.connectionStatus || ''}`).join(',');
          return prevIds === nextIds ? prev : nextResults;
        });
      } else failed = true;
      if (nextPending) setPending(nextPending); else failed = true;
      if (nextConns) setMyConnections(nextConns); else failed = true;

      if (hasFilters && nextResults) {
        communityFilterCache.set(filterKey, nextResults);
      }
      if (!hasFilters && nextResults && nextPending && nextConns) {
        writeCommunityCache(userId, {
          results: nextResults,
          pending: nextPending,
          myConnections: nextConns,
        });
      }
      setLoadError(failed);
    } catch (e) {
      console.error('Network load error', e);
      if (!cached) setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    const filters = {
      q: searchParams.get('q') || '',
      role: searchParams.get('role') || '',
      batch: searchParams.get('batch') || '',
      department: searchParams.get('department') || '',
      skill: searchParams.get('skill') || '',
      city: searchParams.get('city') || '',
      facultyEndorsed: searchParams.get('facultyEndorsed') || '',
    };
    setQuery(filters.q);
    setRoleFilter(filters.role || 'all');
    setBatchFilter(filters.batch || 'all');
    setDeptFilter(filters.department || 'all');
    setSkillFilter(filters.skill);
    setCityFilter(filters.city);
    setFacultyEndorsedOnly(filters.facultyEndorsed === 'true');
    loadAll(filters);
  }, [loadAll, searchParams]);

  const syncSearchParams = useCallback((overrides = {}) => {
    const next = {
      q: query.trim(),
      role: roleFilter,
      batch: batchFilter,
      department: deptFilter,
      skill: skillFilter.trim(),
      city: cityFilter.trim(),
      facultyEndorsed: facultyEndorsedOnly ? 'true' : '',
      ...overrides,
    };
    setSearchParams(
      Object.fromEntries(Object.entries(next).filter(([, value]) => value && value !== 'all'))
    );
  }, [query, roleFilter, batchFilter, deptFilter, skillFilter, cityFilter, facultyEndorsedOnly, setSearchParams]);

  const handleSearch = (e) => {
    e.preventDefault();
    syncSearchParams();
  };

  const handleRoleChange = (nextRole) => {
    if (allUsersPoolRef.current.length > 0) {
      setResults(allUsersPoolRef.current);
    }
    setRoleFilter(nextRole);
    syncSearchParams({ role: nextRole });
  };

  const handleConnect = async (recipientId) => {
    setSentRequests((prev) => ({ ...prev, [recipientId]: 'sending' }));
    try {
      const res = await apiClient.post('/api/connections/send', { recipientId });
      if (res.success) {
        setSentRequests((prev) => ({ ...prev, [recipientId]: 'sent' }));
        setResults((prev) =>
          prev.map((u) => (u._id === recipientId ? { ...u, connectionStatus: 'pending' } : u))
        );
        showToast('Connection request sent!');
      } else {
        setSentRequests((prev) => ({ ...prev, [recipientId]: 'error' }));
        showToast(res.error || 'Could not send connection request.', 'error');
      }
    } catch (error) {
      setSentRequests((prev) => ({ ...prev, [recipientId]: 'error' }));
      showToast(error.data?.error || 'Could not send connection request.', 'error');
    }
  };

  const handleRespond = async (connectionId, action) => {
    try {
      const res = await apiClient.post(`/api/connections/connection/${connectionId}/respond`, { action });
      if (res.success) {
        loadAll({
          q: query.trim(),
          role: roleFilter,
          batch: batchFilter,
          department: deptFilter,
          skill: skillFilter.trim(),
          city: cityFilter.trim(),
          facultyEndorsed: facultyEndorsedOnly ? 'true' : '',
        });
      } else {
        showToast(res.error || 'Could not update this request.', 'error');
      }
    } catch (error) {
      showToast(error.data?.error || 'Could not update this request.', 'error');
    }
  };

  const handleMessage = (partnerId) => {
    navigate(`/messages?user=${encodeURIComponent(partnerId)}`);
  };

  const handleEndorseSkill = async (person, skill) => {
    if (endorsingSkill) return;
    const key = `${person._id}:${skill}`;
    setEndorsingSkill(key);
    try {
      const response = await apiClient.post(`/api/campus/skills/${person._id}/endorse`, { skill });
      if (!response.success) {
        showToast(response.error || 'Could not endorse this skill.', 'error');
        return;
      }
      setResults((current) => current.map((item) => item._id === person._id
        ? { ...item, facultyEndorsements: [...(item.facultyEndorsements || []), { _id: response.endorsement._id, skill, faculty: { name: user?.name } }] }
        : item));
      showToast(`${skill} endorsed for ${person.name}.`);
    } catch (error) {
      showToast(error.data?.error || 'Could not endorse this skill.', 'error');
    } finally {
      setEndorsingSkill('');
    }
  };

  const getInitials = (name) =>
    (name || 'U')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const availableBatches = Array.from(new Set(results.map((u) => u.batch).filter(Boolean))).sort().reverse();
  const availableDepts = Array.from(new Set(results.map((u) => u.department).filter(Boolean))).sort();

  const filteredResults = results.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesBatch = batchFilter === 'all' || String(u.batch) === String(batchFilter);
    const matchesDept = deptFilter === 'all' || String(u.department) === String(deptFilter);
    const matchesSkill = !skillFilter.trim() || (u.skills || []).some((skill) => skill.toLowerCase().includes(skillFilter.trim().toLowerCase()));
    const matchesCity = !cityFilter.trim() || (u.location?.city || '').toLowerCase().includes(cityFilter.trim().toLowerCase());
    const matchesEndorsement = !facultyEndorsedOnly || (u.facultyEndorsements || []).length > 0;
    const q = query.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q) ||
      (u.profession || '').toLowerCase().includes(q) ||
      (u.company || '').toLowerCase().includes(q) ||
      (u.bio || '').toLowerCase().includes(q) ||
      (u.location?.city || '').toLowerCase().includes(q) ||
      (u.skills || []).some((skill) => skill.toLowerCase().includes(q));
    return matchesRole && matchesBatch && matchesDept && matchesSkill && matchesCity && matchesEndorsement && matchesSearch;
  });

  const activeFilterCount =
    (batchFilter !== 'all' ? 1 : 0) +
    (deptFilter !== 'all' ? 1 : 0) +
    (skillFilter.trim() ? 1 : 0) +
    (cityFilter.trim() ? 1 : 0) +
    (facultyEndorsedOnly ? 1 : 0);

  const connectedPeople = myConnections.filter((person) => person && typeof person === 'object');
  const communityTitle = roleFilter === 'alumni'
    ? 'Alumni network'
    : roleFilter === 'faculty'
      ? 'Faculty directory'
      : user?.role === 'faculty' && roleFilter === 'student'
        ? 'Student talent'
        : 'Campus community';
  const communityDescription = roleFilter === 'alumni'
    ? 'Connect with alumni across chapters, companies, and cities.'
    : user?.role === 'faculty' && roleFilter === 'student'
      ? 'Find students by department, batch, skills, and faculty endorsements — or switch roles to connect with alumni & faculty.'
      : 'Find students, faculty, and alumni, manage requests, and grow your network.';

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-[#F1F8F6] via-white to-[#F4F7FB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border border-[#E5EAE7] dark:border-slate-800 p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#387E89]">MSGI ONE · MSEC</p>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#26363A] dark:text-white">{communityTitle}</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{communityDescription}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:gap-2.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setTab('network')}
            className="rounded-2xl border border-[#DCE5E1] dark:border-slate-700 bg-white/90 dark:bg-slate-900 px-4 py-2.5 text-left hover:border-[#387E89] transition-colors"
          >
            <p className="text-base sm:text-sm font-black text-[#26363A] dark:text-white tabular-nums">{connectedPeople.length}</p>
            <p className="text-[11px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400">Connections</p>
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className="rounded-2xl border border-[#DCE5E1] dark:border-slate-700 bg-white/90 dark:bg-slate-900 px-4 py-2.5 text-left hover:border-[#387E89] transition-colors"
          >
            <p className="text-base sm:text-sm font-black text-[#26363A] dark:text-white tabular-nums">{pending.length}</p>
            <p className="text-[11px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400">Requests</p>
          </button>
        </div>
      </div>
      {loadError && (
        <GlassPanel padding="p-3.5 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">Some community information could not be loaded.</p>
          <button type="button" onClick={() => loadAll({
            q: query.trim(),
            role: roleFilter,
            batch: batchFilter,
            department: deptFilter,
            skill: skillFilter.trim(),
            city: cityFilter.trim(),
            facultyEndorsed: facultyEndorsedOnly ? 'true' : '',
          })} className="text-xs font-bold text-[#2D6D76] dark:text-[#66C7C0]">
            Retry
          </button>
        </GlassPanel>
      )}

      {/* Interactive Global Network Map */}
      <WorldNetworkMap
        currentUser={user}
        users={filteredResults}
        onConnect={handleConnect}
        onMessage={handleMessage}
        sentRequests={sentRequests}
      />

      {/* Tabs + Search + Role Filters */}
      <GlassPanel padding="p-3.5 sm:p-5" className="bg-gradient-to-br from-[#F1F8F6] via-white to-[#F4F7FB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <MsgiSlidingTabs
            activeKey={tab}
            onChange={setTab}
            containerClassName="grid grid-cols-3 sm:flex sm:w-fit items-center gap-1 rounded-2xl bg-[#F7F8F5] dark:bg-slate-800/70 p-1 border border-[#E5EAE7] dark:border-slate-700"
            buttonClassName="px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold"
            tabs={[
              {
                id: 'discover',
                content: (
                  <>
                    <Users className="h-3.5 w-3.5" /> Discover ({filteredResults.length})
                  </>
                ),
              },
              {
                id: 'requests',
                content: (
                  <>
                    <Bell className="h-3.5 w-3.5" /> Requests ({pending.length})
                  </>
                ),
              },
              {
                id: 'network',
                content: (
                  <>
                    <Check className="h-3.5 w-3.5" /> Network ({connectedPeople.length})
                  </>
                ),
              },
            ]}
          />

          <MsgiSlidingTabs
            activeKey={roleFilter}
            onChange={handleRoleChange}
            containerClassName="grid grid-cols-4 gap-2 sm:flex sm:items-center sm:gap-2.5 overflow-x-auto no-scrollbar p-1 rounded-full bg-[#F7F8F5] dark:bg-slate-800/70 border border-[#E5EAE7] dark:border-slate-700"
            buttonClassName="px-2 sm:px-3.5 py-1 text-xs font-bold text-center !rounded-full"
            pillClassName="!rounded-full bg-[#387E89] shadow-sm"
            tabs={[
              { id: 'all', content: 'All Roles' },
              { id: 'student', content: 'Students' },
              { id: 'faculty', content: 'Faculty' },
              { id: 'alumni', content: 'Alumni' },
            ]}
          />
        </div>

        <form onSubmit={handleSearch} className="space-y-2.5">
          {/* Compact Search Bar with Small Icon Search Button & Mobile Filter Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (!val.trim() && searchParams.get('q')) {
                    syncSearchParams({ q: '' });
                  }
                }}
                placeholder="Search name, role, dept, or skill..."
                className="w-full h-10 rounded-xl bg-[#F7F8F5] dark:bg-slate-900/70 border border-[#DCE4E0] dark:border-slate-700 pl-9 pr-8 text-xs text-[#26363A] dark:text-white placeholder:text-slate-400 focus:border-[#387E89] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    if (searchParams.get('q')) {
                      syncSearchParams({ q: '' });
                    }
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              aria-label="Search community"
              title="Search"
              className="h-10 w-10 flex-shrink-0 inline-flex items-center justify-center rounded-xl bg-[#387E89] text-white hover:bg-[#2D6D76] active:scale-95 transition-all shadow-sm"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-expanded={showFilters}
              aria-label="Toggle filters"
              className={`sm:hidden h-10 px-3 flex-shrink-0 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${showFilters || activeFilterCount > 0
                ? 'bg-[#EAF3F2] border-[#387E89]/40 text-[#2F6A73] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]'
                : 'bg-[#F7F8F5] border-[#DCE4E0] text-[#26363A] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {activeFilterCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#387E89] text-white text-[10px] font-black flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Filter Controls: Collapsible on Mobile, Always Inline on Desktop */}
          <div className={`${showFilters ? 'grid' : 'hidden'} sm:flex sm:flex-wrap grid-cols-2 items-center gap-2 pt-0.5`}>
            <div className="w-full sm:w-36">
              <MsgiSelect
                compact
                value={batchFilter}
                onChange={setBatchFilter}
                icon={GraduationCap}
                options={[
                  { value: 'all', label: 'All Batches' },
                  ...availableBatches.map((b) => ({ value: b, label: `Batch ${b}` })),
                ]}
              />
            </div>
            <div className="w-full sm:w-48">
              <MsgiSelect
                compact
                menuAlign="right"
                value={deptFilter}
                onChange={setDeptFilter}
                icon={Building}
                options={[
                  { value: 'all', label: 'All Depts' },
                  ...DEPARTMENT_OPTIONS,
                  ...availableDepts
                    .filter((d) => !DEPARTMENT_OPTIONS.some((opt) => opt.value === d))
                    .map((d) => ({ value: d, label: d })),
                ]}
              />
            </div>
            <input
              type="search"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              placeholder="Skill"
              aria-label="Filter by skill"
              className="w-full sm:w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#387E89] focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-white"
            />
            <input
              type="search"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="City"
              aria-label="Filter by city"
              className="w-full sm:w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#387E89] focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-white"
            />
            <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-3">
              <label className="inline-flex items-center gap-2 px-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={facultyEndorsedOnly}
                  onChange={(e) => setFacultyEndorsedOnly(e.target.checked)}
                  className="rounded border-slate-300 text-[#387E89] focus:ring-[#387E89]"
                />
                Faculty-endorsed
              </label>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBatchFilter('all');
                    setDeptFilter('all');
                    setSkillFilter('');
                    setCityFilter('');
                    setFacultyEndorsedOnly(false);
                  }}
                  className="text-[11px] font-bold text-[#387E89] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </form>
      </GlassPanel>

      {/* Tab Content */}
      <div key={tab} className={tabSlideClass}>
        {tab === 'discover' && (
          <div key={roleFilter} className={roleSlideClass}>
            {loading ? (
              <DirectorySkeleton count={6} />
            ) : filteredResults.length === 0 ? (
              <GlassPanel padding="p-10 text-center">
                <p className="text-sm text-slate-500">No matching students, faculty, or alumni found.</p>
              </GlassPanel>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredResults.map((person) => {
                  const isConnected = person.connectionStatus === 'accepted';
                  const isPending = person.connectionStatus === 'pending' || sentRequests[person._id] === 'sent';
                  const roleAccent =
                    person.role === 'alumni'
                      ? {
                        hairline: 'bg-[#F1A78C]',
                        avatar: 'bg-[#387E89] text-white',
                      }
                      : person.role === 'faculty'
                        ? {
                          hairline: 'bg-[#F1A78C]',
                          avatar: 'bg-[#387E89] text-white',
                        }
                        : person.role === 'faculty'
                          ? {
                            hairline: 'bg-[#66C7C0]',
                            avatar: 'bg-[#2D6D76] text-white',
                          }
                          : person.role === 'admin'
                            ? {
                              hairline: 'bg-[#26363A]',
                              avatar: 'bg-[#26363A] text-white',
                            }
                            : {
                              hairline: 'bg-[#387E89]',
                              avatar: 'bg-[#387E89] text-white',
                            };

                  return (
                    <div
                      key={person._id}
                      className="network-directory-card relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 flex flex-col transition-all duration-200 hover:border-[#C5D8D3] hover:shadow-[0_12px_28px_rgba(38,54,58,0.07)]"
                    >
                      <div className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${roleAccent.hairline}`} />

                      <div className="relative flex items-start justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Link to={`/profile/${person._id}`} className="flex-shrink-0">
                            {person.profilePhoto ? (
                              <img
                                src={person.profilePhoto}
                                alt={person.name}
                                loading="lazy"
                                decoding="async"
                                className="network-directory-card__avatar w-12 h-12 rounded-2xl object-cover ring-2 ring-[#E5EAE7] dark:ring-slate-700 shadow-sm"
                              />
                            ) : (
                              <div className={`network-directory-card__avatar w-12 h-12 rounded-2xl font-bold text-sm flex items-center justify-center shadow-sm ${roleAccent.avatar}`}>
                                {getInitials(person.name)}
                              </div>
                            )}
                          </Link>
                          <div className="min-w-0">
                            <Link to={`/profile/${person._id}`} className="group">
                              <h3 className="network-directory-card__name font-bold text-sm sm:text-[15px] text-[#26363A] dark:text-white truncate group-hover:text-[#387E89] transition-colors">
                                {person.name}
                              </h3>
                            </Link>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {[person.department, person.batch ? `Batch ${person.batch}` : null].filter(Boolean).join(' · ') || 'MSEC Campus'}
                            </p>
                          </div>
                        </div>
                        <span className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full flex-shrink-0 ${getRoleColor(person.role)}`}>
                          {getRoleLabel(person.role)}
                        </span>
                      </div>

                      {(person.profession || person.company || person.institution || person.location?.city) && (() => {
                        const rawProf = (person.profession || '').trim();
                        const atParts = rawProf.includes(' @ ') ? rawProf.split(' @ ') : null;
                        let degreeOrRole = atParts ? atParts[0].trim() : rawProf;
                        if (person.role === 'student' && person.department && /^B\.(?:E|Tech)\.?\s+[A-Za-z&]+\s+Undergrad$/i.test(degreeOrRole)) {
                          degreeOrRole = degreeOrRole.replace(/^(B\.(?:E|Tech)\.?\s+)[A-Za-z&]+(\s+Undergrad)$/i, `$1${person.department}$2`);
                        }
                        const orgOrCollege = (person.company || (atParts ? atParts[1] : '') || person.institution || '').trim();
                        const RoleMetaIcon = person.role === 'student' ? GraduationCap : Building;

                        return (
                          <div className="space-y-1.5 pb-2.5 border-b border-[#F1F5F3] dark:border-slate-800/80">
                            {(degreeOrRole || orgOrCollege) && (
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <RoleMetaIcon className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                                {degreeOrRole && (
                                  <span className="text-xs font-semibold text-[#26363A] dark:text-slate-100 truncate">
                                    {degreeOrRole}
                                  </span>
                                )}
                                {orgOrCollege && (
                                  <span className="inline-flex items-center rounded-md bg-[#EAF3F2] dark:bg-[#387E89]/20 border border-[#D4E6E2] dark:border-[#387E89]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#2F6A73] dark:text-[#8DD7CF] flex-shrink-0">
                                    {orgOrCollege}
                                  </span>
                                )}
                              </div>
                            )}
                            {person.location?.city && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                                <span className="truncate">
                                  {person.location.city}
                                  {person.location.country ? `, ${person.location.country}` : ''}
                                </span>
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 mt-2.5 line-clamp-2 min-h-[2.4rem]">
                        {person.bio || 'MSEC campus network member'}
                      </p>

                      {Array.isArray(person.skills) && person.skills.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-3">
                          {person.skills.slice(0, 3).map((sk) => (
                            <span
                              key={sk}
                              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-lg bg-[#F4F7F6] dark:bg-slate-800 text-[#354B4F] dark:text-slate-300 border border-[#E5EAE7] dark:border-slate-700/60 ${user?.role === 'faculty' && person.role === 'student' && person.department === user.department ? 'cursor-pointer hover:border-[#387E89] hover:text-[#2D6D76]' : ''}`}
                              title={user?.role === 'faculty' && person.role === 'student' && person.department === user.department ? `Endorse ${sk}` : undefined}
                              onClick={user?.role === 'faculty' && person.role === 'student' && person.department === user.department
                                ? () => handleEndorseSkill(person, sk)
                                : undefined}
                              role={user?.role === 'faculty' && person.role === 'student' && person.department === user.department ? 'button' : undefined}
                              tabIndex={user?.role === 'faculty' && person.role === 'student' && person.department === user.department ? 0 : undefined}
                              onKeyDown={user?.role === 'faculty' && person.role === 'student' && person.department === user.department
                                ? (event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    handleEndorseSkill(person, sk);
                                  }
                                }
                                : undefined}
                            >
                              {sk}
                              {endorsingSkill === `${person._id}:${sk}` ? ' · Saving…' : user?.role === 'faculty' && person.role === 'student' && person.department === user.department ? ' · Endorse' : ''}
                            </span>
                          ))}
                          {person.skills.length > 3 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#EAF3F2] text-[#2F6A73]">
                              +{person.skills.length - 3}
                            </span>
                          )}
                        </div>
                      )}

                      {(person.facultyEndorsements?.length > 0 || person.campusBadges?.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {person.facultyEndorsements?.slice(0, 2).map((endorsement) => (
                            <span key={endorsement._id} className="inline-flex items-center gap-1 rounded-full bg-[#E8F4F1] px-2 py-0.5 text-[9px] font-bold text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                              <ShieldCheck className="h-3 w-3" /> {endorsement.skill}
                            </span>
                          ))}
                          {person.campusBadges?.map((badge) => (
                            <span key={badge.id} className="rounded-full bg-[#FFF1E9] px-2 py-0.5 text-[9px] font-bold text-[#8A4632] dark:bg-[#E88B6B]/20 dark:text-[#F1A78C]">
                              {badge.label}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 mt-auto pt-3.5 border-t border-[#EEF2F0] dark:border-slate-800">
                        {isConnected ? (
                          <button
                            type="button"
                            onClick={() => handleMessage(person._id)}
                            className="flex-1 btn-royal text-white py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <MessageSquare className="h-3.5 w-3.5" /> Message
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleConnect(person._id)}
                            className="flex-1 btn-royal text-white py-2 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                          >
                            {isPending ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Pending
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3.5 w-3.5" /> Connect
                              </>
                            )}
                          </button>
                        )}
                        <Link
                          to={`/profile/${person._id}`}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Profile
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      {tab === 'requests' && (
        pending.length === 0 ? (
          <GlassPanel padding="p-10 text-center">
            <p className="text-sm text-slate-500">No pending connection requests.</p>
          </GlassPanel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pending.map((req) => {
              const sender = req.requesterId;
              return (
                  <GlassPanel key={req._id} className="network-directory-card" padding="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {sender?.profilePhoto ? (
                        <img
                          src={sender.profilePhoto}
                          alt={sender?.name || 'Member'}
                          loading="lazy"
                          decoding="async"
                          className="w-11 h-11 rounded-full object-cover flex-shrink-0 border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="network-directory-card__avatar w-11 h-11 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {getInitials(sender?.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="network-directory-card__name text-sm font-bold text-slate-900 dark:text-white truncate">{sender?.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {getRoleLabel(sender?.role)} {sender?.department ? `· ${sender.department}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRespond(req._id, 'accept')}
                        className="btn-royal text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1"
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(req._id, 'reject')}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                        aria-label="Ignore"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </GlassPanel>
        );
              })}
    </div>
  )
        )
}

{
  tab === 'network' && (
    connectedPeople.length === 0 ? (
      <GlassPanel padding="p-10 text-center">
        <p className="text-sm text-slate-500">No connections yet. Explore the map and Discover tab above!</p>
      </GlassPanel>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {connectedPeople.map((person) => (
          <GlassPanel key={person._id} className="network-directory-card" padding="p-4 flex items-center justify-between gap-3">
            <Link to={`/profile/${person._id}`} className="flex items-center gap-3 min-w-0">
              {person.profilePhoto ? (
                <img
                  src={person.profilePhoto}
                  alt={person.name}
                  loading="lazy"
                  decoding="async"
                  className="w-11 h-11 rounded-full object-cover flex-shrink-0 border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="network-directory-card__avatar w-11 h-11 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                  {getInitials(person.name)}
                </div>
              )}
              <div className="min-w-0">
                <p className="network-directory-card__name text-sm font-bold text-slate-900 dark:text-white truncate">{person.name}</p>
                <p className="text-xs text-slate-500 truncate">
                  {getRoleLabel(person.role)} {person.department ? `· ${person.department}` : ''}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => handleMessage(person._id)}
              className="btn-royal text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1 flex-shrink-0"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </button>
          </GlassPanel>
        ))}
      </div>
    )
  )
}
      </div >
    </div >
  );
}
