import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Cake,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Gift,
  X,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getRoleColor, getRoleLabel, getUser } from '../utils/auth.js';
import { useToast } from './ToastContext.jsx';

/* ── Custom Festival & National Symbol SVG Icons ── */

function AshokaChakraIcon({ className = 'w-4 h-4' }) {
  const spokes = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="#1D4ED8" strokeWidth="1.8" fill="#EFF6FF" />
      <circle cx="12" cy="12" r="2" fill="#1D4ED8" />
      {spokes.map((deg) => (
        <line
          key={deg}
          x1="12"
          y1="3"
          x2="12"
          y2="21"
          stroke="#1D4ED8"
          strokeWidth="1"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
    </svg>
  );
}

function GaneshIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.4" />
      {/* Crown / Mukut */}
      <path d="M9 7.5L12 4.2L15 7.5Z" fill="#F59E0B" stroke="#B45309" strokeWidth="0.9" />
      {/* Ears */}
      <ellipse cx="6.8" cy="11.5" rx="2.1" ry="3.2" fill="#FDBA74" stroke="#C2410C" strokeWidth="1" />
      <ellipse cx="17.2" cy="11.5" rx="2.1" ry="3.2" fill="#FDBA74" stroke="#C2410C" strokeWidth="1" />
      {/* Face & Curved Trunk */}
      <circle cx="12" cy="11.2" r="3.6" fill="#FED7AA" stroke="#C2410C" strokeWidth="1" />
      <path d="M12 12.2C12 14.8 12.2 16.5 14.3 17C15.2 17.2 15.6 16.4 15 15.8" stroke="#C2410C" strokeWidth="1.5" strokeLinecap="round" />
      {/* Tilak & Eyes */}
      <path d="M12 8.7V10.2" stroke="#DC2626" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="10.7" cy="11" r="0.55" fill="#7C2D12" />
      <circle cx="13.3" cy="11" r="0.55" fill="#7C2D12" />
    </svg>
  );
}

function ChristmasTreeIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Star */}
      <path d="M12 2L12.9 4.2L15.2 4.4L13.4 5.9L14 8.2L12 7L10 8.2L10.6 5.9L8.8 4.4L11.1 4.2L12 2Z" fill="#FBBF24" />
      {/* Tree tiers */}
      <path d="M12 6.5L17 12H7L12 6.5Z" fill="#16A34A" />
      <path d="M12 10L18.5 16H5.5L12 10Z" fill="#15803D" />
      <path d="M12 13.5L19.5 19.5H4.5L12 13.5Z" fill="#166534" />
      {/* Trunk */}
      <rect x="10.5" y="19.5" width="3" height="2.8" rx="0.6" fill="#92400E" />
      {/* Ornaments */}
      <circle cx="11" cy="11" r="0.8" fill="#F43F5E" />
      <circle cx="14" cy="14.5" r="0.8" fill="#FBBF24" />
      <circle cx="9.5" cy="17.5" r="0.8" fill="#F43F5E" />
    </svg>
  );
}

function DiyaLampIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 3.5C13.6 6 14.5 7.7 14.5 9.2C14.5 10.6 13.4 11.7 12 11.7C10.6 11.7 9.5 10.6 9.5 9.2C9.5 7.7 10.4 6 12 3.5Z" fill="#F59E0B" stroke="#D97706" strokeWidth="0.9" />
      <path d="M12 6.5C12.7 7.6 13 8.4 13 9.1C13 9.7 12.6 10.2 12 10.2C11.4 10.2 11 9.7 11 9.1C11 8.4 11.3 7.6 12 6.5Z" fill="#FEF08A" />
      <path d="M4.5 14C4.5 17.5 7.8 20 12 20C16.2 20 19.5 17.5 19.5 14H4.5Z" fill="#EA580C" stroke="#9A3412" strokeWidth="1.1" />
    </svg>
  );
}

function FestiveStarIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#FDF2F8" stroke="#DB2777" strokeWidth="1.4" />
      <path d="M12 5.5L13.7 9.7L18.2 10.1L14.8 13L15.8 17.5L12 15.1L8.2 17.5L9.2 13L5.8 10.1L10.3 9.7L12 5.5Z" fill="#EC4899" />
    </svg>
  );
}

/* ── Indian Public Holidays & Cultural Festivals ── */
const FIXED_HOLIDAYS = {
  '1-1': { name: "New Year's Day", note: 'Public Holiday · Welcome to a new year', icon: 'star', tone: 'bg-pink-50 border-pink-200 text-pink-800' },
  '1-14': { name: 'Pongal / Makar Sankranti', note: 'Harvest Festival & Campus Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '1-26': { name: 'Republic Day', note: 'National Holiday · Constitution of India', icon: 'chakra', tone: 'bg-blue-50 border-blue-200 text-blue-800' },
  '4-14': { name: 'Tamil New Year / Ambedkar Jayanti', note: 'Public Holiday · Puthandu & Equality Day', icon: 'chakra', tone: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
  '5-1': { name: 'May Day', note: 'Public Holiday · International Workers Day', icon: 'star', tone: 'bg-rose-50 border-rose-200 text-rose-800' },
  '8-15': { name: 'Independence Day', note: 'National Holiday · India Independence Day', icon: 'chakra', tone: 'bg-blue-50 border-blue-200 text-blue-800' },
  '10-2': { name: 'Gandhi Jayanti', note: 'National Holiday · Mahatma Gandhi Jayanti', icon: 'chakra', tone: 'bg-sky-50 border-sky-200 text-sky-900' },
  '12-25': { name: 'Christmas', note: 'Public Holiday · Merry Christmas!', icon: 'tree', tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
};

const YEAR_FESTIVALS = {
  '2025-2-26': { name: 'Maha Shivaratri', note: 'Festival Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2025-3-14': { name: 'Holi', note: 'Festival of Colors', icon: 'star', tone: 'bg-pink-50 border-pink-200 text-pink-800' },
  '2025-8-27': { name: 'Ganesh Chaturthi', note: 'Public Holiday · Vinayaka Chaturthi', icon: 'ganesh', tone: 'bg-orange-50 border-orange-200 text-orange-800' },
  '2025-10-1': { name: 'Ayudha Puja', note: 'Campus Festival Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2025-10-20': { name: 'Diwali', note: 'Festival of Lights', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },

  '2026-2-15': { name: 'Maha Shivaratri', note: 'Festival Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2026-3-4': { name: 'Holi', note: 'Festival of Colors', icon: 'star', tone: 'bg-pink-50 border-pink-200 text-pink-800' },
  '2026-4-3': { name: 'Good Friday', note: 'Public Holiday', icon: 'star', tone: 'bg-purple-50 border-purple-200 text-purple-800' },
  '2026-9-14': { name: 'Ganesh Chaturthi', note: 'Public Holiday · Vinayaka Chaturthi', icon: 'ganesh', tone: 'bg-orange-50 border-orange-200 text-orange-800' },
  '2026-10-19': { name: 'Ayudha Puja', note: 'Campus Festival Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2026-10-20': { name: 'Vijayadashami', note: 'Public Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2026-11-8': { name: 'Diwali', note: 'Festival of Lights', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },

  '2027-3-6': { name: 'Maha Shivaratri', note: 'Festival Holiday', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  '2027-3-22': { name: 'Holi', note: 'Festival of Colors', icon: 'star', tone: 'bg-pink-50 border-pink-200 text-pink-800' },
  '2027-9-4': { name: 'Ganesh Chaturthi', note: 'Public Holiday · Vinayaka Chaturthi', icon: 'ganesh', tone: 'bg-orange-50 border-orange-200 text-orange-800' },
  '2027-10-29': { name: 'Diwali', note: 'Festival of Lights', icon: 'diya', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
};

export function getHolidayForDate(year, month, day) {
  return YEAR_FESTIVALS[`${year}-${month}-${day}`] || FIXED_HOLIDAYS[`${month}-${day}`] || null;
}

export function renderHolidayIcon(iconType, className = 'w-4 h-4') {
  if (iconType === 'ganesh') return <GaneshIcon className={className} />;
  if (iconType === 'tree') return <ChristmasTreeIcon className={className} />;
  if (iconType === 'chakra') return <AshokaChakraIcon className={className} />;
  if (iconType === 'diya') return <DiyaLampIcon className={className} />;
  return <FestiveStarIcon className={className} />;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function readBirthdayReminders(userId) {
  try {
    const raw = localStorage.getItem(`msgione_birthday_reminders_${userId || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function BirthdayCalendarModal({ isOpen, onClose, todayBirthdays = [], onSendWish }) {
  const { showToast } = useToast();
  const currentUser = getUser();
  const userId = currentUser?.id || currentUser?._id || 'guest';
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [reminders, setReminders] = useState(() => readBirthdayReminders(userId));

  useEffect(() => {
    if (!isOpen) return;
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth() + 1);
    setSelectedDay(today.getDate());
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    apiClient
      .get(`/api/birthday/calendar?month=${viewMonth}`, { cache: false })
      .then((res) => {
        if (active && res?.success) setMembers(res.members || []);
      })
      .catch(() => {
        if (active) setMembers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, viewMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const birthdaysByDay = useMemo(() => {
    const map = new Map();
    const seen = new Set();
    const addPerson = (day, person) => {
      if (!day || !person?._id) return;
      const key = `${day}-${String(person._id)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const list = map.get(day) || [];
      list.push(person);
      map.set(day, list);
    };

    members.forEach((m) => addPerson(m.birthDay, m));

    if (viewMonth === now.getMonth() + 1) {
      todayBirthdays.forEach((b) => {
        const u = typeof b.userId === 'object' && b.userId !== null ? b.userId : null;
        const uid = String(u?._id || b.userId || '');
        if (!uid) return;
        addPerson(now.getDate(), {
          _id: uid,
          name: u?.name || b.userName || 'Campus Member',
          role: u?.role || b.userRole || 'student',
          department: u?.department || '',
          batch: u?.batch || '',
          profilePhoto: u?.profilePhoto || b.userPhoto || '',
          birthMonth: viewMonth,
          birthDay: now.getDate(),
        });
      });
    }
    return map;
  }, [members, todayBirthdays, viewMonth]);

  const todayWishMap = useMemo(() => {
    const map = new Map();
    todayBirthdays.forEach((b) => {
      const uid = typeof b.userId === 'object' ? b.userId._id : b.userId;
      if (uid) map.set(String(uid), b);
    });
    return map;
  }, [todayBirthdays]);

  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();

  const goMonth = (delta) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    setViewMonth(nextM);
    setViewYear(nextY);
    setSelectedDay(1);
  };

  const toggleReminder = async (key, label) => {
    const next = { ...reminders };
    if (next[key]) {
      delete next[key];
      showToast(`Reminder removed for ${label}.`);
    } else {
      next[key] = { label, createdAt: new Date().toISOString() };
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      showToast(`Reminder set for ${label}! 🔔`);
    }
    setReminders(next);
    try {
      localStorage.setItem(`msgione_birthday_reminders_${userId}`, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('msgione:birthdayRemindersUpdated'));
    } catch {
      // ignore storage quota errors
    }
  };

  if (!isOpen) return null;

  const selectedDateKey = `${viewMonth}-${selectedDay}`;
  const selectedDayBirthdays = birthdaysByDay.get(selectedDay) || [];
  const selectedHoliday = getHolidayForDate(viewYear, viewMonth, selectedDay);
  const isTodaySelected =
    viewYear === now.getFullYear() && viewMonth === now.getMonth() + 1 && selectedDay === now.getDate();
  const selectedFormatted = new Date(viewYear, viewMonth - 1, selectedDay).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dateReminderKey = `date-${selectedDateKey}`;
  const hasDateReminder = Boolean(reminders[dateReminderKey]);

  const getInitials = (name) =>
    (name || 'U')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="birthday-calendar-title"
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#F5C6D6] dark:border-rose-800/60 bg-[#FFF9FB] dark:bg-slate-900 shadow-2xl overflow-hidden animate-slideUp"
      >
        {/* Pearly-Pink & Rose-Gold Top Accent */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#F9A8D4] via-[#EC7CA8] to-[#F1A78C]" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-gradient-to-r from-[#FFF5F9] via-white to-[#FCEBF2] dark:from-rose-950/40 dark:via-slate-900 dark:to-pink-950/30 border-b border-[#F5D0DF] dark:border-rose-800/50 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F472B6] via-[#EC7CA8] to-[#D95B8A] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(236,124,168,0.35)] flex-shrink-0">
              <CalendarHeart className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#C84B7D] dark:text-pink-300">
                Pearly Pink Calendar
              </p>
              <h2 id="birthday-calendar-title" className="text-sm sm:text-base font-black text-[#5E233C] dark:text-white leading-snug">
                Birthday Calendar
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar"
            className="p-2 rounded-xl text-rose-400 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {/* Month Switcher */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white dark:bg-slate-800/80 border border-[#F5D0DF] dark:border-rose-800/50 px-3.5 py-2.5 shadow-sm">
            <button
              type="button"
              onClick={() => goMonth(-1)}
              aria-label="Previous month"
              className="p-1.5 rounded-xl bg-[#FFF5F9] dark:bg-slate-700 text-[#B54877] dark:text-pink-200 hover:bg-[#FCE4EE] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <span className="text-sm sm:text-base font-black text-[#5E233C] dark:text-white">
                {MONTH_NAMES[viewMonth - 1]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth() + 1);
                  setSelectedDay(now.getDate());
                }}
                className="rounded-full bg-[#FFF0F6] dark:bg-rose-950/50 border border-[#F4C7D8] dark:border-rose-800 px-2.5 py-0.5 text-[10px] font-bold text-[#B54877] dark:text-pink-300 hover:bg-[#FCE4EE]"
              >
                Today
              </button>
            </div>
            <button
              type="button"
              onClick={() => goMonth(1)}
              aria-label="Next month"
              className="p-1.5 rounded-xl bg-[#FFF5F9] dark:bg-slate-700 text-[#B54877] dark:text-pink-200 hover:bg-[#FCE4EE] transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Calendar Grid */}
          <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#F5D0DF] dark:border-rose-800/50 p-3 shadow-sm">
            <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
              {WEEKDAYS.map((w) => (
                <div key={w} className="text-[10px] font-extrabold uppercase tracking-wider text-[#B54877]/80 dark:text-pink-300/80 py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {Array.from({ length: firstWeekday }, (_, i) => (
                <div key={`empty-${i}`} className="h-14 sm:h-16 rounded-xl bg-[#FFFBFD]/50 dark:bg-slate-900/30" />
              ))}

              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const dayBirthdays = birthdaysByDay.get(day) || [];
                const holiday = getHolidayForDate(viewYear, viewMonth, day);
                const isSelected = selectedDay === day;
                const isTodayCell =
                  viewYear === now.getFullYear() && viewMonth === now.getMonth() + 1 && day === now.getDate();
                const hasRem =
                  Boolean(reminders[`date-${viewMonth}-${day}`]) ||
                  dayBirthdays.some((m) => Boolean(reminders[`person-${m._id}-${viewMonth}-${day}`]));
                const firstPerson = dayBirthdays[0];

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    title={[holiday?.name, ...dayBirthdays.map((b) => `${b.name}'s Birthday`)].filter(Boolean).join(' · ') || undefined}
                    className={`relative h-14 sm:h-16 rounded-xl p-1 flex flex-col items-center justify-between transition-all border ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#FFF0F6] to-[#FCE4EE] border-[#EC7CA8] ring-2 ring-[#EC7CA8]/35 shadow-sm dark:from-rose-950/60 dark:to-pink-950/50 dark:border-pink-400'
                        : isTodayCell
                          ? 'bg-[#FFF5F9] border-[#F472B6] dark:bg-rose-950/30 dark:border-rose-700'
                          : holiday || dayBirthdays.length > 0
                            ? 'bg-[#FFFDFD] border-[#F5D0DF] hover:border-[#EC7CA8] dark:bg-slate-800 dark:border-rose-900/50'
                            : 'bg-white border-[#F3ECEF] hover:border-[#F4C7D8] dark:bg-slate-900/60 dark:border-slate-800'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between px-0.5">
                      <span
                        className={`text-[10px] sm:text-[11px] font-bold leading-none ${
                          isTodayCell
                            ? 'text-[#D95B8A] font-black'
                            : isSelected
                              ? 'text-[#5E233C] dark:text-white'
                              : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {day}
                      </span>
                      {hasRem && (
                        <BellRing className="h-2.5 w-2.5 text-[#E56997] flex-shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-0.5 min-h-[26px]">
                      {firstPerson && (
                        <div className="relative">
                          <div className="p-[1.5px] rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] shadow-sm">
                            {firstPerson.profilePhoto ? (
                              <img
                                src={firstPerson.profilePhoto}
                                alt={firstPerson.name}
                                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover border border-white"
                              />
                            ) : (
                              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-br from-[#F472B6] to-[#E56997] text-white text-[8px] font-bold flex items-center justify-center border border-white">
                                {getInitials(firstPerson.name)}
                              </div>
                            )}
                          </div>
                          {dayBirthdays.length > 1 && (
                            <span className="absolute -bottom-1 -right-1.5 rounded-full bg-[#D95B8A] text-white text-[8px] font-black px-1 leading-tight border border-white">
                              +{dayBirthdays.length - 1}
                            </span>
                          )}
                        </div>
                      )}

                      {holiday && (
                        <span className="flex-shrink-0" title={holiday.name}>
                          {renderHolidayIcon(holiday.icon, firstPerson ? 'w-3.5 h-3.5' : 'w-5 h-5 sm:w-5.5 sm:h-5.5')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Detail Panel */}
          <div className="rounded-2xl bg-gradient-to-br from-[#FFFDFD] via-[#FFF6F9] to-[#FCEBF2] dark:from-rose-950/35 dark:via-slate-900 dark:to-pink-950/30 border border-[#F4C7D8] dark:border-rose-800/60 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#C84B7D] dark:text-pink-300">
                  Selected Day
                </p>
                <h3 className="text-sm font-black text-[#5E233C] dark:text-white truncate">
                  {selectedFormatted}
                </h3>
              </div>
              <button
                type="button"
                title={hasDateReminder ? 'Reminder set — click to remove' : 'Set reminder for this day'}
                aria-label={hasDateReminder ? 'Remove reminder for this day' : 'Set reminder for this day'}
                onClick={() =>
                  toggleReminder(
                    dateReminderKey,
                    `${selectedDay} ${MONTH_NAMES[viewMonth - 1]}${selectedHoliday ? ` (${selectedHoliday.name})` : ''}`
                  )
                }
                className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border transition-all ${
                  hasDateReminder
                    ? 'bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A] text-white border-transparent shadow-[0_4px_12px_rgba(229,105,151,0.35)]'
                    : 'bg-white dark:bg-slate-800 text-[#B54877] dark:text-pink-200 border-[#F4C7D8] dark:border-rose-800 hover:bg-[#FFF0F6]'
                }`}
              >
                {hasDateReminder ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              </button>
            </div>

            {selectedHoliday && (
              <div className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-3 ${selectedHoliday.tone}`}>
                <div className="w-9 h-9 rounded-xl bg-white/90 border border-white flex items-center justify-center shadow-sm flex-shrink-0">
                  {renderHolidayIcon(selectedHoliday.icon, 'w-6 h-6')}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold">{selectedHoliday.name}</p>
                  <p className="text-[11px] opacity-85">{selectedHoliday.note}</p>
                </div>
              </div>
            )}

            {loading ? (
              <p className="text-xs text-[#B54877]">Loading birthdays for {MONTH_NAMES[viewMonth - 1]}…</p>
            ) : selectedDayBirthdays.length === 0 ? (
              <div className="rounded-xl bg-white/80 dark:bg-slate-800/60 border border-[#F5D0DF] dark:border-rose-800/40 px-3.5 py-3 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                <Cake className="h-4 w-4 text-[#EC7CA8] flex-shrink-0" />
                <span>No MSEC member birthdays on {selectedDay} {MONTH_NAMES[viewMonth - 1]}.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54877] dark:text-pink-300">
                  Birthdays on this day ({selectedDayBirthdays.length})
                </p>
                {selectedDayBirthdays.map((person) => {
                  const personRemKey = `person-${person._id}-${selectedDateKey}`;
                  const hasPersonRem = Boolean(reminders[personRemKey]);
                  const todayRecord = isTodaySelected ? todayWishMap.get(String(person._id)) : null;

                  return (
                    <div
                      key={person._id}
                      className="rounded-xl bg-white/95 dark:bg-slate-800/85 border border-[#F5D0DF] dark:border-rose-800/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                    >
                      <Link to={`/profile/${person._id}`} onClick={onClose} className="flex items-center gap-3 min-w-0 group">
                        <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] flex-shrink-0">
                          {person.profilePhoto ? (
                            <img
                              src={person.profilePhoto}
                              alt={person.name}
                              className="w-10 h-10 rounded-full object-cover border-2 border-white"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F472B6] to-[#E56997] text-white text-xs font-bold flex items-center justify-center border-2 border-white">
                              {getInitials(person.name)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[#5E233C] dark:text-white group-hover:text-[#D95B8A] truncate">
                              {person.name}
                            </span>
                            <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-full ${getRoleColor(person.role)}`}>
                              {getRoleLabel(person.role)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {[person.department, person.batch ? `Batch ${person.batch}` : ''].filter(Boolean).join(' · ') || 'MSEC Member'}
                          </p>
                        </div>
                      </Link>

                      <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                        {todayRecord && onSendWish && (
                          <button
                            type="button"
                            disabled={todayRecord.isWished}
                            onClick={() => onSendWish(todayRecord)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all ${
                              todayRecord.isWished
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A] text-white shadow-sm'
                            }`}
                          >
                            {todayRecord.isWished ? <><Check className="h-3 w-3" /> Wished</> : <><Gift className="h-3 w-3" /> Send Wish</>}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleReminder(personRemKey, `${person.name}'s Birthday (${selectedDay} ${MONTH_NAMES[viewMonth - 1]})`)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 transition-colors ${
                            hasPersonRem
                              ? 'bg-[#FFF0F6] text-[#B54877] border-[#EC7CA8]'
                              : 'bg-[#F7F8F5] dark:bg-slate-700 text-slate-600 dark:text-slate-200 border-[#E5EAE7] dark:border-slate-600 hover:border-[#EC7CA8]'
                          }`}
                        >
                          {hasPersonRem ? <BellRing className="h-3 w-3 text-[#E56997]" /> : <Bell className="h-3 w-3" />}
                          {hasPersonRem ? 'Reminded' : 'Remind'}
                        </button>
                        <Link
                          to={`/profile/${person._id}`}
                          onClick={onClose}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-[#F4C7D8] dark:border-rose-800 text-[11px] font-bold text-[#7A2E4D] dark:text-pink-200 hover:bg-[#FFF0F6]"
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
        </div>
      </div>
    </div>,
    document.body
  );
}
