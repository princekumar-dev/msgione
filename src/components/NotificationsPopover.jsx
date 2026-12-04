import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X, MessageSquare, UserPlus, Heart, Cake, Check, Ban, UserCheck, Gift, Sparkles, Users, ArrowRight, Trash2 } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { MsgiLoader } from './MsgiLoader.jsx';
import MsgiSlidingTabs, { useTabSlideDirection } from './MsgiSlidingTabs.jsx';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

function renderHighlightedMessage(text, isBirthday) {
  if (!text || typeof text !== 'string') return text;
  const match = text.match(
    /^([A-Z][\w.\- ]{1,36}?)(?=\s+(?:wants to|accepted|sent|commented|liked|replied|endorsed|pledged|verified|applied|is celebrating|'s birthday|wished|invited|shared))/
  );
  if (!match) return text;
  const namePart = match[1];
  const rest = text.slice(namePart.length);
  return (
    <>
      <span
        className={
          isBirthday
            ? 'font-extrabold bg-gradient-to-r from-[#C93B76] via-[#E56997] to-[#D97706] bg-clip-text text-transparent'
            : 'font-extrabold bg-gradient-to-r from-[#1E5C65] via-[#387E89] to-[#2C656E] dark:from-[#6EC2CE] dark:to-[#9FE2EB] bg-clip-text text-transparent'
        }
      >
        {namePart}
      </span>
      {rest}
    </>
  );
}

function SwipeableNotificationItem({ children, onDismiss }) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const pointerStartRef = useRef(null);
  const swipedRef = useRef(false);

  const handlePointerDown = (e) => {
    if (dismissing) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button, input, textarea, a, select')) return;

    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      locked: null,
    };
    swipedRef.current = false;
  };

  const handlePointerMove = (e) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId || dismissing) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        pointerStartRef.current = null;
        return;
      }
      start.locked = 'x';
      setDragging(true);
      swipedRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    }

    if (start.locked === 'x') {
      setOffsetX(dx);
    }
  };

  const finishSwipe = (e) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    pointerStartRef.current = null;
    setDragging(false);

    if (Math.abs(offsetX) >= 88) {
      setDismissing(true);
      setOffsetX(offsetX > 0 ? 320 : -320);
      setTimeout(async () => {
        const ok = await onDismiss?.();
        if (ok === false) {
          setDismissing(false);
          setOffsetX(0);
          swipedRef.current = false;
        }
      }, 180);
    } else {
      setOffsetX(0);
      setTimeout(() => {
        swipedRef.current = false;
      }, 0);
    }
  };

  const handleClickCapture = (e) => {
    if (swipedRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl touch-pan-y">
      {Math.abs(offsetX) > 10 && (
        <div
          className="absolute inset-0 rounded-2xl bg-gradient-to-r from-rose-500/90 to-red-500/90 flex items-center justify-between px-4 text-white text-xs font-bold pointer-events-none"
          aria-hidden="true"
        >
          <span className={`inline-flex items-center gap-1.5 transition-opacity ${offsetX > 10 ? 'opacity-100' : 'opacity-0'}`}>
            <Trash2 className="h-4 w-4" />
            Dismiss
          </span>
          <span className={`inline-flex items-center gap-1.5 transition-opacity ${offsetX < -10 ? 'opacity-100' : 'opacity-0'}`}>
            Dismiss
            <Trash2 className="h-4 w-4" />
          </span>
        </div>
      )}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        onClickCapture={handleClickCapture}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          opacity: dismissing ? 0 : Math.max(0.35, 1 - Math.abs(offsetX) / 260),
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
          willChange: dragging || dismissing ? 'transform, opacity' : 'auto',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function NotificationsPopover({ isOpen, onClose, anchorTop = 92, anchorRight = 24, setUnreadCount }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [todayBirthdays, setTodayBirthdays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'requests' | 'birthdays'
  const filterSlideClass = useTabSlideDirection(filter, ['all', 'requests', 'birthdays']);
  const [busyIds, setBusyIds] = useState({});
  const [wishInputs, setWishInputs] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    if (notifications.length === 0 && todayBirthdays.length === 0) {
      setLoading(true);
    }
    (async () => {
      try {
        const [notifResult, bdayResult] = await Promise.allSettled([
          apiClient.get('/api/notifications?limit=50', { cache: false }),
          apiClient.get('/api/birthday/today', { cache: false }),
        ]);
        if (!active) return;

        let nextNotifs = null;
        if (notifResult.status === 'fulfilled' && notifResult.value?.success) {
          nextNotifs = notifResult.value.notifications || [];
          setNotifications(nextNotifs);
          setUnreadCount?.(nextNotifs.filter((n) => !n.read).length);
        }

        if (bdayResult.status === 'fulfilled' && bdayResult.value?.success) {
          const bdays = (bdayResult.value.birthdays || []).filter((b) => !b.isSelf);
          setTodayBirthdays(bdays);
          // If birthday/today just created new birthday notifications on the backend, refresh notifications once
          if (
            bdays.length > 0 &&
            nextNotifs &&
            !nextNotifs.some((n) => n.url?.startsWith('#birthday-friend-'))
          ) {
            const refreshed = await apiClient.get('/api/notifications?limit=50', { cache: false }).catch(() => null);
            if (active && refreshed?.success) {
              const rList = refreshed.notifications || [];
              setNotifications(rList);
              setUnreadCount?.(rList.filter((n) => !n.read).length);
            }
          }
        }
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, setUnreadCount]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMarkAllRead = async () => {
    try {
      const res = await apiClient.patch('/api/notifications/read-all');
      if (res.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        setUnreadCount?.(0);
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      }
    } catch {
      // ignore
    }
  };

  const handleDismissNotification = async (notif) => {
    const notifId = notif?._id;
    if (!notifId) return false;
    const prevList = notifications;
    const nextList = prevList.filter((item) => item._id !== notifId);
    setNotifications(nextList);
    if (!notif.read) {
      setUnreadCount?.((c) => Math.max(0, c - 1));
    }
    try {
      const res = await apiClient.del(`/api/notifications/${notifId}`);
      if (!res?.success) {
        setNotifications(prevList);
        if (!notif.read) setUnreadCount?.((c) => c + 1);
        showToast(res?.error || 'Could not remove notification', 'error');
        return false;
      }
      window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      return true;
    } catch {
      setNotifications(prevList);
      if (!notif.read) setUnreadCount?.((c) => c + 1);
      showToast('Could not remove notification', 'error');
      return false;
    }
  };

  const handleClearAll = async () => {
    if (notifications.length === 0) return;
    const prevList = notifications;
    setNotifications([]);
    setUnreadCount?.(0);
    try {
      const res = await apiClient.del('/api/notifications');
      if (!res?.success) {
        setNotifications(prevList);
        setUnreadCount?.(prevList.filter((item) => !item.read).length);
        showToast(res?.error || 'Could not clear notifications', 'error');
      } else {
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        showToast('Notifications cleared');
      }
    } catch {
      setNotifications(prevList);
      setUnreadCount?.(prevList.filter((item) => !item.read).length);
      showToast('Could not clear notifications', 'error');
    }
  };

  const handleClickNotification = async (n) => {
    if (!n.read) {
      try {
        await apiClient.patch(`/api/notifications/${n._id}/read`);
        setNotifications((prev) => prev.map((item) => (item._id === n._id ? { ...item, read: true } : item)));
        setUnreadCount?.((c) => Math.max(0, c - 1));
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      } catch {
        // ignore
      }
    }
    onClose();
    const targetUrl = n.url || n.link;
    if (targetUrl && targetUrl.startsWith('#birthday-letter')) {
      window.dispatchEvent(new CustomEvent('msgione:openBirthdayLetter', { detail: { notificationId: n._id } }));
      return;
    }
    if (targetUrl && targetUrl.startsWith('#birthday-friend-')) {
      navigate(n.senderId ? `/profile/${n.senderId}` : '/birthday');
      return;
    }
    if (targetUrl) {
      navigate(targetUrl);
    } else if (n.type === 'message') {
      navigate('/messages');
    } else if (n.type === 'connection' || n.type === 'connection_request' || n.type === 'connection_accepted') {
      navigate('/connections');
    } else if (n.type === 'birthday' || n.type === 'birthday_wish') {
      navigate('/birthday');
    } else {
      navigate('/dashboard');
    }
  };

  const handleSendBirthdayWish = async (e, n) => {
    e.stopPropagation();
    if (!n.senderId || busyIds[n._id]) return;
    setBusyIds((prev) => ({ ...prev, [n._id]: true }));
    try {
      const customMsg = (wishInputs[n._id] || '').trim();
      const res = await apiClient.post(`/api/birthday/${n.senderId}/wish`, {
        message: customMsg || undefined,
      });
      if (res.success) {
        setNotifications((prev) =>
          prev.map((item) =>
            item._id === n._id ? { ...item, actionStatus: 'accepted', read: true } : item
          )
        );
        setTodayBirthdays((prev) =>
          prev.map((b) => {
            const uid = typeof b.userId === 'object' ? b.userId?._id : b.userId;
            return String(uid) === String(n.senderId) ? { ...b, isWished: true } : b;
          })
        );
        if (!n.read) setUnreadCount?.((c) => Math.max(0, c - 1));
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        showToast('Birthday wish sent to their notifications & chats! 🎂');
      }
    } catch {
      showToast('Could not send birthday wish', 'error');
    } finally {
      setBusyIds((prev) => ({ ...prev, [n._id]: false }));
    }
  };

  const handleAcknowledgeBirthday = async (e, n) => {
    e.stopPropagation();
    if (busyIds[n._id]) return;
    setBusyIds((prev) => ({ ...prev, [n._id]: true }));
    try {
      const res = await apiClient.post(`/api/birthday/acknowledge/${n._id}`);
      if (res.success) {
        setNotifications((prev) =>
          prev.map((item) =>
            item._id === n._id ? { ...item, actionStatus: 'accepted', read: true } : item
          )
        );
        if (!n.read) setUnreadCount?.((c) => Math.max(0, c - 1));
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        showToast('Birthday wish acknowledged! 💖');
      }
    } catch {
      showToast('Could not acknowledge wish', 'error');
    } finally {
      setBusyIds((prev) => ({ ...prev, [n._id]: false }));
    }
  };

  const handleConnectionAction = async (e, n, action, openChatAfter = false) => {
    e.stopPropagation();
    if (!n.connectionId || busyIds[n._id]) return;

    setBusyIds((prev) => ({ ...prev, [n._id]: true }));
    try {
      const res = await apiClient.post(`/api/connections/connection/${n.connectionId}/respond`, { action });
      if (res.success) {
        const nextStatus = action === 'accept' ? 'accepted' : 'rejected';
        setNotifications((prev) =>
          prev.map((item) =>
            item._id === n._id ? { ...item, actionStatus: nextStatus, read: true } : item
          )
        );
        if (!n.read) {
          setUnreadCount?.((c) => Math.max(0, c - 1));
        }
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        if (action === 'accept') {
          showToast(openChatAfter ? 'Connected back! Opening chat…' : 'Connection approved!');
          if (openChatAfter) {
            onClose();
            navigate(n.senderId ? `/messages?user=${n.senderId}` : '/messages');
          }
        } else {
          showToast('Connection request cancelled');
        }
      } else {
        showToast(res.error || 'Could not update request', 'error');
      }
    } catch (err) {
      showToast(err.data?.error || 'Failed to respond', 'error');
    } finally {
      setBusyIds((prev) => ({ ...prev, [n._id]: false }));
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="h-4 w-4 text-emerald-600" />;
      case 'connection':
      case 'connection_request':
      case 'connection_accepted':
        return <UserPlus className="h-4 w-4 text-blue-600" />;
      case 'birthday':
      case 'birthday_wish':
        return <Cake className="h-4 w-4 text-amber-500" />;
      case 'like':
      case 'comment':
      case 'post':
        return <Heart className="h-4 w-4 text-rose-500" />;
      default:
        return <Bell className="h-4 w-4 text-slate-600" />;
    }
  };

  const timeAgo = (date) => {
    const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (s < 60) return 'Just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingRequestCount = notifications.filter(
    (n) => (n.type === 'connection' || n.type === 'connection_request') && n.actionStatus === 'pending'
  ).length;
  const birthdayUnreadCount = notifications.filter(
    (n) => (n.type === 'birthday' || n.type === 'birthday_wish') && (!n.read || n.actionStatus === 'pending')
  ).length;

  const visibleNotifications =
    filter === 'requests'
      ? notifications.filter((n) => n.type === 'connection' || n.type === 'connection_request')
      : filter === 'birthdays'
      ? notifications.filter((n) => n.type === 'birthday' || n.type === 'birthday_wish')
      : notifications;

  const birthdayLookup = new Map();
  todayBirthdays.forEach((b) => {
    const uid = typeof b.userId === 'object' ? b.userId?._id : b.userId;
    if (uid) birthdayLookup.set(String(uid), b);
  });

  const birthdayWishOrLetterNotifs = visibleNotifications.filter(
    (n) => (n.type === 'birthday' || n.type === 'birthday_wish') && !n.url?.startsWith('#birthday-friend-')
  );
  const birthdayFriendNotifs = visibleNotifications.filter(
    (n) => (n.type === 'birthday' || n.type === 'birthday_wish') && n.url?.startsWith('#birthday-friend-')
  );
  const connectedBirthdayNotifs = birthdayFriendNotifs.filter(
    (n) => birthdayLookup.get(String(n.senderId))?.isConnected
  );
  const communityBirthdayNotifs = birthdayFriendNotifs.filter(
    (n) => !birthdayLookup.get(String(n.senderId))?.isConnected
  );

  const handleSendDirectBirthdayWish = async (e, b) => {
    e.stopPropagation();
    const uid = typeof b.userId === 'object' ? b.userId?._id : b.userId;
    const key = `direct-${uid}`;
    if (!uid || busyIds[key]) return;
    setBusyIds((prev) => ({ ...prev, [key]: true }));
    try {
      const customMsg = (wishInputs[key] || '').trim();
      const res = await apiClient.post(`/api/birthday/${uid}/wish`, {
        message: customMsg || undefined,
      });
      if (res.success) {
        setTodayBirthdays((prev) =>
          prev.map((item) => {
            const xUid = typeof item.userId === 'object' ? item.userId?._id : item.userId;
            return String(xUid) === String(uid) ? { ...item, isWished: true } : item;
          })
        );
        setNotifications((prev) =>
          prev.map((item) =>
            String(item.senderId) === String(uid) && item.url?.startsWith('#birthday-friend-')
              ? { ...item, actionStatus: 'accepted', read: true }
              : item
          )
        );
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        showToast('Birthday wish sent to their notifications & chats! 🎂');
      }
    } catch {
      showToast('Could not send birthday wish', 'error');
    } finally {
      setBusyIds((prev) => ({ ...prev, [key]: false }));
    }
  };

  const renderBirthdayPersonCard = (n, fallbackBday = null) => {
    const uid = n ? String(n.senderId || '') : String(typeof fallbackBday?.userId === 'object' ? fallbackBday.userId?._id : fallbackBday?.userId || '');
    const b = fallbackBday || birthdayLookup.get(uid);
    const name =
      (typeof b?.userId === 'object' ? b.userId?.name : b?.userName) ||
      n?.title?.replace(/^🎂\s*It's\s*/i, '').replace(/'s Birthday Today!$/i, '') ||
      'Campus Member';
    const role = typeof b?.userId === 'object' ? b.userId?.role : b?.userRole;
    const photo = typeof b?.userId === 'object' ? b.userId?.profilePhoto : b?.userPhoto;
    const dept = typeof b?.userId === 'object' ? b.userId?.department : '';
    const batch = typeof b?.userId === 'object' ? b.userId?.batch : '';
    const isWished = n ? n.actionStatus === 'accepted' : !!b?.isWished;
    const inputKey = n ? n._id : `direct-${uid}`;
    const isBusy = !!busyIds[inputKey];

    return (
      <div
        key={inputKey}
        onClick={() => {
          if (n) {
            handleClickNotification(n);
          } else if (uid) {
            onClose();
            navigate(`/profile/${uid}`);
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (n) handleClickNotification(n);
            else if (uid) {
              onClose();
              navigate(`/profile/${uid}`);
            }
          }
        }}
        className="rounded-xl bg-white/90 dark:bg-slate-800/90 border border-[#F5D0DF] dark:border-rose-800/50 p-3 shadow-sm hover:border-[#EC7CA8] transition-all cursor-pointer space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative p-0.5 rounded-full bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F1A78C] flex-shrink-0">
              {photo ? (
                <img src={photo} alt={name} className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-slate-900" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#5E233C] text-white text-xs font-bold flex items-center justify-center border-2 border-white dark:border-slate-900">
                  {(name || 'U')[0].toUpperCase()}
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 border border-white flex items-center justify-center text-[9px]">
                🎂
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-bold text-[#4A2535] dark:text-white truncate">{name}</p>
                {role && (
                  <span className={`text-[9px] font-bold border px-1.5 py-0.5 rounded-full ${getRoleColor(role)}`}>
                    {getRoleLabel(role)}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[#9D5B78] dark:text-slate-400 truncate mt-0.5">
                {[dept, batch].filter(Boolean).join(' · ') || 'MSEC Campus Network'}
              </p>
            </div>
          </div>
          {n && !n.read && <span className="w-2 h-2 rounded-full bg-[#E56997] flex-shrink-0" />}
        </div>

        <div onClick={(e) => e.stopPropagation()}>
          {isWished ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                <Check className="h-3 w-3" /> Wish Sent to Notifications &amp; Chat
              </span>
              {uid && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/profile/${uid}`);
                  }}
                  className="text-[10px] font-bold text-[#B54877] hover:underline"
                >
                  Profile →
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={wishInputs[inputKey] || ''}
                onChange={(e) => setWishInputs((prev) => ({ ...prev, [inputKey]: e.target.value }))}
                placeholder="Write a birthday wish..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#FFF9FB] dark:bg-slate-900 border border-[#F4C7D8] dark:border-rose-800/60 text-[11px] text-[#5E233C] dark:text-white placeholder:text-[#B57B95] focus:outline-none focus:ring-1 focus:ring-[#EC7CA8]"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={(e) => (n ? handleSendBirthdayWish(e, n) : handleSendDirectBirthdayWish(e, b))}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#EC7CA8] via-[#E56997] to-[#D95B8A] text-white text-[11px] font-bold shadow-sm hover:brightness-105 disabled:opacity-50 flex-shrink-0"
              >
                {isBusy ? 'Sending…' : 'Send Wish 🎂'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/20 sm:bg-transparent" onClick={onClose}>
      <div
        data-notifications-popover
        style={{
          top: `${Math.min(anchorTop, 80)}px`,
          right: typeof window !== 'undefined' && window.innerWidth >= 640 ? `${anchorRight}px` : '12px',
          left: typeof window !== 'undefined' && window.innerWidth >= 640 ? 'auto' : '12px',
          maxHeight: `calc(100vh - ${Math.min(anchorTop, 80) + 20}px)`,
        }}
        className="fixed sm:w-[420px] flex flex-col bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/90 dark:border-slate-700 shadow-2xl overflow-hidden animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-slate-900 dark:text-white" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Notifications</h3>
            {unreadCount > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                title="Clear all notifications"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/40 flex-shrink-0">
          <MsgiSlidingTabs
            activeKey={filter}
            onChange={setFilter}
            containerClassName="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700"
            buttonClassName="w-full py-1.5 px-2 text-[11px] font-bold"
            inactiveTextClassName="text-slate-600 dark:text-slate-300 hover:text-[#387E89]"
            pillClassName={
              filter === 'birthdays'
                ? 'bg-gradient-to-r from-[#EC7CA8] to-[#E56997] shadow-sm'
                : 'bg-gradient-to-r from-[#387E89] to-[#2C656E] shadow-sm'
            }
            tabs={[
              { id: 'all', content: `All (${notifications.length})` },
              { id: 'requests', content: `Requests${pendingRequestCount > 0 ? ` (${pendingRequestCount})` : ''}` },
              {
                id: 'birthdays',
                content: (
                  <>
                    <Cake className="h-3 w-3" /> Birthdays{' '}
                    {birthdayUnreadCount > 0 ? `(${birthdayUnreadCount})` : todayBirthdays.length > 0 ? `(${todayBirthdays.length})` : ''}
                  </>
                ),
              },
            ]}
          />
        </div>

        {/* Scrollable List */}
        <div
          data-lenis-prevent
          className={`flex-1 h-[min(58dvh,440px)] overflow-y-auto overflow-x-hidden overscroll-contain ${
            filter === 'birthdays'
              ? 'bg-gradient-to-b from-[#FFFDFD] via-[#FFF8FA] to-[#FDF2F6] dark:from-slate-900 dark:to-slate-900'
              : ''
          }`}
        >
          <div key={filter} className={`p-3 will-change-transform ${filter === 'birthdays' ? 'space-y-3.5' : 'space-y-2.5'} ${filterSlideClass}`}>
          {loading ? (
            <MsgiLoader label="Loading notifications…" size="sm" />
          ) : filter === 'birthdays' ? (
            <>
              {/* Pearl Gradient Birthdays Page Header */}
              <div className="relative overflow-hidden rounded-2xl border border-[#F5C6D6] dark:border-rose-800/60 bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE] dark:from-rose-950/50 dark:via-slate-900 dark:to-pink-950/40 p-3.5 shadow-sm">
                <div className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full bg-[#F9A8D4]/25 blur-xl" />
                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#EC7CA8] via-[#F472B6] to-[#F1A78C] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                      <Gift className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black tracking-tight text-[#5E233C] dark:text-white">
                        Today&apos;s Birthdays &amp; Wishes
                      </h4>
                      <p className="text-[10px] text-[#9D5B78] dark:text-rose-200/80 truncate">
                        {todayBirthdays.length > 0 || birthdayFriendNotifs.length > 0
                          ? `Celebrate ${Math.max(todayBirthdays.length, birthdayFriendNotifs.length)} MSEC member${Math.max(todayBirthdays.length, birthdayFriendNotifs.length) === 1 ? '' : 's'} today`
                          : 'Campus birthday celebrations & warm wishes'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate('/birthday');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-[#F4C7D8] dark:border-rose-800/60 text-[#B54877] dark:text-pink-300 text-[10px] font-bold shadow-sm hover:bg-white transition-colors flex-shrink-0"
                  >
                    Full Page <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {birthdayWishOrLetterNotifs.length === 0 &&
              birthdayFriendNotifs.length === 0 &&
              todayBirthdays.length === 0 ? (
                <div className="rounded-2xl border border-[#F5C6D6] dark:border-rose-800/50 bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE] dark:from-slate-800 dark:to-slate-900 p-8 text-center">
                  <div className="w-11 h-11 rounded-full bg-white/90 border border-[#F4C7D8] flex items-center justify-center mx-auto mb-2.5 shadow-sm">
                    <Cake className="h-5 w-5 text-[#E56997]" />
                  </div>
                  <p className="text-xs font-bold text-[#5E233C] dark:text-white">No birthdays or wishes today</p>
                  <p className="text-[11px] text-[#9D5B78] dark:text-slate-400 mt-0.5">
                    Campus birthdays and wishes you receive will appear here.
                  </p>
                </div>
              ) : (
                <>
                  {/* Section 1: Birthday Wishes & MSGI ONE Letter */}
                  {birthdayWishOrLetterNotifs.length > 0 && (
                    <div className="rounded-2xl border border-[#F4C7D8] dark:border-rose-800/50 bg-gradient-to-br from-[#FFFDFD] via-[#FFF5F8] to-[#FCEBF2] dark:from-rose-950/30 dark:to-slate-900 p-3 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#9D4E6D] dark:text-pink-300">
                          <Sparkles className="h-3.5 w-3.5 text-[#E56997]" /> Wishes &amp; Letters
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#F4C7D8] text-[10px] font-bold text-[#B54877]">
                          {birthdayWishOrLetterNotifs.length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {birthdayWishOrLetterNotifs.map((n) => {
                          const isBirthdayLetter = n.url?.startsWith('#birthday-letter');
                          const isBusy = !!busyIds[n._id];
                          return (
                            <div
                              key={n._id}
                              onClick={() => handleClickNotification(n)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleClickNotification(n);
                                }
                              }}
                              className="rounded-xl bg-white/90 dark:bg-slate-800/90 border border-[#F5D0DF] dark:border-rose-800/50 p-3 shadow-sm hover:border-[#EC7CA8] transition-all cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#4A2535] dark:text-white leading-snug">
                                    {n.title || 'Birthday Wish'}
                                  </p>
                                  {(n.message || n.body) && (
                                    <p className="text-[11px] text-[#7A2E4D] dark:text-slate-300 mt-0.5 leading-relaxed">
                                      {n.message || n.body}
                                    </p>
                                  )}
                                </div>
                                <span className="text-[10px] text-[#9D5B78] flex-shrink-0">{timeAgo(n.createdAt)}</span>
                              </div>
                              {isBirthdayLetter ? (
                                <div className="mt-2">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF6F9] border border-[#F4C7D8] text-[#B54877] text-[10px] font-bold">
                                    <Cake className="h-3 w-3" /> Open Birthday Letter
                                  </span>
                                </div>
                              ) : (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  {n.actionStatus === 'accepted' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      <Check className="h-3 w-3" /> Acknowledged
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={(e) => handleAcknowledgeBirthday(e, n)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#EC7CA8] to-[#E56997] text-white text-[11px] font-bold hover:brightness-105 disabled:opacity-50"
                                    >
                                      <Heart className="h-3 w-3" /> Acknowledge
                                    </button>
                                  )}
                                  {n.senderId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        navigate(`/messages?user=${n.senderId}`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFF9FB] border border-[#F4C7D8] text-[#7A2E4D] text-[11px] font-bold hover:bg-[#FFF0F5]"
                                    >
                                      <MessageSquare className="h-3 w-3" /> View in Chat
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Section 2A: Connected Network Birthdays */}
                  {(connectedBirthdayNotifs.length > 0 ||
                    (birthdayFriendNotifs.length === 0 && todayBirthdays.some((b) => b.isConnected))) && (
                    <div className="rounded-2xl border border-[#F4C7D8] dark:border-rose-800/50 bg-gradient-to-br from-[#FFFDFD] via-[#FFF5F8] to-[#FCEBF2] dark:from-rose-950/30 dark:to-slate-900 p-3 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#9D4E6D] dark:text-pink-300">
                          <Users className="h-3.5 w-3.5 text-[#E56997]" /> Connected Network
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#F4C7D8] text-[10px] font-bold text-[#B54877]">
                          {connectedBirthdayNotifs.length || todayBirthdays.filter((b) => b.isConnected).length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {connectedBirthdayNotifs.length > 0
                          ? connectedBirthdayNotifs.map((n) => renderBirthdayPersonCard(n))
                          : todayBirthdays
                              .filter((b) => b.isConnected)
                              .map((b) => renderBirthdayPersonCard(null, b))}
                      </div>
                    </div>
                  )}

                  {/* Section 2B: Campus Community Birthdays */}
                  {(communityBirthdayNotifs.length > 0 ||
                    (birthdayFriendNotifs.length === 0 && todayBirthdays.some((b) => !b.isConnected))) && (
                    <div className="rounded-2xl border border-[#F4C7D8] dark:border-rose-800/50 bg-gradient-to-br from-[#FFFDFD] via-[#FFF6F9] to-[#FCE4EE] dark:from-rose-950/30 dark:to-slate-900 p-3 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#9D4E6D] dark:text-pink-300">
                          <Cake className="h-3.5 w-3.5 text-[#E56997]" /> Campus Community
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#F4C7D8] text-[10px] font-bold text-[#B54877]">
                          {communityBirthdayNotifs.length || todayBirthdays.filter((b) => !b.isConnected).length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {communityBirthdayNotifs.length > 0
                          ? communityBirthdayNotifs.map((n) => renderBirthdayPersonCard(n))
                          : todayBirthdays
                              .filter((b) => !b.isConnected)
                              .map((b) => renderBirthdayPersonCard(null, b))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          ) : visibleNotifications.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center mx-auto mb-2.5">
                <Bell className="h-5 w-5 text-slate-400" />
              </div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">You&apos;re all caught up</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                New messages, connection requests, and birthday wishes will appear here.
              </p>
            </div>
          ) : (
            visibleNotifications.map((n) => {
              const isPendingConn =
                (n.type === 'connection' || n.type === 'connection_request') &&
                n.connectionId &&
                n.actionStatus === 'pending';
              const isBirthday = n.type === 'birthday' || n.type === 'birthday_wish';
              const isBirthdayLetter = isBirthday && n.url?.startsWith('#birthday-letter');
              const isFriendBirthday = isBirthday && n.url?.startsWith('#birthday-friend-');
              const isReceivedWish = isBirthday && !isBirthdayLetter && !isFriendBirthday;
              const isBusy = !!busyIds[n._id];

              return (
                <SwipeableNotificationItem
                  key={n._id}
                  onDismiss={() => handleDismissNotification(n)}
                >
                <div
                  onClick={() => handleClickNotification(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClickNotification(n);
                    }
                  }}
                  className={`group relative w-full flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    isBirthday
                      ? 'border-[#F5C6D6] bg-gradient-to-br from-[#FFF9FB] via-[#FFF3F7] to-[#FCEBF2] hover:border-[#EC7CA8] dark:bg-rose-950/20 shadow-sm'
                      : `border-slate-100 dark:border-slate-700/70 hover:bg-slate-50 dark:hover:bg-slate-700/50 ${!n.read ? 'bg-slate-50/90 dark:bg-slate-900/40' : 'bg-white dark:bg-slate-800'}`
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDismissNotification(n);
                    }}
                    aria-label="Remove notification"
                    title="Dismiss"
                    className="hidden sm:flex opacity-0 group-hover:opacity-100 absolute top-2 right-2 w-5 h-5 rounded-full items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-all"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    isBirthday ? 'bg-white border border-[#F5C6D6] shadow-sm' : 'bg-slate-100 dark:bg-slate-700'
                  }`}>
                    {getIcon(n.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs font-bold leading-snug ${
                          isBirthday
                            ? 'bg-gradient-to-r from-[#A83264] via-[#D94E86] to-[#EC7CA8] bg-clip-text text-transparent'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {n.title || 'Notification'}
                      </p>
                      <span className="text-[10px] text-slate-400 flex-shrink-0">{timeAgo(n.createdAt)}</span>
                    </div>
                    {(n.message || n.body) && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {renderHighlightedMessage(n.message || n.body, isBirthday)}
                      </p>
                    )}

                    {/* Clean single-row connection actions */}
                    {isPendingConn && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'accept', false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#387E89] to-[#2C656E] text-white text-[11px] font-bold shadow-sm hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'accept', true)}
                          title="Approve and open chat"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#387E89]/10 text-[#2C656E] dark:text-[#7AD3DF] border border-[#387E89]/25 hover:bg-[#387E89]/15 text-[11px] font-bold active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          <UserCheck className="h-3 w-3" /> Accept &amp; Chat
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'reject', false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 text-[11px] font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          <Ban className="h-3 w-3" /> Decline
                        </button>
                      </div>
                    )}

                    {n.actionStatus === 'accepted' && (n.type === 'connection' || n.type === 'connection_request') && (
                      <div className="mt-2.5 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[11px] font-bold">
                          <Check className="h-3 w-3" /> Connected
                        </span>
                        {n.senderId && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate(`/messages?user=${n.senderId}`);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#387E89] to-[#2C656E] text-white text-[11px] font-bold shadow-sm hover:brightness-105 active:scale-[0.98] transition-all"
                          >
                            <MessageSquare className="h-3 w-3" /> Message
                          </button>
                        )}
                      </div>
                    )}

                    {n.actionStatus === 'rejected' && (n.type === 'connection' || n.type === 'connection_request') && (
                      <span className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">
                        Cancelled
                      </span>
                    )}

                    {/* MSGI ONE Pearly Pink Letter Card Action */}
                    {isBirthdayLetter && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#F4C7D8] text-[#B54877] text-[10px] font-bold shadow-sm">
                          <Cake className="h-3 w-3" /> Open Birthday Letter
                        </span>
                      </div>
                    )}

                    {/* Friend's Birthday Reminder: Send Wish directly (notifies + sends to chat) */}
                    {isFriendBirthday && (
                      <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                        {n.actionStatus === 'accepted' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#F4C7D8] text-[#B54877] text-[10px] font-bold">
                            <Check className="h-3 w-3" /> Wish Sent to Notifications &amp; Chat
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={wishInputs[n._id] || ''}
                              onChange={(e) => setWishInputs((prev) => ({ ...prev, [n._id]: e.target.value }))}
                              placeholder="Write a birthday wish..."
                              className="flex-1 min-w-0 px-2.5 py-1 rounded-xl bg-white border border-[#F4C7D8] text-[11px] text-[#5E233C] placeholder:text-[#B57B95] focus:outline-none focus:ring-1 focus:ring-[#EC7CA8]"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => handleSendBirthdayWish(e, n)}
                              className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#EC7CA8] to-[#E56997] text-white text-[11px] font-bold hover:brightness-105 disabled:opacity-50 flex-shrink-0"
                            >
                              Send Wish 🎂
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Received Birthday Wish: Acknowledge + View in Chat */}
                    {isReceivedWish && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {n.actionStatus === 'accepted' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#F4C7D8] text-[#B54877] text-[10px] font-bold">
                            <Check className="h-3 w-3" /> Acknowledged
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => handleAcknowledgeBirthday(e, n)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#EC7CA8] to-[#E56997] text-white text-[11px] font-bold hover:brightness-105 disabled:opacity-50"
                          >
                            <Heart className="h-3 w-3" /> Acknowledge
                          </button>
                        )}
                        {n.senderId && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate(`/messages?user=${n.senderId}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#F4C7D8] text-[#7A2E4D] text-[11px] font-bold hover:bg-[#FFF0F5]"
                          >
                            <MessageSquare className="h-3 w-3" /> View in Chat
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0 mt-2" />}
                </div>
                </SwipeableNotificationItem>
              );
            })
          )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
