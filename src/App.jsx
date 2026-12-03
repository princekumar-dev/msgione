import { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import Header from './components/Header.jsx';
import BottomNav from './components/BottomNav.jsx';
import BirthdayAlertPopup from './components/BirthdayAlertPopup.jsx';
import { ToastProvider } from './components/ToastContext.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Feed from './pages/Feed.jsx';
import Profile from './pages/Profile.jsx';
import Connections from './pages/Connections.jsx';
import Messages from './pages/Messages.jsx';
import Jobs from './pages/Jobs.jsx';
import Saved from './pages/Saved.jsx';
import Birthday from './pages/Birthday.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';
import { getToken, getUser, getDashboardPath, isBirthdayToday } from './utils/auth.js';
import { MsgiLoader, useMinimumLoaderTime } from './components/MsgiLoader.jsx';

function getNavIndex(pathname) {
  if (pathname === '/' || pathname === '/dashboard' || pathname === '/feed') return 0;
  if (pathname === '/connections') return 1;
  if (pathname === '/launchpad' || pathname === '/jobs') return 2;
  if (pathname.startsWith('/messages')) return 3;
  if (pathname.startsWith('/profile')) return 4;
  return -1;
}

function AnimatedMain({ children }) {
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const animClassRef = useRef('animate-pageEnter');

  if (prevPathRef.current !== location.pathname) {
    const prevIdx = getNavIndex(prevPathRef.current);
    const nextIdx = getNavIndex(location.pathname);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      animClassRef.current = nextIdx > prevIdx ? 'animate-pageSlideForward' : 'animate-pageSlideBackward';
    } else {
      animClassRef.current = 'animate-pageEnter';
    }
    prevPathRef.current = location.pathname;
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <main
      key={location.pathname}
      className={`mx-2 mt-4 mb-24 sm:mx-3 sm:mt-5 md:mx-4 md:mt-6 lg:mx-6 xl:mx-8 ${animClassRef.current}`}
    >
      {children}
    </main>
  );
}

function ProtectedRoute({ children, roles }) {
  const location = useLocation();
  const navigate = useNavigate();
  const token = getToken();
  const user = getUser();

  useEffect(() => {
    if (!token || !user) {
      navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`);
    } else if (roles && !roles.includes(user.role)) {
      navigate(getDashboardPath(user.role));
    }
  }, [token, user, roles, location, navigate]);

  if (!token || !user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={getDashboardPath(user.role)} replace />;
  return children;
}

function AppShell({ user, onLogout, children }) {
  const location = useLocation();
  const isBirthdayTheme = isBirthdayToday(user) || location.pathname === '/birthday';

  return (
    <div
      data-role={user?.role || 'student'}
      className={`min-h-screen w-full overflow-x-hidden text-[#26363A] dark:text-slate-100 transition-colors ${
        isBirthdayTheme
          ? 'bg-gradient-to-b from-[#FFF6FA] via-[#FFF9FB] to-[#FCEEF4] dark:from-slate-950 dark:via-slate-950 dark:to-rose-950/20 selection:bg-[#EC7CA8] selection:text-white'
          : 'bg-[#F7F8F5] dark:bg-slate-950 selection:bg-[#387E89] selection:text-white'
      }`}
    >
      <Header user={user} onLogout={onLogout} />
      <AnimatedMain>{children}</AnimatedMain>
      <BottomNav user={user} />
      <BirthdayAlertPopup user={user} />
    </div>
  );
}

export default function App() {
  const [isAuth, setIsAuth] = useState(false);
  const [user, setUser] = useState(null);
  const [authLoading, , finishAuthLoading] = useMinimumLoaderTime(true);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const lenis = reducedMotion
      ? null
      : new Lenis({
          autoRaf: true,
          anchors: true,
          lerp: 0.16,
          wheelMultiplier: 1.35,
          touchMultiplier: 1.4,
          smoothWheel: true,
        });

    const syncModalScrollLock = () => {
      const hasModal = Boolean(document.querySelector('[aria-modal="true"], [role="dialog"]'));
      document.documentElement.classList.toggle('msgi-modal-open', hasModal);
      document.body.classList.toggle('msgi-modal-open', hasModal);
      if (lenis) {
        if (hasModal) lenis.stop();
        else lenis.start();
      }
    };

    syncModalScrollLock();
    const observer = new MutationObserver(syncModalScrollLock);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'role'],
    });

    return () => {
      observer.disconnect();
      document.documentElement.classList.remove('msgi-modal-open');
      document.body.classList.remove('msgi-modal-open');
      lenis?.destroy();
    };
  }, []);

  useEffect(() => {
    const check = () => {
      const tok = getToken();
      const usr = getUser();
      setIsAuth(!!(tok && usr));
      setUser(usr);
      finishAuthLoading();
    };
    check();
    window.addEventListener('authStateChanged', check);
    return () => window.removeEventListener('authStateChanged', check);
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8F5] dark:bg-slate-950">
        <MsgiLoader label="Preparing MSGI ONE" />
      </div>
    );
  }

  if (!isAuth) {
    return (
      <ToastProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppShell user={user} onLogout={() => { setIsAuth(false); setUser(null); }}>
          <Routes>
            <Route path="/login" element={<Navigate to="/dashboard" replace />} />
            <Route path="/signup" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Dashboard user={user} /></ProtectedRoute>} />
            <Route path="/feed" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Feed user={user} /></ProtectedRoute>} />
            <Route path="/profile/:id" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Profile user={user} /></ProtectedRoute>} />
            <Route path="/connections" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Connections user={user} /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Messages user={user} /></ProtectedRoute>} />
            <Route path="/messages/:id" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Messages user={user} /></ProtectedRoute>} />
            <Route path="/launchpad" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Jobs user={user} /></ProtectedRoute>} />
            <Route path="/jobs" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Jobs user={user} /></ProtectedRoute>} />
            <Route path="/saved" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Saved user={user} /></ProtectedRoute>} />
            <Route path="/birthday" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Birthday user={user} /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute roles={['student', 'faculty', 'alumni', 'admin']}><Settings user={user} /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute roles={['admin']}><Dashboard user={user} adminView /></ProtectedRoute>} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </ToastProvider>
  );
}
