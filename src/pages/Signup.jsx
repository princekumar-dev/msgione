import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, Phone, Building, GraduationCap, ShieldCheck, ArrowRight, Eye, EyeOff, Check, AlertCircle } from 'lucide-react';
import BrandIdentity from '../components/BrandIdentity.jsx';
import { MsgiSelect, MsgiDobSelector, DEPARTMENT_OPTIONS } from '../components/MsgiSelect.jsx';
import apiClient from '../utils/apiClient.js';
import { setAuth } from '../utils/auth.js';

const BATCH_OPTIONS = Array.from({ length: 36 }, (_, i) => {
  const yr = String(2030 - i);
  return { value: yr, label: yr };
});

const ROLES = [
  { id: 'student', label: 'Student', icon: GraduationCap },
  { id: 'faculty', label: 'Faculty', icon: Building },
  { id: 'alumni', label: 'Alumni', icon: ShieldCheck },
];

export default function Signup() {
  const [form, setForm] = useState({
    name: '', email: '', password: '', role: 'student',
    department: '', batch: '', section: '', rollNumber: '', employeeId: '', phoneNumber: '', bio: '', dateOfBirth: ''
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const roleConfig = {
    student: { color: 'bg-blue-50 text-blue-700 border-blue-100', icon: GraduationCap },
    faculty: { color: 'bg-violet-50 text-violet-700 border-violet-100', icon: Building },
    alumni: { color: 'bg-gold-50 text-gold-700 border-gold-100', icon: ShieldCheck },
    admin: { color: 'bg-slate-50 text-slate-700 border-slate-100', icon: ShieldCheck },
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const hasConfirm = confirmPassword.length > 0;
  const passwordsMatch = hasConfirm && form.password === confirmPassword;
  const normalizedEmail = form.email.trim().toLowerCase();
  const isStudentEmailInvalid =
    form.role === 'student' && normalizedEmail.length > 0 && !normalizedEmail.endsWith('@msec.edu.in');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.role === 'student' && !normalizedEmail.endsWith('@msec.edu.in')) {
      setError('Students must sign up using an @msec.edu.in email address.');
      return;
    }
    if (form.password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.post('/api/auth/signup', {
        email: form.email,
        password: form.password,
        name: form.name,
        role: form.role,
        department: form.department,
        batch: form.batch,
        section: form.section,
        rollNumber: form.role === 'alumni' || form.role === 'student' ? form.rollNumber : '',
        employeeId: form.role === 'faculty' ? form.employeeId : '',
        phoneNumber: form.phoneNumber,
        bio: form.bio,
        dateOfBirth: form.dateOfBirth,
      });
      if (res.success) {
        setAuth(res.token, res.user);
        navigate('/dashboard');
      } else {
        setError(res.error || 'Signup failed');
      }
    } catch (err) {
      setError(err.data?.error || 'Signup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-slate-950 text-slate-900">
      <div aria-hidden="true" className="fixed inset-0">
        <img src="/images/campus.webp" alt="" decoding="async" className="h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-slate-950/35" />
        <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-[#387E89]/30" />
      </div>

      <header className="relative z-10 mx-2 mt-2 sm:mx-3 sm:mt-3 md:mx-4 md:mt-4">
        <BrandIdentity className="brand-header-panel sm:px-4 md:px-6 lg:px-8" />
      </header>

      <main className="relative z-10 flex flex-1 justify-center px-4 py-6 sm:py-10">
        <section className="my-auto w-full max-w-xl rounded-3xl border border-white/70 bg-white/90 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.3)] backdrop-blur-2xl sm:p-8">
          <div className="mb-6 text-center">
            <h1 className="mb-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Create Account</h1>
            <p className="text-sm font-medium leading-6 text-slate-600">Join the MSGIONE campus network</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Full Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    name="name" className="input-premium pl-10" placeholder="Arjun Kumar"
                    value={form.name} onChange={handleChange} required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    name="email"
                    type="email"
                    className={`input-premium pl-10 transition-colors ${
                      isStudentEmailInvalid ? '!border-rose-400 focus:!border-rose-500 focus:!ring-rose-500/15' : ''
                    }`}
                    placeholder={form.role === 'student' ? 'name@msec.edu.in' : 'you@example.com'}
                    value={form.email}
                    onChange={handleChange}
                    required
                  />
                </div>
                {form.role === 'student' && (
                  <p className={`text-[11px] font-semibold ${isStudentEmailInvalid ? 'text-rose-600 flex items-center gap-1' : 'text-slate-500'}`}>
                    {isStudentEmailInvalid ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" /> Only @msec.edu.in email addresses are allowed for student signup.
                      </>
                    ) : (
                      'Students must sign up with their official @msec.edu.in email.'
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      className="input-premium pl-10 pr-10"
                      placeholder="Create password"
                      value={form.password}
                      onChange={handleChange}
                      required
                      minLength="6"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#387E89] transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Confirm Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className={`input-premium pl-10 pr-10 transition-colors ${
                        hasConfirm
                          ? passwordsMatch
                            ? '!border-emerald-400 focus:!border-emerald-500 focus:!ring-emerald-500/15'
                            : '!border-rose-400 focus:!border-rose-500 focus:!ring-rose-500/15'
                          : ''
                      }`}
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength="6"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#387E89] transition-colors"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {hasConfirm && (
                    <p
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        passwordsMatch ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {passwordsMatch ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Passwords match
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-3.5 w-3.5" /> Passwords do not match
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Join as</label>
                <div className="relative grid grid-cols-3 rounded-2xl bg-[#F3F6F5] p-1 border border-[#E2EAE7] shadow-inner">
                  <div
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(${Math.max(0, ROLES.findIndex((r) => r.id === form.role)) * 100}%, 0, 0)`,
                      transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-[#387E89] shadow-[0_4px_14px_rgba(56,126,137,0.28)]"
                  />
                  {ROLES.map((r) => {
                    const Icon = r.icon;
                    const isSelected = form.role === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            role: r.id,
                            department: r.id === 'admin' ? '' : prev.department,
                            batch: r.id === 'faculty' || r.id === 'admin' ? '' : prev.batch,
                          }))
                        }
                        className={`relative z-10 flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors duration-200 ${
                          isSelected
                            ? 'text-white'
                            : 'text-[#26363A]/75 hover:text-[#26363A]'
                        }`}
                      >
                        <Icon className="h-4 w-4 flex-shrink-0" />
                        <span>{r.label}</span>
                      </button>
                    );
                  })}
                </div>
                <input type="hidden" name="role" value={form.role} />
              </div>

              {form.role !== 'admin' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Department</label>
                    <MsgiSelect
                      value={form.department}
                      onChange={(val) => setForm((prev) => ({ ...prev, department: val }))}
                      options={DEPARTMENT_OPTIONS}
                      placeholder="Select Department"
                      icon={Building}
                    />
                  </div>
                  {(form.role === 'student' || form.role === 'alumni') && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {form.role === 'alumni' ? 'Graduation Batch' : 'Batch / Year'}
                      </label>
                      <MsgiSelect
                        value={form.batch}
                        onChange={(val) => setForm((prev) => ({ ...prev, batch: val }))}
                        options={BATCH_OPTIONS}
                        placeholder="Select Batch"
                        icon={GraduationCap}
                      />
                    </div>
                  )}
                  {form.role === 'faculty' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Faculty ID</label>
                      <div className="relative">
                        <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          name="employeeId"
                          className="input-premium pl-10"
                          placeholder="e.g. FAC-1042"
                          value={form.employeeId}
                          onChange={handleChange}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(form.role === 'alumni' || form.role === 'student') && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    College Register Number
                  </label>
                  <div className="relative">
                    <GraduationCap className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      name="rollNumber"
                      type="text"
                      required
                      className="input-premium pl-10"
                      placeholder="e.g. 311521104001"
                      value={form.rollNumber}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Phone</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input name="phoneNumber" type="tel" className="input-premium pl-10" placeholder="+91 90000 00000" value={form.phoneNumber} onChange={handleChange} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date of Birth</label>
                  <MsgiDobSelector
                    value={form.dateOfBirth}
                    onChange={(val) => setForm((prev) => ({ ...prev, dateOfBirth: val }))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Bio (optional)</label>
                <textarea
                  name="bio" className="input-premium min-h-[80px] resize-none"
                  placeholder="Tell us about yourself..."
                  value={form.bio} onChange={handleChange}
                />
              </div>

              {error && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full btn-royal text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Creating account...' : 'Create Account & Join Network'}
              </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#2D6D76] hover:text-[#26363A] hover:underline">Sign in</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
