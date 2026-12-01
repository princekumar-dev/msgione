import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { LogOut, User as UserIcon, Bookmark, Settings as SettingsIcon, ChevronRight } from 'lucide-react';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

export default function AccountSettingsPopover({
  isOpen,
  onClose,
  anchorTop = 84,
  anchorRight = 24,
  currentUser,
  user,
  roleLabel: propRoleLabel,
  initials: propInitials,
  onLogout,
}) {
  const navigate = useNavigate();
  const [savedCount, setSavedCount] = useState(0);

  const activeUser = currentUser || user;
  const activeUserId = activeUser?.id || activeUser?._id || 'guest';

  useEffect(() => {
    if (!isOpen) return;
    try {
      const list = JSON.parse(localStorage.getItem(`msgione_saved_items_${activeUserId}`) || '[]');
      setSavedCount(Array.isArray(list) ? list.length : 0);
    } catch {
      setSavedCount(0);
    }
  }, [isOpen, activeUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = activeUser?.name || activeUser?.email || 'Campus Member';
  const roleLabel = propRoleLabel || getRoleLabel(activeUser?.role || 'student');
  const initials =
    propInitials ||
    displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100]" onClick={onClose}>
      <div
        style={{ top: `${Math.min(anchorTop, 80)}px`, right: `${anchorRight}px` }}
        className="fixed w-[216px] bg-white dark:bg-slate-900 rounded-2xl border border-[#E5EAE7] dark:border-slate-700 shadow-xl p-1.5 animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Navigation Items */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => go('/profile/self')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <UserIcon className="h-3.5 w-3.5 text-[#387E89]" />
              View Profile
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => go('/saved')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <Bookmark className="h-3.5 w-3.5 text-[#387E89]" />
              Saved Posts
            </span>
            <span className="flex items-center gap-1">
              {savedCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#387E89]/10 text-[#387E89]">
                  {savedCount}
                </span>
              )}
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => go('/settings')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <SettingsIcon className="h-3.5 w-3.5 text-[#387E89]" />
              Account Settings
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>

        {/* Sign Out */}
        <div className="mt-1.5 pt-1.5 border-t border-[#E5EAE7] dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout?.();
              navigate('/login');
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
