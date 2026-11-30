import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, LogOut, Save, User as UserIcon, Bell, Check, ExternalLink } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';

export default function AccountSettingsPopover({
  isOpen,
  onClose,
  anchorTop = 92,
  anchorRight = 24,
  currentUser,
  roleLabel,
  initials,
  onLogout,
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: currentUser?.name || '',
    department: currentUser?.department || '',
    batch: currentUser?.batch || '',
    section: currentUser?.section || '',
    phoneNumber: currentUser?.phoneNumber || '',
    dateOfBirth: currentUser?.dateOfBirth ? String(currentUser.dateOfBirth).slice(0, 10) : '',
    bio: currentUser?.bio || '',
  });
  const [birthdayNotifs, setBirthdayNotifs] = useState(() => {
    return localStorage.getItem('msgione_pref_birthday_notifs') !== 'false';
  });
  const [emailNotifs, setEmailNotifs] = useState(() => {
    return localStorage.getItem('msgione_pref_email_notifs') !== 'false';
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .get('/api/users/me', { cache: false })
      .then((res) => {
        if (!active || !res?.success || !res.user) return;
        const u = res.user;
        setForm({
          name: u.name || '',
          department: u.department || '',
          batch: u.batch || '',
          section: u.section || '',
          phoneNumber: u.phoneNumber || '',
          dateOfBirth: u.dateOfBirth ? String(u.dateOfBirth).slice(0, 10) : '',
          bio: u.bio || '',
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !currentUser) return null;

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setSaved(false);
    setError(null);
  };

  const toggleBirthdayNotifs = () => {
    const next = !birthdayNotifs;
    setBirthdayNotifs(next);
    localStorage.setItem('msgione_pref_birthday_notifs', String(next));
  };

  const toggleEmailNotifs = () => {
    const next = !emailNotifs;
    setEmailNotifs(next);
    localStorage.setItem('msgione_pref_email_notifs', String(next));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiClient.put('/api/users/profile', form);
      if (res.success) {
        const stored = JSON.parse(localStorage.getItem('msgione_user') || '{}');
        localStorage.setItem('msgione_user', JSON.stringify({ ...stored, ...res.user }));
        window.dispatchEvent(new Event('authStateChanged'));
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
        showToast('Profile changes saved!');
      } else {
        setError(res.error || 'Could not save changes');
        showToast(res.error || 'Could not save changes', 'error');
      }
    } catch (err) {
      setError(err.data?.error || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const displayName = form.name || currentUser?.name || currentUser?.email;

  return createPortal(
    <div className="fixed inset-0 z-[100]" onClick={onClose}>
      <div
        style={{
          top: `${anchorTop}px`,
          right: `${anchorRight}px`,
          maxHeight: `calc(100vh - ${anchorTop + 16}px)`,
        }}
        className="fixed w-[calc(100vw-1.5rem)] max-w-[380px] overflow-y-auto bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/90 dark:border-slate-700 shadow-2xl p-4 animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Account Header */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-700">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                currentUser?.role === 'alumni'
                  ? 'brand-gold-gradient'
                  : currentUser?.role === 'faculty'
                  ? 'royal-gradient'
                  : 'bg-violet-600'
              }`}
            >
              {initials}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{displayName}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {currentUser?.email} · {roleLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Profile Form */}
        <form onSubmit={handleSave} className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <UserIcon className="h-3.5 w-3.5 text-violet-600" /> Profile &amp; Account
            </span>
            {loading && <span className="text-[11px] text-slate-400">Syncing…</span>}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Full Name</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Your name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Department</label>
              <input
                name="department"
                value={form.department}
                onChange={handleChange}
                placeholder="CSE"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Batch / Year</label>
              <input
                name="batch"
                value={form.batch}
                onChange={handleChange}
                placeholder="2025"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Section</label>
              <input
                name="section"
                value={form.section}
                onChange={handleChange}
                placeholder="A"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Phone</label>
              <input
                name="phoneNumber"
                type="tel"
                value={form.phoneNumber}
                onChange={handleChange}
                placeholder="+91 90000 00000"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Date of Birth</label>
              <input
                name="dateOfBirth"
                type="date"
                value={form.dateOfBirth}
                onChange={handleChange}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Bio</label>
              <textarea
                name="bio"
                rows={2}
                value={form.bio}
                onChange={handleChange}
                placeholder="Tell your campus network about yourself..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white resize-none focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 px-4 rounded-xl btn-royal text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {saving ? (
              <span>Saving…</span>
            ) : saved ? (
              <>
                <Check className="h-3.5 w-3.5" /> Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" /> Save Profile Changes
              </>
            )}
          </button>
        </form>

        {/* Preferences */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2.5">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Bell className="h-3.5 w-3.5 text-amber-500" /> Preferences
          </span>

          <div className="flex items-center justify-between py-1">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Birthday Wishes</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Notify when someone wishes you</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={birthdayNotifs}
              onClick={toggleBirthdayNotifs}
              className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
                birthdayNotifs ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  birthdayNotifs ? 'translate-x-4' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between py-1">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Email Updates</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Receive campus network digests</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={emailNotifs}
              onClick={toggleEmailNotifs}
              className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
                emailNotifs ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  emailNotifs ? 'translate-x-4' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2">
          <Link
            to="/profile/self"
            onClick={onClose}
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
          >
            <span>View My Profile</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

