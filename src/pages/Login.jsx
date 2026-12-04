import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, ArrowRight, ShieldCheck, GraduationCap, Building, Lock as LockIcon, Eye, EyeOff } from 'lucide-react';
import BrandIdentity from '../components/BrandIdentity.jsx';
import { MsgiLoader, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
import apiClient from '../utils/apiClient.js';
import { setAuth } from '../utils/auth.js';

const ROLES = [
  { id: 'student', label: 'Student', icon: GraduationCap, color: 'bg-blue-50 text-blue-700 border-blue-100' },
  { id: 'faculty', label: 'Faculty', icon: Building, color: 'bg-violet-50 text-violet-700 border-violet-100' },
  { id: 'alumni', label: 'Alumni', icon: ShieldCheck, color: 'bg-gold-50 text-gold-700 border-gold-100' },
  { id: 'admin', label: 'Administrator', icon: ShieldCheck, color: 'bg-slate-50 text-slate-700 border-slate-100' },
];

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('student');
  const [loading, startLoading, finishLoading] = useMinimumLoaderTime(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    startLoading();
    setError(null);
    try {
      const res = await apiClient.post('/api/auth/login', { email, password, role });
      if (res.success) {
        if (res.user?.role && res.user.role !== role) {
          const actualRole = ROLES.find((r) => r.id === res.user.role)?.label || res.user.role;
          setError(`This account is registered as ${actualRole}. Please select ${actualRole} to sign in.`);
          return;
        }
        await finishLoading();
        setAuth(res.token, res.user);
        navigate('/dashboard');
      } else {
        setError(res.error || 'Login failed');
      }
    } catch (err) {
      setError(err.data?.error || 'Login failed. Please try again.');
    } finally {
      await finishLoading();
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-950 text-slate-900">
      <div aria-hidden="true" className="absolute inset-0">
        <img src="/images/campus.webp" alt="" decoding="async" className="h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-slate-950/35" />
        <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-[#387E89]/30" />
      </div>

      <header className="relative z-10 mx-2 mt-2 sm:mx-3 sm:mt-3 md:mx-4 md:mt-4">
        <BrandIdentity className="brand-header-panel sm:px-4 md:px-6 lg:px-8" />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-7 sm:py-10">
        <section className="w-full max-w-md rounded-3xl border border-white/70 bg-white/85 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.3)] backdrop-blur-2xl sm:p-8">
          <div className="mb-5 flex justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#387E89]/10 text-[#2D6D76] ring-1 ring-[#387E89]/20">
              <LockIcon className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <div className="mb-6 text-center">
            <h1 className="mb-1 whitespace-nowrap text-xl font-black tracking-tight text-slate-900 sm:text-3xl">Welcome Back</h1>
            <p className="text-sm font-medium leading-6 text-slate-600">
              Sign in to your MSGIONE campus network account
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-bold uppercase tracking-wider text-slate-700">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  className="input-premium bg-white pl-10 text-slate-900 placeholder:text-slate-500"
                  placeholder="name@msec.edu.in"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700">Password</label>
              <div className="relative">
                <LockIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input-premium bg-white pl-10 pr-10 text-slate-900 placeholder:text-slate-500"
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#387E89] transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="block text-xs font-bold uppercase tracking-wider text-slate-700">Join as</legend>
              <div className="grid grid-cols-2 gap-2">
                {ROLES.map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    aria-pressed={role === r.id}
                    className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors duration-200 ${role === r.id ? 'border-[#387E89] bg-[#387E89] text-white shadow-md shadow-[#387E89]/20' : `${r.color} hover:border-[#66C7C0] hover:bg-[#F1F8F6]`}`}
                  >
                    <r.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
              <input type="hidden" name="role" value={role} />
            </fieldset>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="w-full btn-royal text-white disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? (
                <>
                  <MsgiLoader inline />
                  Signing in...
                </>
              ) : (
                <>
                  <ArrowRight className="mr-2 h-4 w-4" aria-hidden="true" /> Sign In
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            Don't have an account?{' '}
            <Link to="/signup" className="font-bold text-[#2D6D76] hover:text-[#26363A] hover:underline">Create one</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
