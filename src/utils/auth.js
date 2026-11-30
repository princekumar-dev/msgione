const TOKEN_KEY = 'msgione_token';
const USER_KEY = 'msgione_user';

export function setAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event('authStateChanged'));
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function getAuthOrNull() {
  const token = getToken();
  const user = getUser();
  if (!token || !user) return null;
  return { token, ...user, isAuthenticated: true };
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event('authStateChanged'));
}

export function getDashboardPath(role) {
  switch (role) {
    case 'admin': return '/admin';
    case 'faculty': return '/dashboard?view=faculty';
    case 'alumni': return '/dashboard?view=alumni';
    case 'student':
    default: return '/dashboard?view=student';
  }
}

export function getRoleLabel(role) {
  const labels = {
    student: 'Student',
    faculty: 'Faculty',
    alumni: 'Alumni',
    admin: 'Administrator',
  };
  return labels[role] || role;
}

export function getRoleColor(role) {
  const colors = {
    student: 'bg-blue-50 text-blue-700 border-blue-100',
    faculty: 'bg-violet-50 text-violet-700 border-violet-100',
    alumni: 'bg-gold-50 text-gold-700 border-gold-100',
    admin: 'bg-slate-50 text-slate-700 border-slate-100',
  };
  return colors[role] || colors.student;
}

export function getRoleIcon(role) {
  const icons = {
    student: '🎓',
    faculty: '👨‍🏫',
    alumni: '🎓',
    admin: '🛡️',
  };
  return icons[role] || '👤';
}

export function isBirthdayToday(dateOfBirth) {
  if (!dateOfBirth) return false;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  return dob.getMonth() === now.getMonth() && dob.getDate() === now.getDate();
}

export function getRoleTheme(role) {
  const themes = {
    student: {
      banner: 'bg-slate-900',
      accentText: 'text-sky-700',
      ring: 'ring-sky-400',
      pill: 'bg-sky-50 text-sky-700 border-sky-200',
      portalName: 'Student Hub',
    },
    faculty: {
      banner: 'royal-gradient',
      accentText: 'text-violet-700',
      ring: 'ring-violet-400',
      pill: 'bg-violet-50 text-violet-700 border-violet-200',
      portalName: 'Faculty Portal',
    },
    alumni: {
      banner: 'brand-gold-gradient',
      accentText: 'text-amber-700',
      ring: 'ring-amber-400',
      pill: 'bg-amber-50 text-amber-800 border-amber-200',
      portalName: 'Alumni Network',
    },
    admin: {
      banner: 'bg-slate-800',
      accentText: 'text-slate-700',
      ring: 'ring-slate-400',
      pill: 'bg-slate-100 text-slate-700 border-slate-200',
      portalName: 'Admin Console',
    },
  };
  return themes[role] || themes.student;
}
