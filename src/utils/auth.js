const TOKEN_KEY = 'msgione_token';
const USER_KEY = 'msgione_user';

function clearClientSessionCaches() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith('msgione_community_swr_')) {
          sessionStorage.removeItem(key);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function setAuth(token, user) {
  clearClientSessionCaches();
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
  clearClientSessionCaches();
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
    student: 'bg-gradient-to-r from-[#EFF6FF] to-[#E2EEFF] text-[#1E40AF] border-[#BFDBFE] shadow-[0_1px_2px_rgba(37,99,235,0.08)] dark:from-blue-950/40 dark:to-blue-900/25 dark:text-blue-300 dark:border-blue-800/60',
    faculty: 'bg-gradient-to-r from-[#EBF9F7] to-[#DFF5F2] text-[#1F5E5B] border-[#BBE6E0] shadow-[0_1px_2px_rgba(72,176,168,0.1)] dark:from-[#48B0A8]/25 dark:to-[#48B0A8]/15 dark:text-[#7CE0D6] dark:border-[#48B0A8]/40',
    alumni: 'bg-gradient-to-r from-[#FFF4EF] to-[#FCE9E1] text-[#8E4731] border-[#F4CBB9] shadow-[0_1px_2px_rgba(232,139,107,0.1)] dark:from-[#E88B6B]/25 dark:to-[#E88B6B]/15 dark:text-[#F7B9A3] dark:border-[#E88B6B]/40',
    admin: 'bg-gradient-to-r from-[#F4F6F6] to-[#EAEFEF] text-[#26363A] border-[#D7DFE0] shadow-[0_1px_2px_rgba(38,54,58,0.06)] dark:from-slate-800 dark:to-slate-700 dark:text-slate-200 dark:border-slate-600',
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
      banner: 'bg-[#387E89]',
      accentText: 'text-[#387E89]',
      ring: 'ring-[#387E89]/40',
      pill: 'bg-[#387E89]/10 text-[#387E89] border-[#387E89]/25',
      portalName: 'Student Hub',
    },
    faculty: {
      banner: 'bg-[#2D6D76]',
      accentText: 'text-[#245A62]',
      ring: 'ring-[#66C7C0]/50',
      pill: 'bg-[#66C7C0]/18 text-[#245A62] border-[#66C7C0]/40',
      portalName: 'Faculty Portal',
    },
    alumni: {
      banner: 'bg-[#8A4632]',
      accentText: 'text-[#8A4632]',
      ring: 'ring-[#F1A78C]/50',
      pill: 'bg-[#F1A78C]/22 text-[#8A4632] border-[#F1A78C]/45',
      portalName: 'Alumni Network',
    },
    admin: {
      banner: 'bg-[#26363A]',
      accentText: 'text-[#26363A]',
      ring: 'ring-[#26363A]/30',
      pill: 'bg-[#26363A]/8 text-[#26363A] border-[#E5EAE7]',
      portalName: 'Admin Console',
    },
  };
  return themes[role] || themes.student;
}
