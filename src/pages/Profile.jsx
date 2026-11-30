import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Mail, Phone, Building, GraduationCap, ShieldCheck, Cake, Gift } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import PostCard from '../components/PostCard.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleLabel, getRoleColor, getRoleIcon, isBirthdayToday } from '../utils/auth.js';

export default function Profile({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [wished, setWished] = useState(false);
  const [loading, setLoading] = useState(true);
  const isSelf = id === 'self' || id === user?.id;

  useEffect(() => {
    loadProfile();
  }, [id, user]);

  const loadProfile = async () => {
    try {
      const targetId = isSelf ? user?.id : id;
      const [pRes, postsRes] = await Promise.allSettled([
        apiClient.get(`/api/users/user/${targetId}`),
        apiClient.get(`/api/users/user/${targetId}/posts`),
      ]);
      if (pRes.status === 'fulfilled' && pRes.value.success) {
        setProfile(pRes.value.user);
        setConnectionStatus(pRes.value.user.connectionStatus || null);
      }
      if (postsRes.status === 'fulfilled' && postsRes.value.success) {
        setPosts(postsRes.value.posts || []);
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
    return (
      <div className="flex items-center justify-center min-h-[500px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-violet-600"></div>
      </div>
    );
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
      <GlassPanel padding="p-0 overflow-hidden">
        <div className="relative">
          {profile.coverPhoto ? (
            <img src={profile.coverPhoto} alt="Cover" className="w-full h-44 object-cover" />
          ) : (
            <div className={`w-full h-36 ${birthdayToday ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-violet-600' : 'royal-gradient'}`} />
          )}
          <div className="absolute -bottom-10 left-6 sm:left-8 z-10">
            <div className={`relative rounded-full p-1 ${birthdayToday ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-violet-600 shadow-xl' : 'bg-white dark:bg-slate-900 shadow-lg'}`}>
              {profile.profilePhoto ? (
                <img src={profile.profilePhoto} alt={profile.name} className="w-24 h-24 rounded-full border-4 border-white dark:border-slate-900 object-cover" />
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-white dark:border-slate-900 bg-slate-900 text-white font-black text-2xl flex items-center justify-center">
                  {initials}
                </div>
              )}
              {birthdayToday && (
                <span
                  title="Birthday Today!"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-amber-400 border-2 border-white dark:border-slate-900 flex items-center justify-center text-sm shadow-md"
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
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold ${rc.color}`}>
                  <rc.icon className="h-3.5 w-3.5" /> {getRoleLabel(profile.role)}
                </div>
                {birthdayToday && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-100 to-rose-100 text-rose-700 border border-rose-200 animate-pulse">
                    <Cake className="h-3.5 w-3.5 text-rose-600" /> Birthday Today!
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tighter text-slate-900 dark:text-white">{profile.name}</h1>
              {profile.department && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{profile.department} {profile.batch ? `• ${profile.batch}` : ''}</p>
              )}
            </div>
            {!isSelf && (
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
                    <button onClick={() => navigate('/messages')} className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl hover:bg-slate-200 transition-colors" title="Message">
                      <Mail className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            )}
            {isSelf && (
              <button onClick={() => navigate('/settings')} className="btn-gold text-white text-sm px-4 py-2 rounded-xl transition-all">Edit Profile</button>
            )}
          </div>
        </div>
      </GlassPanel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Posts */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">Posts</h2>
          {posts.length === 0 ? (
            <GlassPanel padding="p-12 text-center">
              <p className="text-slate-500 dark:text-slate-400">No posts yet.</p>
            </GlassPanel>
          ) : (
            posts.map(post => (
              <PostCard key={post._id} post={post} currentUser={user} />
            ))
          )}
        </div>

        {/* Right: Details */}
        <div className="space-y-4">
          <GlassPanel padding="p-5">
            <h3 className="font-bold text-lg mb-4 text-slate-900 dark:text-white">About</h3>
            {profile.bio ? (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{profile.bio}</p>
            ) : (
              <p className="text-sm text-slate-400 italic">No bio yet.</p>
            )}
            <div className="mt-4 space-y-2">
              {profile.phoneNumber && (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Phone className="h-4 w-4 text-slate-400" /> {profile.phoneNumber}
                </div>
              )}
              {profile.email && (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Mail className="h-4 w-4 text-slate-400" /> {profile.email}
                </div>
              )}
            </div>
          </GlassPanel>

          {profile.skills?.length && (
            <GlassPanel padding="p-5">
              <h3 className="font-bold text-lg mb-3 text-slate-900 dark:text-white">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map(s => (
                  <span key={s} className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {s}
                  </span>
                ))}
              </div>
            </GlassPanel>
          )}
        </div>
      </div>
    </div>
  );
}
