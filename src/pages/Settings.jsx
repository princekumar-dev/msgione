import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  User as UserIcon,
  Phone,
  GraduationCap,
  Building,
  ShieldCheck,
  Save,
  Bell,
  Camera,
  MapPin,
  Award,
  ExternalLink,
  Check,
  Trash2,
  ImagePlus,
  X,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import GlassPanel from '../components/GlassPanel.jsx';
import { MsgiLoader, useMinimumLoaderTime } from '../components/MsgiLoader.jsx';
import { useToast } from '../components/ToastContext.jsx';
import { compressImageFile } from '../utils/imageCompress.js';
import { MsgiSelect, MsgiDobSelector } from '../components/MsgiSelect.jsx';
import SkillTagInput from '../components/SkillTagInput.jsx';

const DEPARTMENT_OPTIONS = [
  { value: 'AI&DS', label: 'Artificial Intelligence & Data Science', sublabel: 'AI&DS' },
  { value: 'CSE', label: 'Computer Science & Engineering', sublabel: 'CSE' },
  { value: 'IT', label: 'Information Technology', sublabel: 'IT' },
  { value: 'EEE', label: 'Electrical & Electronics Engineering', sublabel: 'EEE' },
  { value: 'ECE', label: 'Electronics & Communication Engineering', sublabel: 'ECE' },
  { value: 'CIVIL', label: 'Civil Engineering', sublabel: 'CIVIL' },
  { value: 'MECH', label: 'Mechanical Engineering', sublabel: 'MECH' },
  { value: 'Machine Learning', label: 'Machine Learning', sublabel: 'AIML' },
  { value: 'Cyber Security', label: 'Cyber Security', sublabel: 'Cyber Security' },
];

