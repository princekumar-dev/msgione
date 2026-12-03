import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Bell, Plus, ChevronDown, Home, Users, MessageSquare, Rocket, Search, FlaskConical, Handshake } from 'lucide-react';
import BrandIdentity from './BrandIdentity.jsx';
import AccountSettingsPopover from './AccountSettingsPopover.jsx';
import NotificationsPopover from './NotificationsPopover.jsx';
import apiClient from '../utils/apiClient.js';
import { getAuthOrNull, getDashboardPath, getRoleLabel, isBirthdayToday } from '../utils/auth.js';

export default function Header({ user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [auth, setAuth] = useState(getAuthOrNull());
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [anchorPos, setAnchorPos] = useState({ top: 92, right: 24 });
  const [notifCount, setNotifCount] = useState(0);
  const [notifCounts, setNotifCounts] = useState({ birthday: 0, requests: 0, other: 0 });
  const headerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');

  const isAuthPage = ['/login', '/signup'].includes(location.pathname);

  useEffect(() => {
    const syncAuth = () => setAuth(getAuthOrNull());
    syncAuth();
    window.addEventListener('authStateChanged', syncAuth);
    return () => window.removeEventListener('authStateChanged', syncAuth);
  }, [user]);

  const measureHeader = () => {
    if (!headerRef.current) return;
    const rect = headerRef.current.getBoundingClientRect();
    setAnchorPos({
      top: Math.round(rect.bottom + 10),
      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
    });
  };

  const toggleSettings = () => {
    if (!isSettingsOpen) measureHeader();
    setShowDropdown(false);
    setIsSettingsOpen((prev) => !prev);
  };

  const toggleNotifications = () => {
    if (!showDropdown) measureHeader();
    setIsSettingsOpen(false);
    setShowDropdown((prev) => !prev);
  };

  useEffect(() => {
    if (!auth?.token) return;
    const fetchCount = () => {
      apiClient.get('/api/notifications/count', { cache: false }).then(r => {
        if (r.success) {
          setNotifCount(r.unreadCount || 0);
          if (r.counts) {
            setNotifCounts({
              birthday: r.counts.birthday || 0,
              requests: r.counts.requests || 0,
              other: r.counts.other || 0,
            });
          }
        }
      }).catch(() => {});
    };
    fetchCount();
    const iv = setInterval(fetchCount, 30000);
    window.addEventListener('msgione:badgesUpdated', fetchCount);
    return () => {
      clearInterval(iv);
      window.removeEventListener('msgione:badgesUpdated', fetchCount);
    };
  }, [auth?.token]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      const target = e.target;
      if (
        dropdownRef.current?.contains(target) ||
        (target instanceof Element && target.closest('[data-notifications-popover]'))
      ) {
        return;
      }
      setShowDropdown(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('msgione_token');
    localStorage.removeItem('msgione_user');
    window.dispatchEvent(new Event('authStateChanged'));
    if (onLogout) onLogout();
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const params = new URLSearchParams({ q: searchQuery.trim() });
    if (currentUser?.role === 'faculty') params.set('role', 'student');
    if (currentUser?.role === 'alumni') params.set('role', 'alumni');
    navigate(`/connections?${params.toString()}`);
  };

  const handleMobileCompose = () => {
    if (location.pathname === '/dashboard' || location.pathname === '/') {
      window.dispatchEvent(new CustomEvent('msgione:openComposer'));
    } else {
      navigate('/dashboard?compose=1');
    }
  };

  const currentUser = auth || user;
  const isBirthdayTheme = isBirthdayToday(currentUser) || location.pathname === '/birthday';
  const role = currentUser?.role || 'student';
  const roleLabel = getRoleLabel(role);
  const initials = (currentUser?.name || currentUser?.email || 'U').split(' ').map(n => n[0]).join('').toUpperCase() || 'U';
  const primaryNavItems = role === 'faculty'
    ? [
      { id: 'home', label: 'Overview', to: '/dashboard', icon: Home },
      { id: 'community', label: 'Community', to: '/connections', icon: Users },
      { id: 'launchpad', label: 'Faculty Hub', to: '/launchpad?workspace=faculty', icon: FlaskConical },
      { id: 'chats', label: 'Chats', to: '/messages', icon: MessageSquare },
    ]
    : role === 'alumni'
      ? [
        { id: 'home', label: 'Overview', to: '/dashboard', icon: Home },
        { id: 'community', label: 'Community', to: '/connections', icon: Users },
        { id: 'launchpad', label: 'Give & Mentor', to: '/launchpad?workspace=alumni', icon: Handshake },
        { id: 'chats', label: 'Chats', to: '/messages', icon: MessageSquare },
      ]
      : [
        { id: 'home', label: 'Home', to: '/dashboard', icon: Home },
        { id: 'community', label: 'Community', to: '/connections', icon: Users },
        { id: 'launchpad', label: 'Launchpad', to: '/launchpad', icon: Rocket },
        { id: 'chats', label: 'Chats', to: '/messages', icon: MessageSquare },
      ];

  const isHomeActive = location.pathname === '/dashboard' || location.pathname === '/feed' || location.pathname === '/';
  const isCommunityActive = location.pathname === '/connections';
  const isLaunchpadActive = location.pathname === '/launchpad' || location.pathname === '/jobs';
  const isChatsActive = location.pathname.startsWith('/messages');

  const activeNavId = isHomeActive
    ? 'home'
    : isCommunityActive
    ? 'community'
    : isLaunchpadActive
    ? 'launchpad'
    : isChatsActive
    ? 'chats'
    : null;

  const navItemRefs = useRef({});
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, opacity: 0 });

  useLayoutEffect(() => {
    const updatePill = () => {
      const el = activeNavId ? navItemRefs.current[activeNavId] : null;
      if (el) {
        setPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          opacity: 1,
        });
      } else {
        setPillStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    };
    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeNavId]);

  const navLinkClass = (active) =>
    `relative z-10 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 ${
      active
        ? 'text-white'
        : isBirthdayTheme
          ? 'text-[#5E233C] dark:text-slate-300 hover:text-[#D95B8A] dark:hover:text-white'
          : 'text-[#26363A] dark:text-slate-300 hover:text-[#387E89] dark:hover:text-white'
    }`;

  return (
    <div className={`sticky top-0 z-50 pt-1.5 sm:pt-3 pb-1 px-2 sm:px-3 md:px-4 lg:px-6 xl:px-8 backdrop-blur-md transition-colors ${
      isBirthdayTheme
        ? 'bg-[#FFF7FA]/90 dark:bg-slate-950/90'
        : 'bg-[#F7F8F5]/90 dark:bg-slate-950/90'
    }`}>
      <header
        ref={headerRef}
        className={`max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 lg:px-6 h-14 sm:h-16 rounded-2xl border shadow-sm whitespace-nowrap transition-colors ${
          isBirthdayTheme
            ? 'border-[#F4C7D8] dark:border-rose-800/60 bg-gradient-to-r from-[#FFFDFD] via-[#FFF6FA] to-[#FCEBF2] dark:from-rose-950/40 dark:via-slate-900 dark:to-pink-950/30 shadow-[0_6px_22px_rgba(236,124,168,0.10)]'
            : 'border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex items-center gap-4 lg:gap-6 min-w-0">
          {!isAuthPage && (
            <Link to="/dashboard" className="flex min-w-0 items-center flex-shrink-0">
              <BrandIdentity birthdayMode={isBirthdayTheme} />
            </Link>
          )}

          {!isAuthPage && currentUser && (
            <nav
              className={`relative hidden lg:flex items-center gap-1 rounded-2xl p-1 border ${
                isBirthdayTheme
                  ? 'bg-[#FFF2F7] dark:bg-slate-800/70 border-[#F5D0DF] dark:border-rose-800/60'
                  : 'bg-[#F7F8F5] dark:bg-slate-800/70 border-[#E5EAE7] dark:border-slate-700/70'
              }`}
              aria-label="Primary navigation"
            >
              <span
                aria-hidden="true"
                style={{
                  left: `${pillStyle.left}px`,
                  width: `${pillStyle.width}px`,
                  opacity: pillStyle.opacity,
                }}
                className={`pointer-events-none absolute top-1 bottom-1 rounded-xl shadow-sm transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isBirthdayTheme
                    ? 'bg-gradient-to-r from-[#EC7CA8] to-[#D95B8A]'
                    : 'bg-[#387E89]'
                }`}
              />
              {primaryNavItems.map((item) => {
                const Icon = item.icon;
                const active = item.id === 'home'
                  ? isHomeActive
                  : item.id === 'community'
                    ? isCommunityActive
                    : item.id === 'launchpad'
                      ? isLaunchpadActive
                      : isChatsActive;
                return (
                  <Link
                    key={item.id}
                    ref={(el) => { navItemRefs.current[item.id] = el; }}
                    to={item.to}
                    className={navLinkClass(active)}
                  >
                    <Icon className="h-3.5 w-3.5" /> {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex min-w-0 items-center justify-end gap-2">
          {!isAuthPage && currentUser && (
            <form onSubmit={handleSearch} className="hidden xl:flex items-center relative w-56">
              <Search className="absolute left-3 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search campus..."
                className="w-full rounded-xl bg-[#F7F8F5] dark:bg-slate-800/70 border border-[#E5EAE7] dark:border-slate-700 pl-8 pr-3 py-1.5 text-xs text-[#26363A] dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#387E89] focus:outline-none transition-colors"
              />
            </form>
          )}

          {!isAuthPage && currentUser && (
            <div className="flex items-center gap-2 lg:border-l lg:border-[#E5EAE7] dark:lg:border-slate-700/80 lg:pl-3">
              <div className="relative flex items-center gap-2" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={handleMobileCompose}
                  aria-label="Share Update or Pulse"
                  className={`lg:hidden flex h-9 w-9 items-center justify-center rounded-xl text-white transition-all flex-shrink-0 ${
                    isBirthdayTheme
                      ? 'bg-gradient-to-r from-[#F472B6] via-[#EC7CA8] to-[#D95B8A] shadow-[0_4px_12px_rgba(229,105,151,0.32)]'
                      : 'bg-[#387E89] hover:bg-[#2D6D76]'
                  }`}
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                </button>
                <button
                  onClick={toggleNotifications}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                    showDropdown
                      ? 'bg-[#387E89] border-[#387E89] text-white shadow-sm'
                      : 'border-[#E5EAE7] dark:border-slate-700 bg-[#F7F8F5] dark:bg-slate-800/70 text-[#26363A] dark:text-slate-200 hover:border-[#387E89] hover:text-[#387E89]'
                  }`}
                  aria-label="Notifications"
                  aria-expanded={showDropdown}
                >
                  <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
                  {notifCount > 0 && (() => {
                    const primaryTypeClass =
                      notifCounts.birthday > 0
                        ? 'bg-gradient-to-r from-[#EC7CA8] to-[#E56997] text-white'
                        : notifCounts.requests > 0
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#F1A78C] text-[#26363A]';
                    const secondaryDotClass =
                      notifCounts.birthday > 0 && notifCounts.requests > 0
                        ? 'bg-blue-600'
                        : notifCounts.birthday > 0 && notifCounts.other > 0
                        ? 'bg-[#F1A78C]'
                        : notifCounts.requests > 0 && notifCounts.other > 0
                        ? 'bg-[#F1A78C]'
                        : null;
                    return (
                      <>
                        {secondaryDotClass && (
                          <span
                            className={`absolute -left-0.5 -top-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${secondaryDotClass}`}
                          />
                        )}
                        <span
                          className={`absolute -right-1 -top-1 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full border-2 border-white text-[9px] font-black shadow-sm ${primaryTypeClass}`}
                        >
                          {notifCount > 9 ? '9+' : notifCount}
                        </span>
                      </>
                    );
                  })()}
                </button>
                <button
                  onClick={toggleSettings}
                  className={`group hidden lg:flex h-9 max-w-[220px] items-center gap-2 rounded-xl border px-2.5 transition-all ${
                    isSettingsOpen
                      ? 'bg-[#387E89] border-[#387E89] text-white'
                      : 'border-[#E5EAE7] dark:border-slate-700 bg-[#F7F8F5] dark:bg-slate-800/70 text-[#26363A] dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                  title="Account & Settings"
                >
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white bg-[#387E89]">
                    {initials}
                  </span>
                  <span className="hidden max-w-[130px] truncate text-xs font-semibold xl:inline">
                    {currentUser?.name || currentUser?.email}
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${isSettingsOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
          </div>
        )}

        {!currentUser && (
          isAuthPage ? (
            <Link to="/signup" className="btn-gold hidden sm:flex">Create Account</Link>
          ) : (
            <Link to="/login" className="btn-gold hidden sm:flex">Login</Link>
          )
        )}
      </div>

      <AccountSettingsPopover
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        anchorTop={anchorPos.top}
        anchorRight={anchorPos.right}
        currentUser={currentUser}
        roleLabel={roleLabel}
        initials={initials}
        onLogout={handleLogout}
      />
      <NotificationsPopover
        isOpen={showDropdown}
        onClose={() => setShowDropdown(false)}
        anchorTop={anchorPos.top}
        anchorRight={anchorPos.right}
        setUnreadCount={setNotifCount}
      />
    </header>
    </div>
  );
}
