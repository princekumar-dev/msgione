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
    student: 'bg-[#387E89]/10 text-[#387E89] border-[#387E89]/25',
    faculty: 'bg-[#66C7C0]/18 text-[#245A62] border-[#66C7C0]/40',
    alumni: 'bg-[#F1A78C]/22 text-[#8A4632] border-[#F1A78C]/45',
    admin: 'bg-[#26363A]/8 text-[#26363A] border-[#E5EAE7]',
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
      banner: 'bg-[#387E89]',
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
