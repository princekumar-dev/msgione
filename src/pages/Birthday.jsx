import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Cake,
  CalendarHeart,
  Check,
  Gift,
  Heart,
  MessageSquare,
  PartyPopper,
  Users,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import { MsgiLoader, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { getRoleLabel, getRoleColor, getUser, isBirthdayToday } from '../utils/auth.js';
import BirthdayCalendarModal, {
  getHolidayForDate,
  readBirthdayReminders,
  renderHolidayIcon,
} from '../components/BirthdayCalendarModal.jsx';

const WISH_PRESETS = [
  'Happy Birthday! Wishing you joy & success!',
  'Have an amazing year ahead!',
  'Cheers to a wonderful birthday today!',
];

export default function Birthday() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [birthdays, setBirthdays] = useState([]);
  const [monthMembers, setMonthMembers] = useState([]);
  const [wishing, setWishing] = useState(new Set());
  const [selectedWishPreset, setSelectedWishPreset] = useState(WISH_PRESETS[0]);
  const [loading, startLoading, finishLoading] = useMinimumLoaderTime(true);
  const [loadError, setLoadError] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const currentUser = getUser();
  const userId = currentUser?.id || currentUser?._id || 'guest';
  const isMyBirthday = isBirthdayToday(currentUser);
  const [reminders, setReminders] = useState(() => readBirthdayReminders(userId));

  useEffect(() => {
    const syncRem = () => setReminders(readBirthdayReminders(userId));
    window.addEventListener('msgione:birthdayRemindersUpdated', syncRem);
    return () => window.removeEventListener('msgione:birthdayRemindersUpdated', syncRem);
  }, [userId]);

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();
  const todayHoliday = getHolidayForDate(now.getFullYear(), currentMonth, currentDay);
  const todayKey = `${currentMonth}-${currentDay}`;
  const todayRemindersCount = Object.keys(reminders).filter((k) => k.endsWith(`-${todayKey}`)).length;

  useEffect(() => {
    loadBirthdays();
  }, []);

  const loadBirthdays = async () => {
    startLoading();
    setLoadError(false);
    try {
      const [todayRes, calRes] = await Promise.allSettled([
        apiClient.get('/api/birthday/today', { cache: false }),
        apiClient.get(`/api/birthday/calendar?month=${currentMonth}`, { cache: false }),
      ]);
      if (todayRes.status === 'fulfilled' && todayRes.value?.success) {
        setBirthdays(todayRes.value.birthdays || []);
      } else {
        setLoadError(true);
      }
      if (calRes.status === 'fulfilled' && calRes.value?.success) {
        setMonthMembers(calRes.value.members || []);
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
      const res = await apiClient.post(`/api/birthday/${uid}/wish`, {
        message: selectedWishPreset,
      });
      if (res.success) {
        setBirthdays((prev) =>
          prev.map((x) => {
            const xUid = typeof x.userId === 'object' ? x.userId._id : x.userId;
            return String(xUid) === String(uid)
              ? { ...x, wishCount: res.wishCount, isWished: true }
              : x;
          })
        );
        showToast(`Birthday wish sent to ${b.userId?.name || b.userName || 'member'}!`);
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

  const togglePersonReminder = (person) => {
    const key = `person-${person._id}-${currentMonth}-${person.birthDay}`;
    const next = { ...reminders };
    const monthLabel = now.toLocaleDateString('en-IN', { month: 'short' });
    if (next[key]) {
      delete next[key];
      showToast(`Reminder removed for ${person.name}.`);
    } else {
      next[key] = { label: `${person.name}'s Birthday (${person.birthDay} ${monthLabel})`, createdAt: new Date().toISOString() };
      showToast(`Reminder set for ${person.name} (${person.birthDay} ${monthLabel})!`);
    }
    setReminders(next);
    try {
      localStorage.setItem(`msgione_birthday_reminders_${userId}`, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('msgione:birthdayRemindersUpdated'));
    } catch {
      // ignore storage quota errors
    }
  };

  const upcomingBirthdays = useMemo(
    () => monthMembers.filter((m) => m.birthDay > currentDay),
    [monthMembers, currentDay]
  );

  const totalWishesToday = useMemo(
    () => birthdays.reduce((sum, b) => sum + (b.wishCount || 0), 0),
    [birthdays]
  );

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
        padding="relative overflow-hidden p-0 bg-gradient-to-br from-[#FFFDFD] via-[#FFF6F9] to-[#FCEBF2] dark:from-rose-950/35 dark:via-slate-900 dark:to-pink-950/30 border-[#F4C7D8] dark:border-rose-800/60 shadow-[0_10px_28px_rgba(236,124,168,0.12)] hover:shadow-[0_14px_34px_rgba(236,124,168,0.20)] hover:border-[#EC7CA8] transition-all"
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#F9A8D4] via-[#EC7CA8] to-[#F1A78C]" />
        <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-[#F9A8D4]/20 blur-2xl" />
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link to={`/profile/${uid}`} className="relative flex items-center gap-4 min-w-0 group">
            <div className="relative p-0.5 rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] shadow-sm flex-shrink-0">
              {photo ? (
                <img
                  src={photo}
                  alt={name}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-white dark:border-slate-900"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#F472B6] via-[#EC7CA8] to-[#E56997] flex items-center justify-center text-white font-bold text-lg border-2 border-white dark:border-slate-900">
                  {getInitials(name)}
                </div>
              )}
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border border-[#F5C6D6] flex items-center justify-center text-xs shadow-sm"
              >
                🎂
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-bold text-[#5E233C] dark:text-white group-hover:text-[#D95B8A] transition-colors truncate">
                  {name}
                </span>
                <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-full ${getRoleColor(role)}`}>
                  {getRoleLabel(role)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {[dept, batch].filter(Boolean).join(' · ') || 'MSEC Member'}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-rose-950/40 border border-[#F5D0DF] dark:border-rose-800/50 text-[11px] text-[#B54877] dark:text-rose-300 font-bold shadow-sm">
                <Heart className="h-3 w-3 fill-[#F472B6] text-[#E56997]" />
                {b.wishCount || 0} birthday wish{(b.wishCount || 0) === 1 ? '' : 'es'}
              </p>
            </div>
          </Link>

          <div className="relative flex flex-wrap items-center gap-2 flex-shrink-0">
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
            <button
              type="button"
              onClick={() => navigate(`/messages?user=${encodeURIComponent(uid)}`)}
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-800 border border-[#F4C7D8] dark:border-rose-800/60 text-xs font-bold text-[#7A2E4D] dark:text-pink-200 hover:bg-[#FFF0F6] flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Message
            </button>
            <Link
              to={`/profile/${uid}`}
              className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-slate-800 border border-[#F4C7D8] dark:border-rose-800/60 text-xs font-bold text-[#7A2E4D] dark:text-pink-200 hover:bg-[#FFF0F6] dark:hover:bg-slate-700 shadow-sm transition-colors"
            >
              Profile
            </Link>
          </div>
        </div>
      </GlassPanel>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {isMyBirthday && (
        <GlassPanel padding="p-0 overflow-hidden bg-gradient-to-r from-[#FCE4EE] via-[#FFF4F8] to-[#FDE8DF] border-[#F4B8CF] shadow-[0_12px_32px_rgba(236,124,168,0.22)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#F472B6] via-[#EC7CA8] to-[#F1A78C]" />
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F472B6] to-[#D95B8A] text-white flex items-center justify-center shadow-md flex-shrink-0">
                <PartyPopper className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#C84B7D]">
                  Pearly-Pink Birthday Mode Active
                </p>
                <h2 className="text-sm sm:text-base font-black text-[#5E233C]">
                  Happy Birthday, {currentUser?.name?.split(' ')[0] || 'Friend'}! Enjoy your special MSGI ONE theme today.
                </h2>
              </div>
            </div>
          </div>
        </GlassPanel>
      )}

      {/* Luxury Pearly-Pink Hero Card */}
      <GlassPanel padding="p-0 overflow-hidden relative bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE] dark:from-rose-950/40 dark:via-slate-900 dark:to-pink-950/30 border-[#F5C6D6] dark:border-rose-800/60 shadow-[0_14px_36px_rgba(236,124,168,0.14)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#F9A8D4] via-[#EC7CA8] to-[#F1A78C]" />
        <div className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-[#F9A8D4]/25 blur-3xl" />
        <div className="p-5 sm:p-7 text-center relative">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F9A8D4] via-[#EC7CA8] to-[#E56997] text-white border border-[#FCE7F3] shadow-[0_10px_25px_rgba(236,124,168,0.35)] mb-3">
            <Gift className="h-7 w-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#5E233C] dark:text-white mb-1">
            Today&apos;s Birthdays
          </h1>
          <p className="text-xs sm:text-sm text-[#8B4C67] dark:text-slate-300">
            {loadError
              ? 'Birthdays are temporarily unavailable. Please try again.'
              : birthdays.length === 0
              ? 'No campus birthdays today — explore upcoming dates in the calendar!'
              : `Celebrate ${birthdays.length} MSEC member${birthdays.length !== 1 ? 's' : ''} with a thoughtful birthday wish.`}
          </p>

          {/* Compact 3-Stat Strip */}
          <div className="mt-4 mx-auto max-w-md grid grid-cols-3 gap-2">
            {[
              { label: 'Today', value: birthdays.length },
              { label: 'Wishes', value: totalWishesToday },
              { label: 'Upcoming', value: upcomingBirthdays.length },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-white/80 dark:bg-slate-800/70 border border-[#F5D0DF] dark:border-rose-800/50 px-2.5 py-2 shadow-sm"
              >
                <p className="text-base sm:text-lg font-black tabular-nums text-[#B54877] dark:text-pink-300">{stat.value}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#F472B6] via-[#EC7CA8] to-[#D95B8A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-[0_8px_22px_rgba(229,105,151,0.34)] border border-[#FCE7F3]/70 hover:brightness-105 active:scale-[0.98] transition-all"
            >
              <CalendarHeart className="h-4 w-4" />
              <span>Birthday Calendar</span>
            </button>

            {todayHoliday && (
              <button
                type="button"
                onClick={() => setCalendarOpen(true)}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/90 dark:bg-slate-800 border border-[#F4C7D8] dark:border-rose-800 px-3.5 py-2 text-xs font-bold text-[#7A2E4D] dark:text-pink-200 shadow-sm hover:bg-[#FFF0F6]"
              >
                {renderHolidayIcon(todayHoliday.icon, 'w-4 h-4')}
                <span>Today: {todayHoliday.name}</span>
              </button>
            )}

            {todayRemindersCount > 0 && (
              <button
                type="button"
                onClick={() => setCalendarOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#FFF0F6] dark:bg-rose-950/40 border border-[#EC7CA8] px-3 py-2 text-xs font-bold text-[#B54877] dark:text-pink-300 shadow-sm"
              >
                <BellRing className="h-3.5 w-3.5 text-[#E56997]" />
                <span>{todayRemindersCount} Reminder{todayRemindersCount > 1 ? 's' : ''} Today</span>
              </button>
            )}
          </div>
        </div>
      </GlassPanel>

      {/* Quick Wish Message Picker when there are birthdays today */}
      {birthdays.some((b) => !b.isWished) && (
        <div className="rounded-2xl bg-white/90 dark:bg-slate-900 border border-[#F5D0DF] dark:border-rose-800/50 p-3.5 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#B54877] dark:text-pink-300 mb-2">
            Quick Wish Greeting (used when you tap Send Wish)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {WISH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSelectedWishPreset(preset)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold border transition-all ${
                  selectedWishPreset === preset
                    ? 'bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A] text-white border-transparent shadow-sm'
                    : 'bg-[#FFF5F9] dark:bg-slate-800 text-[#7A2E4D] dark:text-pink-200 border-[#F4C7D8] dark:border-rose-800 hover:border-[#EC7CA8]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}

      {loadError ? (
        <GlassPanel padding="p-10 text-center">
          <p className="text-sm font-bold text-[#26363A] dark:text-white mb-1">Could not load today&apos;s birthdays</p>
          <p className="text-xs text-slate-500 mb-4">Your connection may be offline or the server is starting up.</p>
          <button
            type="button"
            onClick={loadBirthdays}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A] text-white text-xs font-bold shadow-sm"
          >
            Try Again
          </button>
        </GlassPanel>
      ) : birthdays.length === 0 ? (
        <GlassPanel padding="p-10 text-center bg-gradient-to-br from-[#FFFDFD] via-[#FFF6F9] to-[#FCEBF2] border-[#F4C7D8]">
          <Cake className="h-12 w-12 text-[#EC7CA8] mx-auto mb-3" />
          <p className="text-sm font-bold text-[#5E233C] dark:text-white mb-1">No campus birthdays today</p>
          <p className="text-xs text-[#8B4C67] dark:text-slate-400">Open the Birthday &amp; Holiday Calendar above to see upcoming celebrations.</p>
        </GlassPanel>
      ) : (
        <div className="space-y-6">
          {connectedBirthdays.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Users className="h-4 w-4 text-[#D95B8A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#B54877] dark:text-pink-300">
                  Your Connections ({connectedBirthdays.length})
                </h2>
              </div>
              <div className="space-y-3">{connectedBirthdays.map(renderCard)}</div>
            </section>
          )}

          {otherBirthdays.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Cake className="h-4 w-4 text-[#D95B8A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#B54877] dark:text-pink-300">
                  Campus Community ({otherBirthdays.length})
                </h2>
              </div>
              <div className="space-y-3">{otherBirthdays.map(renderCard)}</div>
            </section>
          )}
        </div>
      )}

      {/* Upcoming Birthdays This Month */}
      {upcomingBirthdays.length > 0 && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-4 w-4 text-[#D95B8A]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#B54877] dark:text-pink-300">
                Upcoming This Month ({upcomingBirthdays.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              className="text-[11px] font-bold text-[#D95B8A] hover:underline"
            >
              View Calendar →
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {upcomingBirthdays.slice(0, 6).map((person) => {
              const daysLeft = person.birthDay - currentDay;
              const remKey = `person-${person._id}-${currentMonth}-${person.birthDay}`;
              const hasRem = Boolean(reminders[remKey]);
              const monthShort = now.toLocaleDateString('en-IN', { month: 'short' });
              return (
                <div
                  key={person._id}
                  className="rounded-2xl bg-white/95 dark:bg-slate-900 border border-[#F5D0DF] dark:border-rose-800/50 p-3.5 flex items-center justify-between gap-3 shadow-sm"
                >
                  <Link to={`/profile/${person._id}`} className="flex items-center gap-3 min-w-0 group">
                    <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] flex-shrink-0">
                      {person.profilePhoto ? (
                        <img src={person.profilePhoto} alt={person.name} className="w-10 h-10 rounded-full object-cover border-2 border-white" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F472B6] to-[#E56997] text-white text-xs font-bold flex items-center justify-center border-2 border-white">
                          {getInitials(person.name)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#5E233C] dark:text-white group-hover:text-[#D95B8A] truncate">
                        {person.name}
                      </p>
                      <p className="text-[11px] text-[#B54877] dark:text-pink-300 font-semibold">
                        {monthShort} {person.birthDay} · {daysLeft === 1 ? 'Tomorrow' : `In ${daysLeft} days`}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => togglePersonReminder(person)}
                    title={hasRem ? 'Remove reminder' : 'Set reminder'}
                    aria-label={hasRem ? 'Remove reminder' : 'Set reminder'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border transition-all ${
                      hasRem
                        ? 'bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A] text-white border-transparent shadow-sm'
                        : 'bg-[#FFF5F9] dark:bg-slate-800 text-[#B54877] border-[#F4C7D8] hover:bg-[#FCE4EE]'
                    }`}
                  >
                    {hasRem ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <BirthdayCalendarModal
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        todayBirthdays={birthdays}
        onSendWish={sendWish}
      />
    </div>
  );
}
