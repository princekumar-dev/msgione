import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  const navigate = useNavigate();
  const lastFetchedRef = useRef(0);
  const trackRef = useRef(null);
  const dragStateRef = useRef(null);
  const [pendingIndex, setPendingIndex] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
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
  const displayIndex = dragIndex !== null ? dragIndex : pendingIndex !== null ? pendingIndex : activeIndex;
  const isBirthdayTheme = isBirthdayToday(user) || location.pathname === '/birthday';

  useEffect(() => {
    setPendingIndex(null);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (pendingIndex === null) return undefined;
    const timer = setTimeout(() => setPendingIndex(null), 900);
    return () => clearTimeout(timer);
  }, [pendingIndex]);

  const handleTrackPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    dragStateRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      rect,
    };
  };

  const handleTrackPointerMove = (e) => {
    const state = dragStateRef.current;
    if (!state || state.id !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.dragging) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragStateRef.current = null;
        return;
      }
      state.dragging = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    }

    const relX = (e.clientX - state.rect.left) / state.rect.width;
    const clamped = Math.max(0, Math.min(navItems.length - 1, relX * navItems.length - 0.5));
    setDragIndex(clamped);
  };

  const handleTrackPointerEnd = (e) => {
    const state = dragStateRef.current;
    if (!state || state.id !== e.pointerId) return;
    dragStateRef.current = null;

    if (state.dragging) {
      const relX = (e.clientX - state.rect.left) / state.rect.width;
      const targetIdx = Math.max(0, Math.min(navItems.length - 1, Math.floor(relX * navItems.length)));
      const targetItem = navItems[targetIdx];
      setDragIndex(null);
      if (targetItem) {
        setPendingIndex(targetIdx);
        navigate(targetItem.to || targetItem.path);
      }
    }
  };

  return (
    <div className="fixed bottom-3 inset-x-3.5 z-40 lg:hidden pointer-events-none pb-[env(safe-area-inset-bottom)]">
      <nav
        className={`pointer-events-auto max-w-md mx-auto rounded-full backdrop-blur-xl border p-1.5 transition-colors ${
          isBirthdayTheme
            ? 'bg-gradient-to-r from-[#FFFDFD]/92 via-[#FFF5F9]/92 to-[#FCEBF2]/92 dark:from-rose-950/90 dark:via-slate-900/95 dark:to-pink-950/90 border-[#F4C7D8] dark:border-rose-800/60 shadow-[0_12px_34px_rgba(236,124,168,0.22),0_2px_8px_rgba(236,124,168,0.1)]'
            : 'bg-white/92 dark:bg-slate-900/92 border-[#E5EAE7]/90 dark:border-slate-700/80 shadow-[0_12px_34px_rgba(38,54,58,0.14),0_2px_8px_rgba(38,54,58,0.06)]'
        }`}
        aria-label="Mobile navigation"
      >
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerEnd}
          onPointerCancel={handleTrackPointerEnd}
          className="relative grid grid-cols-5 items-center touch-pan-y select-none"
        >
          {/* Fluid gliding active pill across all 5 mobile tabs */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${Math.max(0, displayIndex) * 100}%, 0, 0)`,
              opacity: displayIndex >= 0 ? 1 : 0,
              transition:
                dragIndex !== null
                  ? 'opacity 150ms ease'
                  : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
              willChange: 'transform, opacity',
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/5 px-0.5"
          >
            <div
              className={`w-full h-full rounded-full border transition-colors duration-200 ${
                isBirthdayTheme
                  ? 'bg-[#EC7CA8]/18 border-[#EC7CA8]/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.65),0_2px_8px_rgba(236,124,168,0.14)]'
                  : 'bg-[#387E89]/14 dark:bg-[#66C7C0]/20 border-[#387E89]/22 dark:border-[#66C7C0]/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.65),0_2px_8px_rgba(56,126,137,0.1)]'
              }`}
            />
          </div>

          {navItems.map((item, idx) => {
            const isActive =
              dragIndex !== null
                ? Math.round(dragIndex) === idx
                : pendingIndex !== null
                  ? pendingIndex === idx
                  : getIsActive(item);
            const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;

            if (item.isProfile) {
              return (
                <Link
                  key={item.path}
                  to={item.to || item.path}
                  onPointerDown={() => setPendingIndex(idx)}
                  onClick={() => setPendingIndex(idx)}
                  className="relative z-10 flex flex-col items-center justify-center gap-0.5 h-11 rounded-full active:scale-95 transition-transform duration-150"
                  aria-label="Profile"
                >
                  <span
                    className={`w-6 h-6 rounded-full p-[1.5px] transition-transform duration-200 ${
                      isBirthdayTheme
                        ? 'bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F9A8D4] scale-105'
                        : isActive
                          ? 'msgi-pulse-rim scale-105'
                          : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span className="w-full h-full rounded-full overflow-hidden bg-white dark:bg-slate-900 flex items-center justify-center">
                      {user?.profilePhoto ? (
                        <img key={user.profilePhoto} src={user.profilePhoto} alt={user.name || 'Profile'} decoding="async" className="w-full h-full object-cover" />
                      ) : (
                        <span className="w-full h-full royal-gradient text-white text-[9px] font-bold flex items-center justify-center">
                          {initials}
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`text-[9.5px] leading-none transition-colors duration-200 ${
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
                onPointerDown={() => setPendingIndex(idx)}
                onClick={() => setPendingIndex(idx)}
                className="relative z-10 flex flex-col items-center justify-center gap-0.5 h-11 rounded-full active:scale-95 transition-transform duration-150"
                aria-label={item.label}
              >
                <span
                  className={`relative flex items-center justify-center transition-all duration-200 ${
                    isActive
                      ? isBirthdayTheme
                        ? 'text-[#D95B8A] dark:text-pink-300 scale-105'
                        : 'text-[#387E89] dark:text-[#66C7C0] scale-105'
                      : 'text-[#26363A]/65 dark:text-slate-400'
                  }`}
                >
                  <ActiveIcon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.9} />
                  {badgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#F1A78C] text-[#26363A] text-[9px] font-black flex items-center justify-center border-[1.5px] border-white dark:border-slate-900 shadow-sm">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[9.5px] leading-none transition-colors duration-200 ${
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
    </div>
  );
}
