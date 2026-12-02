import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  UserPlus,
  Bell,
  Users,
  MessageSquare,
  Check,
  X,
  MapPin,
  Building,
  GraduationCap,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import WorldNetworkMap from '../components/WorldNetworkMap.jsx';
import { DirectorySkeleton } from '../components/MsgiLoader.jsx';
import { MsgiSelect, DEPARTMENT_OPTIONS } from '../components/MsgiSelect.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleColor, getRoleLabel } from '../utils/auth.js';

const communityMemoryCache = new Map();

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
  const initialCache = (!new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').get('q'))
    ? readCommunityCache(userId)
    : null;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [roleFilter, setRoleFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [results, setResults] = useState(() => initialCache?.results || []);
  const [pending, setPending] = useState(() => initialCache?.pending || []);
  const [myConnections, setMyConnections] = useState(() => initialCache?.myConnections || []);
  const [sentRequests, setSentRequests] = useState({});
  const [tab, setTab] = useState('discover');
  const [loading, setLoading] = useState(() => !initialCache);
  const [loadError, setLoadError] = useState(false);

  const loadAll = useCallback(async (searchText = '') => {
    const trimmed = searchText.trim();
    const cached = !trimmed ? readCommunityCache(userId) : null;
    if (cached) {
      setResults(cached.results || []);
      setPending(cached.pending || []);
      setMyConnections(cached.myConnections || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLoadError(false);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (trimmed) qs.set('q', trimmed);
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

      if (nextResults) setResults(nextResults); else failed = true;
      if (nextPending) setPending(nextPending); else failed = true;
      if (nextConns) setMyConnections(nextConns); else failed = true;

      if (!trimmed && nextResults && nextPending && nextConns) {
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
    const initialQuery = searchParams.get('q') || '';
    setQuery(initialQuery);
    loadAll(initialQuery);
  }, [loadAll, searchParams]);

  const handleSearch = (e) => {
    e.preventDefault();
    const searchText = query.trim();
    setSearchParams(searchText ? { q: searchText } : {});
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
        loadAll(query);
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
    const matchesSearch =
      !query.trim() ||
      (u.name || '').toLowerCase().includes(query.toLowerCase()) ||
      (u.department || '').toLowerCase().includes(query.toLowerCase()) ||
      (u.profession || '').toLowerCase().includes(query.toLowerCase()) ||
      (u.company || '').toLowerCase().includes(query.toLowerCase()) ||
      (u.bio || '').toLowerCase().includes(query.toLowerCase());
    return matchesRole && matchesBatch && matchesDept && matchesSearch;
  });

  const connectedPeople = myConnections.filter((person) => person && typeof person === 'object');

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#387E89]">MSGI ONE · MSEC</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#26363A] dark:text-white">Campus community</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Find people, manage requests, and grow your network.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2">
            <p className="text-sm font-bold text-[#26363A] dark:text-white">{connectedPeople.length}</p>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Connections</p>
          </div>
          <div className="rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2">
            <p className="text-sm font-bold text-[#26363A] dark:text-white">{pending.length}</p>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Requests</p>
          </div>
        </div>
      </div>
      {loadError && (
        <GlassPanel padding="p-3.5 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">Some community information could not be loaded.</p>
          <button type="button" onClick={() => loadAll(query)} className="text-xs font-bold text-[#2D6D76] dark:text-[#66C7C0]">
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
      <GlassPanel padding="p-3.5 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 mb-3">
          <div className="grid grid-cols-3 sm:flex sm:w-fit items-center gap-1 rounded-2xl bg-[#F7F8F5] dark:bg-slate-800/70 p-1 border border-[#E5EAE7] dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('discover')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                tab === 'discover'
                  ? 'bg-[#387E89] text-white shadow-sm'
                  : 'text-[#26363A]/70 dark:text-slate-300 hover:text-[#387E89]'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Discover ({filteredResults.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                tab === 'requests'
                  ? 'bg-[#387E89] text-white shadow-sm'
                  : 'text-[#26363A]/70 dark:text-slate-300 hover:text-[#387E89]'
              }`}
            >
              <Bell className="h-3.5 w-3.5" /> Requests ({pending.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('network')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                tab === 'network'
                  ? 'bg-[#387E89] text-white shadow-sm'
                  : 'text-[#26363A]/70 dark:text-slate-300 hover:text-[#387E89]'
              }`}
            >
              <Check className="h-3.5 w-3.5" /> Network ({connectedPeople.length})
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All Roles' },
              { id: 'student', label: 'Students' },
              { id: 'faculty', label: 'Faculty' },
              { id: 'alumni', label: 'Alumni' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoleFilter(r.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                  roleFilter === r.id
                    ? 'bg-[#387E89] text-white border-[#387E89] shadow-sm'
                    : 'bg-[#F7F8F5] dark:bg-slate-800 text-[#26363A] dark:text-slate-300 border-[#E5EAE7] dark:border-slate-700 hover:border-[#387E89]/50'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, role, company, dept, or skill..."
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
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
            <button type="submit" className="hidden sm:inline-flex btn-royal text-white px-5 py-2.5 text-xs font-bold">
              Search
            </button>
          </div>
        </form>
      </GlassPanel>

      {/* Tab Content */}
      {tab === 'discover' && (
        loading ? (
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
                  className="network-directory-card relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 flex flex-col"
                >
                  <div className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${roleAccent.hairline}`} />

                  <div className="relative flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Link to={`/profile/${person._id}`} className="flex-shrink-0">
                        {person.profilePhoto ? (
                          <img
                            src={person.profilePhoto}
                            alt={person.name}
                            className="network-directory-card__avatar w-12 h-12 rounded-2xl object-cover border-2 border-white shadow-sm"
                          />
                        ) : (
                          <div className={`network-directory-card__avatar w-12 h-12 rounded-2xl font-bold text-sm flex items-center justify-center shadow-sm ${roleAccent.avatar}`}>
                            {getInitials(person.name)}
                          </div>
                        )}
                      </Link>
                      <div className="min-w-0">
                        <Link to={`/profile/${person._id}`} className="group">
                          <h3 className="network-directory-card__name font-bold text-sm sm:text-base text-[#0c2342] dark:text-white truncate">
                            {person.name}
                          </h3>
                        </Link>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {[person.department, person.batch ? `Batch ${person.batch}` : null].filter(Boolean).join(' · ') || 'MSEC Campus'}
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full flex-shrink-0 ${getRoleColor(person.role)}`}>
                      {getRoleLabel(person.role)}
                    </span>
                  </div>

                  {person.profession && (
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {person.profession}{person.company ? ` @ ${person.company}` : ''}
                    </p>
                  )}
                  {person.location?.city && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                      <MapPin className="h-3 w-3 text-rose-500 flex-shrink-0" />
                      <span className="truncate">{person.location.city}{person.location.country ? `, ${person.location.country}` : ''}</span>
                    </p>
                  )}

                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 line-clamp-2 flex-1">
                    {person.bio || 'MSEC campus network member'}
                  </p>

                  {Array.isArray(person.skills) && person.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3">
                      {person.skills.slice(0, 3).map((sk) => (
                        <span
                          key={sk}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800">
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
        )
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
                    <div className="network-directory-card__avatar w-11 h-11 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                      {getInitials(sender?.name)}
                    </div>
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
      )}

      {tab === 'network' && (
        connectedPeople.length === 0 ? (
          <GlassPanel padding="p-10 text-center">
            <p className="text-sm text-slate-500">No connections yet. Explore the map and Discover tab above!</p>
          </GlassPanel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {connectedPeople.map((person) => (
              <GlassPanel key={person._id} className="network-directory-card" padding="p-4 flex items-center justify-between gap-3">
                <Link to={`/profile/${person._id}`} className="flex items-center gap-3 min-w-0">
                  <div className="network-directory-card__avatar w-11 h-11 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {getInitials(person.name)}
                  </div>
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
      )}
    </div>
  );
}
