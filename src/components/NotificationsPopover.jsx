import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X, MessageSquare, UserPlus, Heart, Cake, Check, Ban, UserCheck } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { MsgiLoader, useMinimumLoaderTime } from './MsgiLoader.jsx';

export default function NotificationsPopover({ isOpen, onClose, anchorTop = 92, anchorRight = 24, setUnreadCount }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, startLoading, finishLoading] = useMinimumLoaderTime(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'requests' | 'birthdays'
  const [busyIds, setBusyIds] = useState({});
  const [wishInputs, setWishInputs] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    startLoading();
    apiClient
      .get('/api/notifications?limit=50', { cache: false })
      .then((res) => {
        if (!active || !res?.success) return;
        const list = res.notifications || [];
        setNotifications(list);
        setUnreadCount?.(list.filter((n) => !n.read).length);
      })
      .catch(() => {})
      .finally(() => {
        if (active) finishLoading();
      });
    return () => {
      active = false;
    };
  }, [isOpen, setUnreadCount, startLoading, finishLoading]);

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
      }
    } catch {
      // ignore
    }
  };

  const handleClickNotification = async (n) => {
    if (!n.read) {
      try {
        await apiClient.patch(`/api/notifications/${n._id}/read`);
        setNotifications((prev) => prev.map((item) => (item._id === n._id ? { ...item, read: true } : item)));
        setUnreadCount?.((c) => Math.max(0, c - 1));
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
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-100 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/40 flex-shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
              filter === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('requests')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
              filter === 'requests'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
            }`}
          >
            Requests {pendingRequestCount > 0 ? `(${pendingRequestCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setFilter('birthdays')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors inline-flex items-center gap-1 ${
              filter === 'birthdays'
                ? 'bg-gradient-to-r from-[#EC7CA8] to-[#E56997] text-white shadow-sm'
                : 'text-[#B54877] dark:text-pink-300 hover:bg-[#FCE7F3] dark:hover:bg-slate-700'
            }`}
          >
            <Cake className="h-3 w-3" /> Birthdays {birthdayUnreadCount > 0 ? `(${birthdayUnreadCount})` : ''}
          </button>
        </div>

        {/* Scrollable List */}
        <div
          data-lenis-prevent
          className="flex-1 min-h-[220px] overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-700/70"
        >
          {loading ? (
            <MsgiLoader label="Loading notifications…" size="sm" />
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
                  className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                    isBirthday
                      ? 'bg-gradient-to-r from-[#FFF6F9] to-[#FCEBF2] hover:from-[#FFF0F5] hover:to-[#FADCE9] dark:bg-rose-950/20'
                      : `hover:bg-slate-50 dark:hover:bg-slate-700/50 ${!n.read ? 'bg-slate-50/90 dark:bg-slate-900/40' : ''}`
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    isBirthday ? 'bg-white border border-[#F5C6D6] shadow-sm' : 'bg-slate-100 dark:bg-slate-700'
                  }`}>
                    {getIcon(n.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {n.title || 'Notification'}
                      </p>
                      <span className="text-[10px] text-slate-400 flex-shrink-0">{timeAgo(n.createdAt)}</span>
                    </div>
                    {(n.message || n.body) && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {n.message || n.body}
                      </p>
                    )}

                    {/* 3 Action Options directly inside notification modal for connection requests */}
                    {isPendingConn && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'reject', false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-600 text-[11px] font-bold transition-colors disabled:opacity-50"
                        >
                          <Ban className="h-3 w-3" /> Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'accept', false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-[11px] font-bold transition-colors disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleConnectionAction(e, n, 'accept', true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-bold transition-colors disabled:opacity-50"
                        >
                          <UserCheck className="h-3 w-3" /> Connect Back
                        </button>
                      </div>
                    )}

                    {n.actionStatus === 'accepted' && (n.type === 'connection' || n.type === 'connection_request') && (
                      <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          <Check className="h-3 w-3" /> Connected
                        </span>
                        {n.senderId && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate(`/messages?user=${n.senderId}`);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold hover:opacity-90"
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
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
