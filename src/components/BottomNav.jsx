import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Users, Plus, MessageSquare, Cake } from 'lucide-react';
import apiClient from '../utils/apiClient.js';

const navItems = [
  { path: '/dashboard', label: 'Home', icon: Home },
  { path: '/connections', label: 'Network', icon: Users, badgeKey: 'pendingRequests' },
  { path: '/create', label: 'Create', icon: Plus, isCreate: true },
  { path: '/messages', label: 'Chats', icon: MessageSquare, badgeKey: 'unreadMessages' },
  { path: '/birthday', label: 'Birthdays', icon: Cake, badgeKey: 'birthdaysToday' },
];

function getTodayKey() {
  const d = new Date();
  return `msgione_bday_seen_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const [badges, setBadges] = useState({
    unreadMessages: 0,
    pendingRequests: 0,
    birthdaysToday: 0,
  });

  const fetchBadges = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/messages/unread-count', { cache: false });
      if (res?.success) {
        const bdaySeen = localStorage.getItem(getTodayKey()) === '1';
        setBadges({
          unreadMessages: res.unreadMessages || 0,
          pendingRequests: res.pendingRequests || 0,
          birthdaysToday: bdaySeen ? 0 : res.birthdaysToday || 0,
        });
      }
    } catch {
      // ignore background badge fetch errors
    }
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith('/birthday')) {
      localStorage.setItem(getTodayKey(), '1');
      setBadges((prev) => ({ ...prev, birthdaysToday: 0 }));
    }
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

  const handleCreateClick = () => {
    if (location.pathname === '/dashboard' || location.pathname === '/') {
      window.dispatchEvent(new CustomEvent('msgione:openComposer'));
    } else {
      navigate('/dashboard?compose=1');
    }
  };

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-slate-800 px-2 pt-1.5 pb-2 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      aria-label="Mobile navigation"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 items-center gap-1">
        {navItems.map((item) => {
          const ActiveIcon = item.icon;
          const isActive =
            item.path === '/dashboard'
              ? location.pathname === '/dashboard' || location.pathname === '/'
              : location.pathname === item.path || location.pathname.startsWith(item.path + '/');
          const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;

          if (item.isCreate) {
            return (
              <button
                key={item.path}
                type="button"
                onClick={handleCreateClick}
                aria-label="Share Update or Pulse"
                className="flex flex-col items-center justify-center gap-0.5 py-1"
              >
                <span className="flex items-center justify-center w-10 h-8 rounded-2xl border-2 border-slate-900 bg-white text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white shadow-sm active:scale-95 transition-transform">
                  <ActiveIcon className="h-4 w-4" strokeWidth={2.5} />
                </span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <Link
              key={item.path}
              to={item.path}
              className="flex flex-col items-center justify-center gap-0.5 py-1 relative"
              aria-label={item.label}
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ActiveIcon className="h-4 w-4" />
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-sm">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  isActive
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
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
