import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Users, Rocket, Send, FlaskConical, Handshake } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { isBirthdayToday } from '../utils/auth.js';

const studentNavItems = [
  { path: '/dashboard', label: 'Home', icon: Home },
  { path: '/connections', label: 'Community', icon: Users, badgeKey: 'pendingRequests' },
  { path: '/launchpad', label: 'Launchpad', icon: Rocket },
  { path: '/messages', label: 'Chats', icon: Send, badgeKey: 'unreadMessages' },
  { path: '/profile/self', label: 'Profile', isProfile: true },
];

export default function BottomNav({ user }) {
  const location = useLocation();
  const lastFetchedRef = useRef(0);
  const [badges, setBadges] = useState({
    unreadMessages: 0,
    pendingRequests: 0,
  });

  const fetchBadges = useCallback(async (force = false) => {
    if (!user || (typeof document !== 'undefined' && document.hidden && !force)) return;
    const now = Date.now();
    if (!force && now - lastFetchedRef.current < 8000) return;
    lastFetchedRef.current = now;
    try {
      const res = await apiClient.get('/api/messages/unread-count', { cache: false });
      if (res?.success) {
        setBadges({
          unreadMessages: res.unreadMessages || 0,
          pendingRequests: res.pendingRequests || 0,
        });
      }
    } catch {
      // ignore background badge fetch errors
    }
  }, [user]);

  useEffect(() => {
    fetchBadges(false);
  }, [location.pathname, fetchBadges]);

  useEffect(() => {
    const onUpdate = () => fetchBadges(true);
    window.addEventListener('msgione:badgesUpdated', onUpdate);
    const iv = setInterval(() => fetchBadges(false), 30000);
    return () => {
      window.removeEventListener('msgione:badgesUpdated', onUpdate);
      clearInterval(iv);
    };
  }, [fetchBadges]);

  const initials = (user?.name || user?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = user?.role === 'faculty'
    ? [
      { path: '/dashboard', label: 'Overview', icon: Home },
      { path: '/connections', label: 'Community', icon: Users, badgeKey: 'pendingRequests' },
      { path: '/launchpad', to: '/launchpad?workspace=faculty', label: 'Faculty Hub', icon: FlaskConical },
      { path: '/messages', label: 'Chats', icon: Send, badgeKey: 'unreadMessages' },
      { path: '/profile/self', label: 'Profile', isProfile: true },
    ]
    : user?.role === 'alumni'
      ? [
        { path: '/dashboard', label: 'Overview', icon: Home },
        { path: '/connections', label: 'Community', icon: Users, badgeKey: 'pendingRequests' },
        { path: '/launchpad', to: '/launchpad?workspace=alumni', label: 'Mentor', icon: Handshake },
        { path: '/messages', label: 'Chats', icon: Send, badgeKey: 'unreadMessages' },
        { path: '/profile/self', label: 'Profile', isProfile: true },
      ]
      : studentNavItems;

  const getIsActive = (item) =>
    item.path === '/dashboard'
      ? location.pathname === '/dashboard' || location.pathname === '/'
      : item.path === '/launchpad'
      ? location.pathname === '/launchpad' || location.pathname === '/jobs'
      : item.path === '/profile/self'
      ? location.pathname.startsWith('/profile')
      : location.pathname === item.path || location.pathname.startsWith(item.path + '/');

  const activeIndex = navItems.findIndex(getIsActive);
  const isBirthdayTheme = isBirthdayToday(user) || location.pathname === '/birthday';

  return (
    <nav
      className={`fixed bottom-0 inset-x-0 z-40 lg:hidden backdrop-blur-md border-t px-2 pt-1.5 pb-2 transition-colors ${
        isBirthdayTheme
          ? 'bg-gradient-to-r from-[#FFFDFD]/95 via-[#FFF6FA]/95 to-[#FCEBF2]/95 dark:from-rose-950/90 dark:via-slate-900/95 dark:to-pink-950/90 border-[#F4C7D8] dark:border-rose-800/60 shadow-[0_-4px_18px_rgba(236,124,168,0.12)]'
          : 'bg-white/95 dark:bg-slate-900/95 border-[#E5EAE7] dark:border-slate-800 shadow-[0_-2px_16px_rgba(38,54,58,0.05)]'
      }`}
      aria-label="Mobile navigation"
    >
      <div className="relative max-w-lg mx-auto grid grid-cols-5 items-center gap-1">
        {/* Fluid gliding active indicator pill across all 5 mobile tabs */}
        <div
          aria-hidden="true"
          style={{
            transform: `translateX(${Math.max(0, activeIndex) * 100}%)`,
            opacity: activeIndex >= 0 ? 1 : 0,
          }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/5 flex flex-col items-center justify-start transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <span className={`w-7 h-0.5 rounded-full mb-1 ${isBirthdayTheme ? 'bg-[#EC7CA8]' : 'bg-[#387E89]'}`} />
          <span className={`w-12 h-7 rounded-full ${isBirthdayTheme ? 'bg-[#EC7CA8]/15' : 'bg-[#387E89]/12 dark:bg-[#66C7C0]/15'}`} />
        </div>

        {navItems.map((item) => {
          const isActive = getIsActive(item);
          const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;

          if (item.isProfile) {
            return (
              <Link
                key={item.path}
                to={item.to || item.path}
                className="relative z-10 flex flex-col items-center justify-center gap-0.5 py-1"
                aria-label="Profile"
              >
                <span
                  className={`w-7 h-7 rounded-full p-[1.5px] transition-transform duration-200 ${
                    isBirthdayTheme
                      ? 'bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] scale-105'
                      : isActive
                        ? 'msgi-pulse-rim scale-105'
                        : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span className="w-full h-full rounded-full overflow-hidden bg-white dark:bg-slate-900 flex items-center justify-center">
                    {user?.profilePhoto ? (
                      <img src={user.profilePhoto} alt={user.name || 'Profile'} decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <span className="w-full h-full royal-gradient text-white text-[10px] font-bold flex items-center justify-center">
                        {initials}
                      </span>
                    )}
                  </span>
                </span>
                <span
                  className={`text-[10px] transition-colors duration-200 ${
                    isActive
                      ? isBirthdayTheme
                        ? 'text-[#D95B8A] font-bold dark:text-pink-300'
                        : 'text-[#387E89] font-bold dark:text-white'
                      : 'text-slate-500 font-semibold dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          }

          const ActiveIcon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.to || item.path}
              className="relative z-10 flex flex-col items-center justify-center gap-0.5 py-1"
              aria-label={item.label}
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-200 ${
                  isActive
                    ? isBirthdayTheme
                      ? 'text-[#D95B8A] dark:text-pink-300'
                      : 'text-[#387E89] dark:text-[#66C7C0]'
                    : 'text-[#26363A]/60 dark:text-slate-400'
                }`}
              >
                <ActiveIcon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.9} />
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F1A78C] text-[#26363A] text-[9px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-sm">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] transition-colors duration-200 ${
                  isActive
                    ? isBirthdayTheme
                      ? 'text-[#D95B8A] font-bold dark:text-pink-300'
                      : 'text-[#387E89] font-bold dark:text-white'
                    : 'text-[#26363A]/70 font-semibold dark:text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
