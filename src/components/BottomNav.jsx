import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Users, Briefcase, Send } from 'lucide-react';
import apiClient from '../utils/apiClient.js';

const navItems = [
  { path: '/dashboard', label: 'Home', icon: Home },
  { path: '/connections', label: 'Community', icon: Users, badgeKey: 'pendingRequests' },
  { path: '/jobs', label: 'Jobs', icon: Briefcase },
  { path: '/messages', label: 'Chats', icon: Send, badgeKey: 'unreadMessages' },
  { path: '/profile/self', label: 'Profile', isProfile: true },
];

export default function BottomNav({ user }) {
  const location = useLocation();
  const [badges, setBadges] = useState({
    unreadMessages: 0,
    pendingRequests: 0,
  });

  const fetchBadges = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    fetchBadges();
  }, [location.pathname, fetchBadges]);

  useEffect(() => {
    const onUpdate = () => fetchBadges();
    window.addEventListener('msgione:badgesUpdated', onUpdate);
    const iv = setInterval(fetchBadges, 25000);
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

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white dark:bg-slate-900 border-t border-[#E5EAE7] dark:border-slate-800 px-2 pt-1.5 pb-2 shadow-[0_-2px_16px_rgba(38,54,58,0.05)]"
      aria-label="Mobile navigation"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 items-center gap-1">
        {navItems.map((item) => {
          const isActive =
            item.path === '/dashboard'
              ? location.pathname === '/dashboard' || location.pathname === '/'
              : item.path === '/profile/self'
              ? location.pathname.startsWith('/profile')
              : location.pathname === item.path || location.pathname.startsWith(item.path + '/');
          const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;

          if (item.isProfile) {
            return (
              <Link
                key={item.path}
                to={item.path}
                className="flex flex-col items-center justify-center gap-0.5 py-1"
                aria-label="Profile"
              >
                <span
                  className={`w-7 h-7 rounded-full p-[1.5px] transition-transform ${
                    isActive ? 'msgi-pulse-rim scale-105' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span className="w-full h-full rounded-full overflow-hidden bg-white dark:bg-slate-900 flex items-center justify-center">
                    {user?.profilePhoto ? (
                      <img src={user.profilePhoto} alt={user.name || 'Profile'} className="w-full h-full object-cover" />
                    ) : (
                      <span className="w-full h-full royal-gradient text-white text-[10px] font-bold flex items-center justify-center">
                        {initials}
                      </span>
                    )}
                  </span>
                </span>
                <span
                  className={`text-[10px] font-semibold ${
                    isActive ? 'text-indigo-700 dark:text-white' : 'text-slate-500 dark:text-slate-400'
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
              to={item.path}
              className="flex flex-col items-center justify-center gap-0.5 py-1 relative"
              aria-label={item.label}
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-all ${
                  isActive
                    ? 'bg-[#387E89]/12 text-[#387E89]'
                    : 'text-[#26363A]/60 dark:text-slate-400'
                }`}
              >
                <ActiveIcon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.9} />
                {isActive && (
                  <span className="absolute -top-1.5 w-5 h-0.5 rounded-full bg-[#66C7C0]" />
                )}
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F1A78C] text-[#26363A] text-[9px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-sm">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  isActive ? 'text-[#387E89] font-bold dark:text-white' : 'text-[#26363A]/70 dark:text-slate-400'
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