const BATCH_OPTIONS = Array.from({ length: 36 }, (_, i) => {
  const yr = String(2030 - i);
  return { value: yr, label: yr };
});

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function Settings({ user }) {
  const { showToast } = useToast();
  const [photoModalField, setPhotoModalField] = useState(null);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [form, setForm] = useState(() =>
    user
      ? {
          ...user,
          dateOfBirth: user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : '',
        }
      : {}
  );
  const [skillsText, setSkillsText] = useState(() =>
    Array.isArray(user?.skills) ? user.skills.join(', ') : ''
  );
  const [city, setCity] = useState(() => user?.location?.city || '');
  const [country, setCountry] = useState(() => user?.location?.country || '');
  const [birthdayNotifs, setBirthdayNotifs] = useState(
    () => localStorage.getItem('msgione_pref_birthday_notifs') !== 'false'
  );
  const [emailNotifs, setEmailNotifs] = useState(
    () => localStorage.getItem('msgione_pref_email_notifs') !== 'false'
  );
  const [loading, startProfileLoading, finishProfileLoading] = useMinimumLoaderTime(true);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [saving, startSaving, finishSaving] = useMinimumLoaderTime(false);
  const [saved, setSaved] = useState(false);
  const photoInputRef = useRef(null);
  const coverInputRef = useRef(null);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    startProfileLoading();
    setProfileLoadError(false);
    try {
      const res = await apiClient.get('/api/users/me', { cache: false });
      if (res.success && res.user) {
        const u = res.user;
        setForm({
          ...u,
          dateOfBirth: u.dateOfBirth ? String(u.dateOfBirth).slice(0, 10) : '',
        });
        setSkillsText(Array.isArray(u.skills) ? u.skills.join(', ') : '');
        setCity(u.location?.city || '');
        setCountry(u.location?.country || '');
      } else {
        setProfileLoadError(true);
      }
    } catch (e) {
      console.error('Settings load error', e);
      setProfileLoadError(true);
    } finally {
      await finishProfileLoading();
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setSaved(false);
  };

  const handlePhotoUpload = async (e, field) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Photo must be under 10 MB.', 'error');
      return;
    }
    try {
      const url = await compressImageFile(
        file,
        field === 'coverPhoto'
          ? { maxWidth: 1280, maxHeight: 480, quality: 0.8 }
          : { maxWidth: 320, maxHeight: 320, quality: 0.82 }
      );
      const res = await apiClient.put('/api/users/profile', { [field]: url });
      if (res.success && res.user) {
        setForm((prev) => ({ ...prev, [field]: url }));
        const stored = JSON.parse(localStorage.getItem('msgione_user') || '{}');
        localStorage.setItem('msgione_user', JSON.stringify({ ...stored, ...res.user }));
        window.dispatchEvent(new Event('authStateChanged'));
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
        showToast(field === 'coverPhoto' ? 'Cover banner saved!' : 'Profile photo saved!');
      } else {
        setSaved(false);
        showToast(res.error || 'Could not save photo.', 'error');
      }
    } catch (error) {
      showToast(error.data?.error || 'Could not read or save image file.', 'error');
    }
  };

  const handlePhotoRemove = async (field) => {
    setRemovingPhoto(true);
    try {
      const res = await apiClient.put('/api/users/profile', { [field]: '' });
      if (res.success && res.user) {
        setForm((prev) => ({ ...prev, [field]: '' }));
        const stored = JSON.parse(localStorage.getItem('msgione_user') || '{}');
        localStorage.setItem('msgione_user', JSON.stringify({ ...stored, ...res.user, [field]: '' }));
        window.dispatchEvent(new Event('authStateChanged'));
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
        showToast(field === 'coverPhoto' ? 'Cover banner removed.' : 'Profile photo removed.');
        setPhotoModalField(null);
      } else {
        showToast(res.error || 'Could not remove photo.', 'error');
      }
    } catch (error) {
      showToast(error.data?.error || 'Could not remove photo.', 'error');
    } finally {
      setRemovingPhoto(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    startSaving();
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: form.name,
        department: form.department,
        batch: form.batch,
        section: form.section,
        rollNumber: form.rollNumber,
        employeeId: form.employeeId,
        graduationYear: form.graduationYear,
        profession: form.profession,
        company: form.company,
        phoneNumber: form.phoneNumber,
        bio: form.bio,
        dateOfBirth: form.dateOfBirth || undefined,
        profilePhoto: form.profilePhoto,
        coverPhoto: form.coverPhoto,
        skills,
      };
      payload.location = {
        ...(form.location || {}),
        city: city.trim(),
        country: country.trim(),
      };

      const res = await apiClient.put('/api/users/profile', payload);
      if (res.success) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
        const stored = JSON.parse(localStorage.getItem('msgione_user') || '{}');
        localStorage.setItem('msgione_user', JSON.stringify({ ...stored, ...res.user }));
        window.dispatchEvent(new Event('authStateChanged'));
        showToast('Profile settings saved!');
      } else {
        showToast(res.error || 'Update failed', 'error');
      }
    } catch (err) {
      showToast(err.data?.error || 'Update failed', 'error');
    } finally {
      await finishSaving();
    }
  };

  const roleConfig = {
    student: { color: 'bg-blue-50 text-blue-700 border-blue-100', icon: GraduationCap },
    faculty: { color: 'bg-violet-50 text-violet-700 border-violet-100', icon: Building },
    alumni: { color: 'bg-amber-50 text-amber-800 border-amber-200', icon: ShieldCheck },
    admin: { color: 'bg-slate-100 text-slate-700 border-slate-200', icon: ShieldCheck },
  };
  const rc = roleConfig[form.role || user?.role || 'student'] || roleConfig.student;

  const initials = (form.name || user?.name || user?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (loading) {
    return (
      <div className="flex min-h-[calc(100dvh-12rem)] items-center justify-center">
        <MsgiLoader label="Loading settings…" />
      </div>
    );
  }

  if (profileLoadError) {
    return (
      <div className="max-w-lg mx-auto">
        <GlassPanel padding="p-8 text-center">
          <h1 className="font-bold text-lg text-slate-900 dark:text-white mb-2">Settings could not load</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Your profile details are unavailable right now.</p>
          <button type="button" onClick={loadProfile} className="btn-royal text-white px-5 py-2 text-sm font-bold">
            Try again
          </button>
        </GlassPanel>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Page Header */}
      <GlassPanel padding="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Account Settings
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Customize your MSGI ONE profile, photo, location &amp; notification preferences
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${rc.color}`}>
              <rc.icon className="h-3.5 w-3.5" /> {getRoleLabel(form.role || user?.role)}
            </span>
            <Link
              to="/profile/self"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              View Profile <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </GlassPanel>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Avatar / Cover Preview & Preferences */}
        <div className="lg:col-span-4 space-y-5">
          <GlassPanel padding="p-0 overflow-hidden">
            <div className="relative h-28">
              {form.coverPhoto ? (
                <img src={form.coverPhoto} alt="Cover" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full royal-gradient" />
              )}
              <button
                type="button"
                onClick={() => setPhotoModalField('coverPhoto')}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-xl bg-black/55 hover:bg-black/75 text-white text-[11px] font-semibold flex items-center gap-1 backdrop-blur"
              >
                <Camera className="h-3 w-3" /> Cover
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, 'coverPhoto')}
                className="hidden"
              />
            </div>

            <div className="px-5 pb-5 -mt-10">
              <div className="relative inline-block">
                {form.profilePhoto ? (
                  <img
                    src={form.profilePhoto}
                    alt={form.name}
                    decoding="async"
                    className="w-20 h-20 rounded-full object-cover border-4 border-white dark:border-slate-900 shadow-lg"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-slate-900 text-white font-black text-xl flex items-center justify-center border-4 border-white dark:border-slate-900 shadow-lg">
                    {initials}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPhotoModalField('profilePhoto')}
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-slate-900 text-white border-2 border-white flex items-center justify-center shadow hover:scale-105 transition-transform"
                  aria-label="Change profile photo"
                  title="Change profile photo"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, 'profilePhoto')}
                  className="hidden"
                />
              </div>

              <h2 className="font-bold text-base text-slate-900 dark:text-white mt-2 truncate">
                {form.name || 'Campus Member'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{form.email}</p>
              {(form.department || form.batch) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {[form.department, form.batch].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </GlassPanel>

          <GlassPanel padding="p-5 space-y-4">
            <h2 className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
              <Bell className="h-4 w-4 text-amber-500" /> Preferences
            </h2>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Birthday Wishes</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Notify when someone wishes you</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={birthdayNotifs}
                onClick={() => {
                  const next = !birthdayNotifs;
                  setBirthdayNotifs(next);
                  localStorage.setItem('msgione_pref_birthday_notifs', String(next));
                }}
                className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
                  birthdayNotifs ? 'bg-slate-900 dark:bg-amber-500' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    birthdayNotifs ? 'translate-x-4' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Email Digests</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Receive campus network updates</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailNotifs}
                onClick={() => {
                  const next = !emailNotifs;
                  setEmailNotifs(next);
                  localStorage.setItem('msgione_pref_email_notifs', String(next));
                }}
                className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
                  emailNotifs ? 'bg-slate-900 dark:bg-amber-500' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    emailNotifs ? 'translate-x-4' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </GlassPanel>
        </div>

        {/* Right Column: Profile Form */}
        <div className="lg:col-span-8 space-y-5">
          <GlassPanel padding="p-5 sm:p-6">
            <h2 className="font-bold text-base mb-5 flex items-center gap-2 text-slate-900 dark:text-white">
              <UserIcon className="h-4 w-4 text-slate-700 dark:text-slate-300" /> Profile Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Full Name</label>
                <input name="name" className="input-premium text-sm" value={form.name || ''} onChange={handleChange} />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Email</label>
                <input name="email" type="email" className="input-premium text-sm opacity-75" value={form.email || ''} readOnly />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Role</label>
                <input name="role" className="input-premium text-sm opacity-75 capitalize" value={form.role || ''} readOnly />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Department</label>
                <MsgiSelect
                  value={form.department || ''}
                  onChange={(val) => {
                    setForm((prev) => {
                      let nextProf = prev.profession || '';
                      if (nextProf && prev.department && val && prev.department !== val) {
                        const escaped = prev.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        nextProf = nextProf.replace(new RegExp(`\\b${escaped}\\b`, 'i'), val);
                      }
                      return { ...prev, department: val, profession: nextProf };
                    });
                    setSaved(false);
                  }}
                  options={DEPARTMENT_OPTIONS}
                  placeholder="Select Department"
                  icon={Building}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Batch / Year</label>
                <MsgiSelect
                  value={form.batch || ''}
                  onChange={(val) => {
                    setForm((prev) => ({ ...prev, batch: val }));
                    setSaved(false);
                  }}
                  options={BATCH_OPTIONS}
                  placeholder="Select Batch"
                  icon={GraduationCap}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Headline / Role</label>
                <input name="profession" className="input-premium text-sm" placeholder="e.g. B.E. AI&DS Undergrad" value={form.profession || ''} onChange={handleChange} />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Institution / Company</label>
                <input name="company" className="input-premium text-sm" placeholder="e.g. MSEC" value={form.company || ''} onChange={handleChange} />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Section</label>
                <input name="section" className="input-premium text-sm" placeholder="A" value={form.section || ''} onChange={handleChange} />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Phone</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input name="phoneNumber" type="tel" className="input-premium pl-10 text-sm" placeholder="+91 90000 00000" value={form.phoneNumber || ''} onChange={handleChange} />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Date of Birth</label>
                <MsgiDobSelector
                  value={form.dateOfBirth || ''}
                  onChange={(val) => {
                    setForm((prev) => ({ ...prev, dateOfBirth: val }));
                    setSaved(false);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">City</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input value={city} onChange={(e) => { setCity(e.target.value); setSaved(false); }} className="input-premium pl-10 text-sm" placeholder="Chennai" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Country</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input value={country} onChange={(e) => { setCountry(e.target.value); setSaved(false); }} className="input-premium pl-10 text-sm" placeholder="India" />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Skills</label>
                <SkillTagInput
                  skills={skillsText.split(',').map((s) => s.trim()).filter(Boolean)}
                  onChange={(nextSkills) => {
                    setSkillsText(nextSkills.join(', '));
                    setSaved(false);
                  }}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Bio</label>
                <textarea
                  name="bio"
                  rows={3}
                  className="input-premium resize-none text-sm"
                  placeholder="Tell your campus network about yourself..."
                  value={form.bio || ''}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="flex justify-end mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="submit"
                disabled={saving}
                className="btn-royal text-white px-6 py-2.5 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {saving ? (
                  <>
                    <MsgiLoader inline />
                    Saving…
                  </>
                ) : saved ? (
                  <>
                    <Check className="h-4 w-4 text-amber-400" /> Saved
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" /> Save Changes
                  </>
                )}
              </button>
            </div>
          </GlassPanel>
        </div>
      </form>

      {photoModalField && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm animate-fadeIn"
          onClick={() => setPhotoModalField(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 shadow-2xl overflow-hidden animate-slideUp"
          >
            <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#26363A] dark:text-white">
                  {photoModalField === 'coverPhoto' ? 'Cover Banner' : 'Profile Photo'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {form[photoModalField] ? 'Update or remove your current photo' : 'Add a new photo to your profile'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalField(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {photoModalField === 'coverPhoto' ? (
                <div className="w-full h-28 rounded-2xl overflow-hidden border border-[#E5EAE7] dark:border-slate-700">
                  {form.coverPhoto ? (
                    <img src={form.coverPhoto} alt="Cover preview" decoding="async" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full royal-gradient" />
                  )}
                </div>
              ) : (
                <div className="flex justify-center">
                  {form.profilePhoto ? (
                    <img
                      src={form.profilePhoto}
                      alt="Profile preview"
                      decoding="async"
                      className="w-24 h-24 rounded-full object-cover border-4 border-[#F7F8F5] dark:border-slate-800 shadow-md"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-slate-900 text-white font-black text-2xl flex items-center justify-center border-4 border-[#F7F8F5] shadow-md">
                      {initials}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetRef = photoModalField === 'coverPhoto' ? coverInputRef : photoInputRef;
                    setPhotoModalField(null);
                    targetRef.current?.click();
                  }}
                  className="w-full py-2.5 px-4 rounded-2xl bg-[#387E89] hover:bg-[#2D6D76] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <ImagePlus className="h-4 w-4" />
                  {form[photoModalField] ? 'Update Photo' : 'Add Photo'}
                </button>

                {form[photoModalField] && (
                  <button
                    type="button"
                    disabled={removingPhoto}
                    onClick={() => handlePhotoRemove(photoModalField)}
                    className="w-full py-2.5 px-4 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    {removingPhoto ? 'Removing…' : 'Remove Photo'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPhotoModalField(null)}
                  className="w-full py-2 px-4 rounded-2xl text-slate-500 hover:bg-[#F7F8F5] dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function getRoleLabel(role) {
  const labels = { student: 'Student', faculty: 'Faculty', alumni: 'Alumni', admin: 'Admin' };
  return labels[role] || role;
}
