import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Mail, Phone, Building, GraduationCap, ShieldCheck, BadgeCheck, Sparkles, Cake, Gift, Bookmark, Settings as SettingsIcon, LogOut, Newspaper, Users, BriefcaseBusiness, CalendarDays, HeartHandshake, Share2, Trophy, Handshake } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import { ProfileSkeleton } from '../components/MsgiLoader.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleLabel, getRoleColor, getRoleIcon, isBirthdayToday } from '../utils/auth.js';

export default function Profile({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [postCount, setPostCount] = useState(null);
  const [connectionCount, setConnectionCount] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [campusImpact, setCampusImpact] = useState(null);
  const [wished, setWished] = useState(false);
  const [loading, setLoading] = useState(true);
  const isSelf = id === 'self' || id === user?.id;

  useEffect(() => {
    setLoading(true);
    setProfile(null);
    setPosts([]);
    setPostCount(null);
    setConnectionCount(null);
    setCampusImpact(null);
    loadProfile();
  }, [id, user]);

  const loadProfile = async () => {
    try {
      const targetId = isSelf ? user?.id : id;
      const [pRes, postsRes, postsCountRes, connectionsRes, impactRes] = await Promise.allSettled([
        apiClient.get(`/api/users/user/${targetId}`),
        apiClient.get(`/api/users/user/${targetId}/posts`),
        apiClient.get(`/api/posts/user/${targetId}/count`),
        apiClient.get(`/api/connections/count/${targetId}`),
        apiClient.get(`/api/campus/impact/${targetId}`, { cache: false }),
      ]);
      if (pRes.status === 'fulfilled' && pRes.value.success) {
        const freshUser = pRes.value.user;
        setProfile(freshUser);
        setConnectionStatus(freshUser.connectionStatus || null);
        if (isSelf && freshUser) {
          try {
            const stored = JSON.parse(localStorage.getItem('msgione_user') || '{}');
            const nextPhoto = freshUser.profilePhoto || '';
            const nextCover = freshUser.coverPhoto || '';
            if (
              stored.profilePhoto !== nextPhoto ||
              stored.coverPhoto !== nextCover ||
              stored.name !== freshUser.name
            ) {
              localStorage.setItem(
                'msgione_user',
                JSON.stringify({
                  ...stored,
                  name: freshUser.name,
                  profilePhoto: nextPhoto,
                  coverPhoto: nextCover,
                  department: freshUser.department,
                  batch: freshUser.batch,
                })
              );
              window.dispatchEvent(new Event('authStateChanged'));
            }
          } catch {
            // ignore storage errors
          }
        }
      }
      if (postsRes.status === 'fulfilled' && postsRes.value.success) {
        setPosts(postsRes.value.posts || []);
      }
      if (postsCountRes.status === 'fulfilled' && postsCountRes.value.success) {
        setPostCount(postsCountRes.value.count);
      }
      if (connectionsRes.status === 'fulfilled' && connectionsRes.value.success) {
        setConnectionCount(connectionsRes.value.count);
      }
      if (impactRes.status === 'fulfilled' && impactRes.value.success) {
        setCampusImpact(impactRes.value.impact);
      }
    } catch (e) {
      console.error('Profile load error', e);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    if (!profile) return;
    if (connectionStatus === 'pending') {
      showToast('Connection request already pending.', 'info');
      return;
    }
    try {
      const res = await apiClient.post('/api/connections/send', { recipientId: profile._id });
      if (res.success) {
        setConnectionStatus('pending');
        showToast('Connection request sent!');
      }
    } catch (e) {
      showToast(e.data?.error || 'Failed to send request', 'error');
    }
  };

  const timeAgo = (date) => {
    const d = new Date(date);
    const now = new Date();
    const seconds = Math.floor((now - d) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const roleConfig = {
    student: { color: 'bg-blue-50 text-blue-700 border-blue-100', icon: GraduationCap },
    faculty: { color: 'bg-violet-50 text-violet-700 border-violet-100', icon: Building },
    alumni: { color: 'bg-gold-50 text-gold-700 border-gold-100', icon: ShieldCheck },
    admin: { color: 'bg-slate-50 text-slate-700 border-slate-100', icon: ShieldCheck },
  };
  const rc = roleConfig[profile?.role || 'student'] || roleConfig.student;

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!profile) {
    return (
      <GlassPanel padding="p-12 text-center">
        <h3 className="font-bold text-lg text-slate-900 dark:text-white">Profile not found</h3>
        <button onClick={() => navigate('/dashboard')} className="mt-4 btn-royal text-white px-6 py-2">Back to Dashboard</button>
      </GlassPanel>
    );
  }

  const birthdayToday = isBirthdayToday(profile?.dateOfBirth);
  const profileBadges = [...(profile.campusBadges || []), ...(campusImpact?.badges || [])]
    .filter((badge, index, badges) => badges.findIndex((item) => item.id === badge.id) === index);
  const roleMetrics = profile.role === 'faculty'
    ? [
      { key: 'opportunitiesPosted', label: 'Opportunities posted', icon: BriefcaseBusiness },
      { key: 'studentsEndorsed', label: 'Students endorsed', icon: ShieldCheck },
      { key: 'eventsHosted', label: 'Events hosted', icon: CalendarDays },
    ]
    : profile.role === 'alumni'
      ? [
        { key: 'studentsHelped', label: 'Students helped', icon: HeartHandshake },
        { key: 'referralsShared', label: 'Referrals shared', icon: Share2 },
        { key: 'competitionsSponsored', label: 'Competitions sponsored', icon: Trophy },
        { key: 'mentorshipsCompleted', label: 'Mentorships completed', icon: Handshake },
      ]
      : [
        { key: 'facultyEndorsements', label: 'Faculty-endorsed skills', value: profile.facultyEndorsements?.length || 0, icon: ShieldCheck },
      ];
  const profileMetrics = [
    { key: 'posts', label: 'Posts', value: postCount ?? '—', icon: Newspaper, href: '#profile-updates' },
    { key: 'connections', label: 'Connections', value: connectionCount ?? '—', icon: Users, to: '/connections' },
    ...roleMetrics.map((metric) => ({
      ...metric,
      value: metric.value ?? campusImpact?.[metric.key] ?? '—',
    })),
  ];
  const metricGridCols =
    profileMetrics.length === 3
      ? 'lg:grid-cols-3'
      : profileMetrics.length === 4
      ? 'lg:grid-cols-4'
      : profileMetrics.length === 5
      ? 'lg:grid-cols-5'
      : 'lg:grid-cols-6';
  const metricCardClass = 'group flex min-h-[60px] sm:min-h-[88px] items-center gap-2.5 sm:gap-3 rounded-2xl border border-[#E5EAE7] bg-white/90 backdrop-blur-sm px-3 py-2 sm:px-3.5 sm:py-3 text-left shadow-[0_2px_10px_rgba(38,54,58,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#387E89]/40 hover:shadow-[0_8px_22px_rgba(56,126,137,0.1)] dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-[#387E89]/60';
  const metricIconClass = profile.role === 'alumni'
    ? 'bg-[#FFF1E9] text-[#8A4632] dark:bg-[#E88B6B]/15 dark:text-[#F1A78C]'
    : profile.role === 'faculty'
      ? 'bg-[#E8F4F1] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]'
      : 'bg-[#E8F4F1] text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]';
  const initials = (profile?.name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSendBirthdayWish = async () => {
    if (!profile?._id || wished) return;
    try {
      const res = await apiClient.post(`/api/birthday/${profile._id}/wish`);
      if (res.success) setWished(true);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Profile Header */}
      <GlassPanel padding={`p-0 overflow-hidden ${birthdayToday ? 'border-[#F5C6D6] bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE]' : ''}`}>
        <div className="relative">
          {profile.coverPhoto ? (
            <img src={profile.coverPhoto} alt="Cover" loading="eager" decoding="async" className="w-full h-44 object-cover" />
          ) : (
            <div className={`w-full h-36 ${birthdayToday ? 'bg-gradient-to-r from-[#F9A8D4] via-[#FBCFE8] to-[#FDE68A]' : 'royal-gradient'}`} />
          )}
          <div className="absolute -bottom-10 left-6 sm:left-8 z-10">
            <div className={`relative rounded-full ${birthdayToday ? 'p-1.5 bg-gradient-to-tr from-[#F9A8D4] via-[#FDE68A] to-[#EC7CA8] shadow-[0_0_26px_rgba(236,124,168,0.48)]' : 'p-1 bg-white dark:bg-slate-900 shadow-lg'}`}>
              {profile.profilePhoto ? (
                <img src={profile.profilePhoto} alt={profile.name} loading="eager" decoding="async" className="w-24 h-24 rounded-full border-4 border-white dark:border-slate-900 object-cover" />
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-white dark:border-slate-900 bg-slate-900 text-white font-black text-2xl flex items-center justify-center">
                  {initials}
                </div>
              )}
              {birthdayToday && (
                <span
                  title="Birthday Today!"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-gradient-to-br from-[#FFF5F8] to-[#FBCFE8] border-2 border-white dark:border-slate-900 flex items-center justify-center text-sm shadow-md"
                >
                  🎂
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="px-6 sm:px-8 pb-6 pt-14">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${getRoleColor(profile.role)}`}>
                  <rc.icon className="h-3.5 w-3.5" /> {getRoleLabel(profile.role)}
                </div>
                {(['faculty', 'alumni', 'admin'].includes(profile.role) || profile.emailVerified) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#BBE6E0] bg-gradient-to-r from-[#EBF9F7] to-[#E0F5F2] px-3 py-1 text-xs font-bold text-[#1F5E5B] shadow-[0_1px_2px_rgba(72,176,168,0.1)] dark:border-[#387E89]/40 dark:from-[#387E89]/25 dark:to-[#387E89]/15 dark:text-[#8DD7CF]">
                    <BadgeCheck className="h-3.5 w-3.5 text-[#387E89] dark:text-[#66C7C0]" /> Verified MSEC
                  </span>
                )}
                {birthdayToday && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-[#FFF5F8] via-[#FCEBF2] to-[#FADCE9] text-[#A83B6B] border border-[#F5C6D6] shadow-[0_2px_10px_rgba(236,124,168,0.18)]">
                    <Cake className="h-3.5 w-3.5 text-[#E56997]" /> Birthday Today! <Gift className="h-3 w-3 text-[#EC7CA8]" />
                  </span>
                )}
                {profileBadges.map((badge) => (
                  <span key={badge.id} className="inline-flex items-center gap-1 rounded-full border border-[#F4CBB9] bg-gradient-to-r from-[#FFF4EF] to-[#FCE9E1] px-3 py-1 text-xs font-bold text-[#8E4731] shadow-[0_1px_2px_rgba(232,139,107,0.1)] dark:border-[#E88B6B]/40 dark:from-[#E88B6B]/20 dark:to-[#E88B6B]/10 dark:text-[#F7B9A3]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#D67352]" /> {badge.label}
                  </span>
                ))}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tighter text-slate-900 dark:text-white">{profile.name}</h1>
              {profile.department && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{profile.department} {profile.batch ? `• ${profile.batch}` : ''}</p>
              )}
            </div>
            {isSelf ? (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
                {birthdayToday && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('msgione:openBirthdayLetter'))}
                    className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EC7CA8] to-[#E56997] hover:brightness-105 text-xs font-bold text-white shadow-sm transition-all"
                  >
                    <Cake className="h-3.5 w-3.5" /> Open Birthday Letter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/settings')}
                  className="col-span-2 sm:col-span-1 sm:order-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-[#387E89] hover:bg-[#2D6D76] text-xs font-bold text-white shadow-sm transition-colors"
                >
                  <SettingsIcon className="h-3.5 w-3.5" /> Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/saved')}
                  className="sm:order-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5EAE7] bg-[#F7F8F5] hover:bg-white text-xs font-bold text-[#26363A] transition-colors"
                >
                  <Bookmark className="h-3.5 w-3.5 text-[#387E89]" /> Saved Posts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem('msgione_token');
                    localStorage.removeItem('msgione_user');
                    window.dispatchEvent(new Event('authStateChanged'));
                    navigate('/login');
                  }}
                  className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-600 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" /> Logout
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {birthdayToday && (
                  <button
                    type="button"
                    disabled={wished}
                    onClick={handleSendBirthdayWish}
                    className="btn-gold text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 disabled:opacity-70"
                  >
                    <Gift className="h-3.5 w-3.5" /> {wished ? 'Wished 🎂' : 'Send Birthday Wish'}
                  </button>
                )}
                {connectionStatus === 'pending' ? (
                  <button disabled className="btn-gold text-white text-sm px-4 py-2 rounded-xl opacity-70">Pending</button>
                ) : (
                  <>
                    <button onClick={handleConnect} className={`${connectionStatus === 'accepted' ? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200 hover:bg-slate-200' : 'btn-royal text-white'} text-sm font-bold px-4 py-2 rounded-xl transition-all`}>
                      {connectionStatus === 'accepted' ? 'Connected' : 'Connect'}
                    </button>
                    <button onClick={() => navigate(`/messages?user=${encodeURIComponent(profile._id)}`)} className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl hover:bg-slate-200 transition-colors" title="Message">
                      <Mail className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-4 sm:mt-5 border-t border-[#E5EAE7] pt-3.5 sm:pt-4 dark:border-slate-800">
            <div className="mb-2.5 sm:mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#26363A] dark:text-white">
                  {profile.role === 'faculty' ? 'Faculty impact' : profile.role === 'alumni' ? 'Alumni impact' : 'Campus activity'}
                </h2>
                <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {profile.role === 'faculty'
                    ? 'Your contribution to student growth and campus life'
                    : profile.role === 'alumni'
                      ? 'Your support and connections across the MSEC network'
                      : 'Your posts, network, and verified skills'}
                </p>
              </div>
              {isSelf && (
                <span className="flex-shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#E8F4F1] dark:bg-[#387E89]/20 px-2.5 py-1 text-[10px] font-bold text-[#2D6D76] dark:text-[#8DD7CF] whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#387E89] dark:bg-[#66C7C0]" />
                  Live stats
                </span>
              )}
            </div>
            <div className={`grid grid-cols-2 gap-2 sm:gap-2.5 sm:grid-cols-3 ${metricGridCols}`}>
              {profileMetrics.map((metric, idx) => {
                const MetricIcon = metric.icon;
                const spanOddLastOnMobile =
                  profileMetrics.length % 2 === 1 && idx === profileMetrics.length - 1
                    ? 'col-span-2 sm:col-span-1'
                    : '';
                const cardCls = `${metricCardClass} ${spanOddLastOnMobile}`;
                const content = (
                  <>
                    <span className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${metricIconClass}`}>
                      <MetricIcon aria-hidden="true" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base sm:text-xl font-black leading-none tracking-tight tabular-nums text-[#26363A] dark:text-white">{metric.value}</span>
                      <span className="mt-1 sm:mt-1.5 block text-[10px] sm:text-[11px] font-semibold leading-tight text-slate-500 dark:text-slate-400">{metric.label}</span>
                    </span>
                  </>
                );
                if (metric.href) {
                  return <a key={metric.key} href={metric.href} className={cardCls} aria-label={`${metric.value} ${metric.label}. View posts`}>{content}</a>;
                }
                if (metric.to) {
                  return <Link key={metric.key} to={metric.to} className={cardCls} aria-label={`${metric.value} ${metric.label}. Explore community`}>{content}</Link>;
                }
                return <div key={metric.key} className={cardCls}>{content}</div>;
              })}
            </div>
          </div>
        </div>
      </GlassPanel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Updates */}
        <div id="profile-updates" className="lg:col-span-8 space-y-4 scroll-mt-24">
          <h2 className="font-bold text-lg text-[#26363A] dark:text-white">Updates</h2>
          {posts.length === 0 ? (
            <GlassPanel padding="p-12 text-center">
              <p className="text-slate-500 dark:text-slate-400">No updates yet.</p>
            </GlassPanel>
          ) : (
            posts.map(post => (
              <PostCard key={post._id} post={post} currentUser={user} />
            ))
          )}
        </div>

        {/* Right: Details */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="font-bold text-lg text-[#26363A] dark:text-white">Details</h2>
          <GlassPanel padding="p-5">
            <h3 className="font-bold text-base mb-3 text-[#26363A] dark:text-white">About</h3>
            {profile.bio ? (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{profile.bio}</p>
            ) : (
              <p className="text-sm text-slate-400 italic">No bio yet.</p>
            )}
            <div className="mt-4 pt-3 border-t border-[#E5EAE7]/70 dark:border-slate-800 space-y-2">
              {profile.phoneNumber && (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Phone className="h-4 w-4 text-[#387E89] flex-shrink-0" /> {profile.phoneNumber}
                </div>
              )}
              {profile.email && (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Mail className="h-4 w-4 text-[#387E89] flex-shrink-0" /> <span className="truncate">{profile.email}</span>
                </div>
              )}
            </div>
          </GlassPanel>

          {profile.skills?.length > 0 && (
            <GlassPanel padding="p-5">
              <h3 className="font-bold text-base mb-3 text-[#26363A] dark:text-white">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map(s => (
                  <span key={s} className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#F4FAF9] dark:bg-slate-800 text-[#2D6D76] dark:text-[#8DD7CF] border border-[#CFE2DE] dark:border-slate-700">
                    {s}
                  </span>
                ))}
              </div>
            </GlassPanel>
          )}
          {profile.role === 'student' && profile.facultyEndorsements?.length > 0 && (
            <GlassPanel padding="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-[#387E89]" /> Faculty-endorsed skills
              </h3>
              <div className="space-y-2">
                {profile.facultyEndorsements.map((endorsement) => (
                  <div key={endorsement._id} className="rounded-xl bg-[#F1F8F6] px-3 py-2.5 dark:bg-slate-800">
                    <p className="text-xs font-bold text-[#2D6D76] dark:text-[#8DD7CF]">{endorsement.skill}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      Endorsed by {endorsement.faculty?.name || 'Faculty'}{endorsement.faculty?.department ? ` · ${endorsement.faculty.department}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </GlassPanel>
          )}
        </div>
      </div>
    </div>
  );
}
