import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { Bell, Settings as SettingsIcon, LogOut, ChevronDown, Home, Users, MessageSquare, Cake, Search } from 'lucide-react';
import BrandIdentity from './BrandIdentity.jsx';
import AccountSettingsPopover from './AccountSettingsPopover.jsx';
import NotificationsPopover from './NotificationsPopover.jsx';
import apiClient from '../utils/apiClient.js';
import { getAuthOrNull, getDashboardPath, getRoleLabel } from '../utils/auth.js';

export default function Header({ user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [auth, setAuth] = useState(getAuthOrNull());
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [anchorPos, setAnchorPos] = useState({ top: 92, right: 24 });
  const [notifCount, setNotifCount] = useState(0);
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
        if (r.success) setNotifCount(r.unreadCount || 0);
      }).catch(() => {});
    };
    fetchCount();
    const iv = setInterval(fetchCount, 30000);
    return () => clearInterval(iv);
  }, [auth?.token]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setShowDropdown(false);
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
    navigate('/connections');
  };

  const currentUser = auth || user;
  const roleLabel = getRoleLabel(currentUser?.role || 'student');
  const initials = (currentUser?.name || currentUser?.email || 'U').split(' ').map(n => n[0]).join('').toUpperCase() || 'U';

  const isHomeActive = location.pathname === '/dashboard' || location.pathname === '/feed' || location.pathname === '/';

  const navLinkClass = (active) =>
    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
      active
        ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60'
    }`;

  return (
    <div className="sticky top-0 z-50 pt-2 sm:pt-3 md:pt-4 pb-1 px-2 sm:px-3 md:px-4 lg:px-6 xl:px-8 bg-gradient-to-b from-slate-100/85 via-slate-100/65 to-transparent dark:from-slate-950/85 dark:via-slate-950/65 dark:to-transparent backdrop-blur-md">
      <header
        ref={headerRef}
        className="glass-panel max-w-7xl mx-auto flex items-center justify-between gap-3 px-4 sm:px-5 lg:px-6 h-16 whitespace-nowrap bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl"
      >
        <div className="flex items-center gap-4 lg:gap-6 min-w-0">
          {!isAuthPage && (
            <Link to="/dashboard" className="flex min-w-0 items-center flex-shrink-0">
              <BrandIdentity />
            </Link>
          )}

          {!isAuthPage && currentUser && (
            <nav
              className="hidden lg:flex items-center gap-1 rounded-2xl bg-slate-100/80 dark:bg-slate-800/70 p-1 border border-slate-200/70 dark:border-slate-700/70"
              aria-label="Primary navigation"
            >
              <Link to="/dashboard" className={navLinkClass(isHomeActive)}>
                <Home className="h-3.5 w-3.5" /> Home
              </Link>
              <Link to="/connections" className={navLinkClass(location.pathname === '/connections')}>
                <Users className="h-3.5 w-3.5" /> Network
              </Link>
              <Link to="/messages" className={navLinkClass(location.pathname.startsWith('/messages'))}>
                <MessageSquare className="h-3.5 w-3.5" /> Messages
              </Link>
              <Link to="/birthday" className={navLinkClass(location.pathname === '/birthday')}>
                <Cake className="h-3.5 w-3.5" /> Birthdays
              </Link>
            </nav>
          )}
        </div>

        <div className="flex min-w-0 items-center justify-end gap-2.5">
          {!isAuthPage && currentUser && (
            <form onSubmit={handleSearch} className="hidden xl:flex items-center relative w-56">
              <Search className="absolute left-3 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search campus..."
                className="w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-slate-400 focus:outline-none transition-colors"
              />
            </form>
          )}

          {!isAuthPage && currentUser && (
            <div className="flex items-center gap-2 lg:border-l lg:border-slate-200/80 dark:lg:border-slate-700/80 lg:pl-3">
              <div className="relative flex items-center gap-2" ref={dropdownRef}>
                <button
                  onClick={toggleNotifications}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                    showDropdown
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-200/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                  aria-label="Notifications"
                  aria-expanded={showDropdown}
                >
                  <Bell className="h-4 w-4" />
                  {notifCount > 0 && (
                    <span className="absolute -right-1 -top-1 h-4 w-4 flex items-center justify-center rounded-full border border-white bg-slate-900 text-[9px] font-black text-white">
                      {notifCount > 9 ? '9+' : notifCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={toggleSettings}
                  className={`group hidden sm:flex h-9 max-w-[220px] items-center gap-2 rounded-xl border px-2.5 transition-all ${
                    isSettingsOpen
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-200/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                  title="Account & Settings"
                >
                  <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${currentUser?.role === 'alumni' ? 'brand-gold-gradient' : currentUser?.role === 'faculty' ? 'royal-gradient' : 'bg-slate-900'}`}>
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

        {!isAuthPage && currentUser && (
          <button onClick={toggleSettings} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border-2 border-violet-100 dark:border-slate-700 brand-gold-gradient text-sm font-black text-white shadow-md shadow-slate-950/20 transition-all active:scale-95 sm:hidden lg:hidden" aria-label="Open account">
            {initials}
          </button>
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
