import { Component, useState, useEffect, useRef, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import Header from './components/Header.jsx';
import BottomNav from './components/BottomNav.jsx';
import BirthdayAlertPopup from './components/BirthdayAlertPopup.jsx';
import { ToastProvider } from './components/ToastContext.jsx';
import { getToken, getUser, getDashboardPath, isBirthdayToday } from './utils/auth.js';
import apiClient from './utils/apiClient.js';
import { MsgiLoader, useMinimumLoaderTime } from './components/MsgiLoader.jsx';

const Login = lazy(() => import('./pages/Login.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Feed = lazy(() => import('./pages/Feed.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Connections = lazy(() => import('./pages/Connections.jsx'));
const Messages = lazy(() => import('./pages/Messages.jsx'));
const Jobs = lazy(() => import('./pages/Jobs.jsx'));
const Saved = lazy(() => import('./pages/Saved.jsx'));
const Birthday = lazy(() => import('./pages/Birthday.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const RouteFallback = (
  <div className="min-h-[calc(100dvh-11rem)] w-full flex items-center justify-center bg-transparent">
    <MsgiLoader label="Loading" />
  </div>
);

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[calc(100dvh-11rem)] w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-bold text-[#26363A] dark:text-white">Could not load this view.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-[#387E89] text-white text-xs font-bold shadow-sm hover:bg-[#2D6D76]"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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
    const tok = getToken();
    const usr = getUser();
    const uid = usr?.id || usr?._id;
    if (tok && uid) {
      apiClient
        .get(`/api/users/user/${uid}`, { cache: false })
        .then((res) => {
          if (!res?.success || !res.user) return;
          const fresh = res.user;
          const stored = getUser() || {};
          const nextPhoto = fresh.profilePhoto || '';
          if (
            stored.profilePhoto !== nextPhoto ||
            stored.name !== fresh.name ||
            stored.coverPhoto !== (fresh.coverPhoto || '')
          ) {
            localStorage.setItem(
              'msgione_user',
              JSON.stringify({
                ...stored,
                name: fresh.name,
                profilePhoto: nextPhoto,
                coverPhoto: fresh.coverPhoto || '',
                department: fresh.department,
                batch: fresh.batch,
              })
            );
            check();
          }
        })
        .catch(() => {});
    }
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
          <Suspense fallback={RouteFallback}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppShell user={user} onLogout={() => { setIsAuth(false); setUser(null); }}>
          <RouteErrorBoundary>
          <Suspense fallback={RouteFallback}>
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
          </Suspense>
          </RouteErrorBoundary>
        </AppShell>
      </BrowserRouter>
    </ToastProvider>
  );
}
