import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Cake, Gift, Heart, Check, Users } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import { MsgiLoader, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

export default function Birthday() {
  const { showToast } = useToast();
  const [birthdays, setBirthdays] = useState([]);
  const [wishing, setWishing] = useState(new Set());
  const [loading, startLoading, finishLoading] = useMinimumLoaderTime(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    loadBirthdays();
  }, []);

  const loadBirthdays = async () => {
    startLoading();
    setLoadError(false);
    try {
      const res = await apiClient.get('/api/birthday/today', { cache: false });
      if (res.success) {
        setBirthdays(res.birthdays || []);
      } else {
        setLoadError(true);
      }
    } catch (e) {
      console.error('Birthdays error', e);
      setLoadError(true);
    } finally {
      await finishLoading();
    }
  };

  const sendWish = async (b) => {
    const uid = typeof b.userId === 'object' ? b.userId._id : b.userId;
    if (!uid || wishing.has(uid) || b.isWished) return;
    setWishing((prev) => new Set([...prev, uid]));
    try {
      const res = await apiClient.post(`/api/birthday/${uid}/wish`);
      if (res.success) {
        setBirthdays((prev) =>
          prev.map((x) => {
            const xUid = typeof x.userId === 'object' ? x.userId._id : x.userId;
            return String(xUid) === String(uid)
              ? { ...x, wishCount: res.wishCount, isWished: true }
              : x;
          })
        );
        showToast(`Birthday wish sent to ${b.userId?.name || b.userName || 'member'}! 🎂`);
      } else {
        showToast(res.error || 'Could not send this birthday wish.', 'error');
      }
    } catch (error) {
      showToast(error.data?.error || 'Could not send this birthday wish.', 'error');
    } finally {
      setWishing((prev) => {
        const n = new Set(prev);
        n.delete(uid);
        return n;
      });
    }
  };

  const getInitials = (name) =>
    (name || 'U')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  if (loading) {
    return <MsgiLoader label="Loading campus birthdays…" fullHeight />;
  }

  const connectedBirthdays = birthdays.filter((b) => b.isConnected);
  const otherBirthdays = birthdays.filter((b) => !b.isConnected);

  const renderCard = (b) => {
    const uid = typeof b.userId === 'object' ? b.userId._id : b.userId;
    const name = typeof b.userId === 'object' ? b.userId.name : b.userName;
    const role = typeof b.userId === 'object' ? b.userId.role : b.userRole;
    const photo = typeof b.userId === 'object' ? b.userId.profilePhoto : b.userPhoto;
    const dept = typeof b.userId === 'object' ? b.userId.department : '';
    const batch = typeof b.userId === 'object' ? b.userId.batch : '';

    return (
      <GlassPanel
        key={uid}
        padding="relative overflow-hidden p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-br from-[#FFFDFD] via-[#FFF6F9] to-[#FCEBF2] dark:from-rose-950/35 dark:via-slate-900 dark:to-pink-950/30 border-[#F4C7D8] dark:border-rose-800/60 shadow-[0_10px_28px_rgba(236,124,168,0.12)] hover:shadow-[0_14px_34px_rgba(236,124,168,0.20)] hover:border-[#EC7CA8] transition-all"
      >
        <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-[#F9A8D4]/20 blur-2xl" />
        <Link to={`/profile/${uid}`} className="relative flex items-center gap-4 min-w-0 group">
          <div className="relative p-0.5 rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] shadow-sm flex-shrink-0">
            {photo ? (
              <img
                src={photo}
                alt={name}
                loading="lazy"
                decoding="async"
                className="w-14 h-14 rounded-full object-cover border-2 border-white dark:border-slate-900"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-[#5E233C] text-white font-bold text-sm flex items-center justify-center border-2 border-white dark:border-slate-900">
                {getInitials(name)}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-gradient-to-br from-[#FDE68A] to-[#F9A8D4] border-2 border-white dark:border-slate-900 flex items-center justify-center text-xs shadow">
              🎂
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-base font-bold text-[#4A2535] dark:text-white group-hover:underline truncate">
                {name}
              </h3>
              <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-full ${getRoleColor(role)}`}>
                {getRoleLabel(role)}
              </span>
              {b.isConnected && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/85 text-[#B54877] border border-[#F4C7D8] flex items-center gap-1 shadow-sm">
                  <Users className="h-3 w-3" /> Connected
                </span>
              )}
            </div>
            <p className="text-xs text-[#9D5B78] dark:text-slate-400 mt-0.5">
              {[dept, batch].filter(Boolean).join(' · ') || 'MSEC Campus Network'}
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-rose-950/40 border border-[#F5D0DF] dark:border-rose-800/50 text-[11px] text-[#B54877] dark:text-rose-300 font-bold shadow-sm">
              <Heart className="h-3 w-3 fill-[#F472B6] text-[#E56997]" />
              {b.wishCount || 0} birthday wish{(b.wishCount || 0) === 1 ? '' : 'es'}
            </p>
          </div>
        </Link>

        <div className="relative flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            disabled={b.isWished || wishing.has(uid)}
            onClick={() => sendWish(b)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              b.isWished
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300'
                : 'bg-gradient-to-r from-[#EC7CA8] via-[#E56997] to-[#D95B8A] text-white shadow-[0_6px_16px_rgba(229,105,151,0.32)] hover:brightness-105 active:scale-[0.99]'
            }`}
          >
            {b.isWished ? (
              <>
                <Check className="h-3.5 w-3.5" /> Wished
              </>
            ) : wishing.has(uid) ? (
              'Sending…'
            ) : (
              <>
                <Gift className="h-3.5 w-3.5" /> Send Wish
              </>
            )}
          </button>
          <Link
            to={`/profile/${uid}`}
            className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-slate-800 border border-[#F4C7D8] dark:border-rose-800/60 text-xs font-bold text-[#7A2E4D] dark:text-pink-200 hover:bg-[#FFF0F5] dark:hover:bg-slate-700 shadow-sm transition-colors"
          >
            Profile
          </Link>
        </div>
      </GlassPanel>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <GlassPanel padding="p-6 sm:p-8 text-center relative overflow-hidden bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE] dark:from-rose-950/40 dark:via-slate-900 dark:to-pink-950/30 border-[#F5C6D6] dark:border-rose-800/60">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F9A8D4] via-[#EC7CA8] to-[#E56997] text-white border border-[#FCE7F3] shadow-[0_10px_25px_rgba(236,124,168,0.35)] mb-3">
          <Gift className="h-7 w-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#5E233C] dark:text-white mb-1">
          Today&apos;s Birthdays
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {loadError
            ? 'Birthdays are temporarily unavailable. Please try again.'
            : birthdays.length === 0
            ? 'No campus birthdays today — check back tomorrow!'
            : `Celebrate ${birthdays.length} MSEC member${birthdays.length !== 1 ? 's' : ''} with a thoughtful birthday wish.`}
        </p>
      </GlassPanel>

      {loadError ? (
        <GlassPanel padding="p-10 text-center">
          <Cake className="h-10 w-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white mb-2">Could not load birthdays</h3>
          <button type="button" onClick={loadBirthdays} className="btn-royal text-white px-5 py-2 text-sm font-bold">
            Try again
          </button>
        </GlassPanel>
      ) : birthdays.length === 0 ? (
        <GlassPanel padding="p-14 text-center">
          <Cake className="h-12 w-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">No birthdays today</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Make sure your date of birth is set in Account Settings so your network can celebrate with you!
          </p>
        </GlassPanel>
      ) : (
        <div className="space-y-5">
          {connectedBirthdays.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-amber-500" /> Connected Friends, Faculty &amp; Alumni ({connectedBirthdays.length})
              </h2>
              <div className="space-y-3">{connectedBirthdays.map(renderCard)}</div>
            </div>
          )}

          {otherBirthdays.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 flex items-center gap-1.5">
                <Cake className="h-3.5 w-3.5 text-rose-500" /> Campus Community ({otherBirthdays.length})
              </h2>
              <div className="space-y-3">{otherBirthdays.map(renderCard)}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
