import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  Paperclip,
  Smile,
  ChevronLeft,
  Search as SearchIcon,
  MessageSquarePlus,
  CheckCheck,
  X,
  Users,
  ExternalLink,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

const EMOJIS = ['👍', '❤️', '🎉', '🙌', '💡', '😂', '🔥', '🎓', '👏', '🚀', '🌟', '✨'];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function Messages({ user }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const targetUserId = searchParams.get('user');
  const currentUserId = user?.id || user?._id;
  const [conversations, setConversations] = useState([]);
  const [connections, setConnections] = useState([]);
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [showNewChat, setShowNewChat] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([]);
  const [input, setInput] = useState('');
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const [convRes, connRes, dirRes] = await Promise.allSettled([
        apiClient.get('/api/messages/conversations', { cache: false }),
        apiClient.get('/api/connections/my', { cache: false }),
        apiClient.get('/api/users/search?limit=15', { cache: false }),
      ]);
      if (convRes.status === 'fulfilled' && convRes.value?.success) {
        const list = convRes.value.conversations || [];
        setConversations(list);
        if (id && id !== 'messages') {
          setActiveConvId(id);
        } else if (targetUserId) {
          const existing = list.find((c) =>
            !c.isGroup && c.partners?.some((p) => String(p._id) === String(targetUserId))
          );
          if (existing) {
            setActiveConvId(existing._id);
          } else {
            apiClient
              .post('/api/messages/conversation', { partnerId: targetUserId })
              .then((res) => {
                if (res.success && res.conversation) {
                  setConversations((prev) => [
                    res.conversation,
                    ...prev.filter((c) => c._id !== res.conversation._id),
                  ]);
                  setActiveConvId(res.conversation._id);
                }
              })
              .catch(() => {});
          }
        } else if (list.length > 0 && !activeConvId && window.innerWidth >= 768) {
          setActiveConvId(list[0]._id);
        }
      }
      if (connRes.status === 'fulfilled' && connRes.value?.success) {
        const raw = connRes.value.connections || [];
        const people = raw
          .map((c) => {
            const req = c.requesterId;
            const rec = c.recipientId;
            if (!req || !rec) return null;
            return String(req._id || req) === String(currentUserId) ? rec : req;
          })
          .filter((p) => p && typeof p === 'object');
        setConnections(people);
      }
      if (dirRes.status === 'fulfilled' && dirRes.value?.success) {
        setDirectoryUsers(dirRes.value.users || []);
      }
    } catch (e) {
      console.error('Conversations load error', e);
    } finally {
      setLoading(false);
    }
  }, [id, currentUserId, activeConvId]);

  const loadMessages = useCallback(async (convId, shouldScroll = false) => {
    if (!convId) return;
    try {
      const res = await apiClient.get(`/api/messages/conversation/${convId}/messages`, { cache: false });
      if (res.success) {
        setMessages(res.messages || []);
        setConversations((prev) => {
          const hadUnread = prev.some((c) => c._id === convId && (c.unreadCount || 0) > 0);
          if (!hadUnread) return prev;
          return prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c));
        });
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        if (shouldScroll) scrollToBottom();
      }
    } catch (e) {
      console.error('Messages error', e);
    }
  }, [scrollToBottom]);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    loadMessages(activeConvId, true);
    const iv = setInterval(() => loadMessages(activeConvId, false), 4000);
    return () => clearInterval(iv);
  }, [activeConvId, loadMessages]);

  const startOrOpenChat = async (partnerId) => {
    setShowNewChat(false);
    const existing = conversations.find((c) =>
      c.partners?.some((p) => String(p._id) === String(partnerId))
    );
    if (existing) {
      setActiveConvId(existing._id);
      return;
    }
    try {
      const res = await apiClient.post('/api/messages/conversations', { participantId: partnerId });
      if (res.success && res.conversation) {
        setConversations((prev) => {
          const found = prev.find((c) => c._id === res.conversation._id);
          return found ? prev : [res.conversation, ...prev];
        });
        setActiveConvId(res.conversation._id);
      }
    } catch (e) {
      console.error('Start chat error', e);
    }
  };

  const startGroupChat = async (e) => {
    e.preventDefault();
    if (!groupName.trim() || selectedGroupMembers.length === 0) return;
    try {
      const res = await apiClient.post('/api/messages/conversations', {
        isGroup: true,
        groupName: groupName.trim(),
        participantIds: selectedGroupMembers,
      });
      if (res.success && res.conversation) {
        setConversations((prev) => [res.conversation, ...prev]);
        setActiveConvId(res.conversation._id);
        setGroupName('');
        setSelectedGroupMembers([]);
        setGroupMode(false);
        setShowNewChat(false);
      }
    } catch (err) {
      console.error('Create group error', err);
    }
  };

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) continue;
      try {
        const url = await readFileAsDataUrl(f);
        const type = f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : 'file';
        setMedia((prev) => [...prev, { url, type, fileName: f.name }].slice(0, 4));
      } catch {
        // ignore
      }
    }
  };

  const removeMedia = (idx) => setMedia((prev) => prev.filter((_, i) => i !== idx));

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!activeConvId || sending) return;
    if (!input.trim() && media.length === 0) return;

    setSending(true);
    try {
      const res = await apiClient.post(`/api/messages/conversation/${activeConvId}/send`, {
        text: input.trim(),
        media: media.map((m) => ({ url: m.url, type: m.type, fileName: m.fileName })),
      });
      if (res.success && res.message) {
        setInput('');
        setMedia([]);
        setEmojiPickerOpen(false);
        setMessages((prev) => [...prev, res.message]);
        setConversations((prev) =>
          prev.map((c) =>
            c._id === activeConvId
              ? { ...c, lastMessage: res.message, lastMessageAt: res.message.createdAt }
              : c
          )
        );
        scrollToBottom();
      }
    } catch (e) {
      console.error('Send error', e);
    } finally {
      setSending(false);
    }
  };

  const activeConvObj = conversations.find((c) => c._id === activeConvId) || null;
  const activePartner = activeConvObj?.partners?.[0] || null;

  const formatTime = (date) => {
    if (!date) return '';
    return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getInitials = (name) =>
    (name || 'U')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const filteredConversations = conversations.filter((c) => {
    const p = c.partners?.[0];
    const name = (p?.name || c.groupName || '').toLowerCase();
    const matchesSearch = !searchQuery.trim() || name.includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'all' || p?.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const activeThemeKey = activeConvObj?.isGroup ? 'group' : activePartner?.role || 'student';
  const ROLE_CHAT_THEMES = {
    alumni: {
      header: 'bg-gradient-to-r from-amber-50/80 via-white to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 border-b-amber-200/70',
      canvas: 'bg-amber-50/45 bg-[radial-gradient(#d9770635_1px,transparent_1px)] [background-size:20px_20px] dark:bg-amber-950/15',
      card: 'border-amber-200/80 ring-1 ring-amber-400/20',
      avatar: 'brand-gold-gradient text-white',
    },
    faculty: {
      header: 'bg-gradient-to-r from-indigo-50/80 via-white to-white dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 border-b-indigo-200/70',
      canvas: 'bg-indigo-50/45 bg-[radial-gradient(#4f46e533_1px,transparent_1px)] [background-size:20px_20px] dark:bg-indigo-950/15',
      card: 'border-indigo-200/80 ring-1 ring-indigo-400/20',
      avatar: 'royal-gradient text-amber-300',
    },
    student: {
      header: 'bg-gradient-to-r from-sky-50/80 via-white to-white dark:from-sky-950/30 dark:via-slate-900 dark:to-slate-900 border-b-sky-200/70',
      canvas: 'bg-sky-50/45 bg-[radial-gradient(#0284c733_1px,transparent_1px)] [background-size:20px_20px] dark:bg-sky-950/15',
      card: 'border-sky-200/80 ring-1 ring-sky-400/20',
      avatar: 'bg-gradient-to-br from-sky-600 to-blue-700 text-white',
    },
    admin: {
      header: 'bg-gradient-to-r from-emerald-50/80 via-white to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 border-b-emerald-200/70',
      canvas: 'bg-emerald-50/40 bg-[radial-gradient(#05966933_1px,transparent_1px)] [background-size:20px_20px] dark:bg-emerald-950/15',
      card: 'border-emerald-200/80 ring-1 ring-emerald-400/20',
      avatar: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white',
    },
    group: {
      header: 'bg-gradient-to-r from-violet-50/80 via-white to-white dark:from-violet-950/30 dark:via-slate-900 dark:to-slate-900 border-b-violet-200/70',
      canvas: 'bg-violet-50/40 bg-[radial-gradient(#7c3aed33_1px,transparent_1px)] [background-size:20px_20px] dark:bg-violet-950/15',
      card: 'border-violet-200/80 ring-1 ring-violet-400/20',
      avatar: 'royal-gradient text-amber-300',
    },
  };
  const chatTheme = ROLE_CHAT_THEMES[activeThemeKey] || ROLE_CHAT_THEMES.student;

  const peopleSource = connections.length > 0 ? connections : directoryUsers;
  const unchattedPeople = peopleSource.filter((person) => {
    const hasConv = conversations.some((c) =>
      c.partners?.some((p) => String(p._id) === String(person._id))
    );
    const matchesSearch =
      !searchQuery.trim() || (person.name || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'all' || person.role === roleFilter;
    return !hasConv && matchesSearch && matchesRole;
  });

  return (
    <div className="max-w-7xl mx-auto">
      <div className="glass-panel overflow-hidden flex h-[calc(100dvh-152px)] lg:h-[calc(100vh-136px)] min-h-[460px] shadow-xl">
        {/* Left Sidebar: MSGI ONE Chats & Network */}
        <aside
          className={`${
            activeConvId ? 'hidden md:flex' : 'flex'
          } w-full md:w-80 lg:w-[340px] flex-col border-r border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80`}
        >
          {/* Sidebar Header */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3 bg-gradient-to-b from-white to-slate-50/70 dark:from-slate-900 dark:to-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">Messages</h1>
                {(() => {
                  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
                  return totalUnread > 0 ? (
                    <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white shadow-sm">
                      {totalUnread > 99 ? '99+' : totalUnread}
                    </span>
                  ) : null;
                })()}
              </div>
              <button
                type="button"
                onClick={() => setShowNewChat((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl royal-gradient text-white text-xs font-bold hover:opacity-95 transition-opacity shadow-sm"
                title="Start new chat"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-amber-300" /> New Chat
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats or campus members..."
                className="w-full rounded-xl bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none transition-colors"
              />
            </div>

            {/* Role Filter Pills */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 p-1">
              {[
                { id: 'all', label: 'All' },
                { id: 'student', label: 'Students' },
                { id: 'faculty', label: 'Faculty' },
                { id: 'alumni', label: 'Alumni' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRoleFilter(t.id)}
                  className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    roleFilter === t.id
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* New Chat / Group Channel Picker */}
          {showNewChat && (
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 max-h-72 overflow-y-auto space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setGroupMode(false)}
                    className={`px-2 py-1 rounded-md ${!groupMode ? 'bg-slate-900 text-white' : 'text-slate-500'}`}
                  >
                    Direct Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupMode(true)}
                    className={`px-2 py-1 rounded-md ${groupMode ? 'bg-slate-900 text-white' : 'text-slate-500'}`}
                  >
                    + Group Channel
                  </button>
                </div>
                <button type="button" onClick={() => setShowNewChat(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {groupMode ? (
                <form onSubmit={startGroupChat} className="space-y-2">
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Channel name (e.g. 2025 Placement Prep)..."
                    className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs focus:outline-none"
                  />
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {peopleSource.map((p) => {
                      const checked = selectedGroupMembers.includes(p._id);
                      return (
                        <label
                          key={p._id}
                          className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedGroupMembers((prev) =>
                                checked ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                              )
                            }
                            className="rounded border-slate-300 text-slate-900"
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                          <span className="text-[10px] text-slate-400">({getRoleLabel(p.role)})</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={!groupName.trim() || selectedGroupMembers.length === 0}
                    className="w-full btn-royal text-white py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    Create Group ({selectedGroupMembers.length})
                  </button>
                </form>
              ) : peopleSource.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No people loaded yet.{' '}
                  <Link to="/connections" className="text-slate-900 dark:text-white font-semibold underline">
                    Find people
                  </Link>
                </p>
              ) : (
                <div className="space-y-1">
                  {peopleSource.map((p) => (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => startOrOpenChat(p._id)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-left transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {getInitials(p.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {getRoleLabel(p.role)}{p.department ? ` · ${p.department}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Conversations + Connected People List */}
          <div data-lenis-prevent className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-100/80 dark:divide-slate-800/80">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading chats…</div>
            ) : (
              <>
                {filteredConversations.map((conv) => {
                  const p = conv.partners?.[0];
                  const isActive = conv._id === activeConvId;
                  const lastText =
                    typeof conv.lastMessage === 'object' && conv.lastMessage !== null
                      ? conv.lastMessage.text || '[Media]'
                      : conv.lastMessage || 'Start a conversation';
                  return (
                    <button
                      key={conv._id}
                      type="button"
                      onClick={() => setActiveConvId(conv._id)}
                      className={`relative w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                        isActive
                          ? 'bg-slate-100/90 dark:bg-slate-800'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#0c2342] dark:bg-amber-400" />
                      )}
                      {p?.profilePhoto ? (
                        <img
                          src={p.profilePhoto}
                          alt={p.name}
                          className="w-11 h-11 rounded-full object-cover flex-shrink-0 border border-slate-200"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 ${
                            p?.role === 'alumni'
                              ? 'brand-gold-gradient'
                              : p?.role === 'faculty'
                              ? 'royal-gradient'
                              : 'bg-slate-900'
                          }`}
                        >
                          {getInitials(p?.name || conv.groupName)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {p?.name || conv.groupName || 'Campus Chat'}
                          </p>
                          <span className="text-[10px] text-slate-400 flex-shrink-0">
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className={`text-xs truncate ${(conv.unreadCount || 0) > 0 ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                            {lastText}
                          </p>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {(conv.unreadCount || 0) > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                              </span>
                            )}
                            {p?.role && (
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 ${getRoleColor(p.role)}`}>
                                {getRoleLabel(p.role)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}

                {unchattedPeople.length > 0 && (
                  <div className="pt-2">
                    <p className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Users className="h-3 w-3" /> {connections.length > 0 ? 'Connected — Tap to Chat' : 'Campus Members'}
                    </p>
                    {unchattedPeople.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => startOrOpenChat(p._id)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div
                          className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 ${
                            p.role === 'alumni'
                              ? 'brand-gold-gradient'
                              : p.role === 'faculty'
                              ? 'royal-gradient'
                              : 'bg-slate-900'
                          }`}
                        >
                          {getInitials(p.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {getRoleLabel(p.role)}{p.department ? ` · ${p.department}` : ''}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex-shrink-0">
                          Chat
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {filteredConversations.length === 0 && unchattedPeople.length === 0 && (
                  <div className="p-8 text-center">
                    <p className="text-xs text-slate-500 mb-3">No matching chats or connections.</p>
                    <Link to="/connections" className="btn-royal text-white px-4 py-2 text-xs font-bold inline-block">
                      Connect with People
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Right Pane: Premium MSGI ONE Chat Window */}
        <section className={`${activeConvId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 bg-slate-50/70 dark:bg-slate-950/70`}>
          {activeConvId && (activePartner || activeConvObj?.isGroup) ? (
            <>
              {/* Chat Header */}
              <div className={`flex items-center justify-between gap-2.5 px-3.5 sm:px-5 py-3 border-b dark:border-slate-800 ${chatTheme.header}`}>
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveConvId(null)}
                    className="md:hidden p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
                    aria-label="Back to chats"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  {!activeConvObj?.isGroup && activePartner ? (
                    <Link
                      to={`/profile/${activePartner._id}`}
                      className="flex items-center gap-2.5 sm:gap-3 min-w-0 hover:opacity-85 transition-opacity"
                      title={`View ${activePartner.name}'s profile`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm ${
                          activePartner?.role === 'alumni'
                            ? 'brand-gold-gradient'
                            : activePartner?.role === 'faculty'
                            ? 'royal-gradient'
                            : 'bg-slate-900'
                        }`}
                      >
                        {getInitials(activePartner?.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {activePartner?.name}
                          </h2>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${getRoleColor(activePartner.role)}`}>
                            {getRoleLabel(activePartner.role)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                          {[activePartner?.department, activePartner?.batch].filter(Boolean).join(' · ') || 'MSGI ONE Member'}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full royal-gradient text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm">
                        {getInitials(activeConvObj.groupName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {activeConvObj.groupName}
                          </h2>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-violet-50 text-violet-700 border-violet-200 flex-shrink-0">
                            Group · {(activeConvObj.participants?.length || 1)} members
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                          MSGI ONE Collaboration Channel
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Messages Area */}
              <div
                data-lenis-prevent
                className={`flex-1 overflow-y-auto no-scrollbar overscroll-contain p-4 sm:p-6 space-y-3 transition-colors duration-300 ${chatTheme.canvas}`}
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-3">
                    <div className={`w-full max-w-xs rounded-3xl bg-white/95 dark:bg-slate-900 border shadow-lg p-5 space-y-3 ${chatTheme.card}`}>
                      <div className={`w-12 h-12 mx-auto rounded-2xl font-black text-sm flex items-center justify-center shadow-md ${chatTheme.avatar}`}>
                        {getInitials(activeConvObj?.isGroup ? activeConvObj.groupName : activePartner?.name)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {activeConvObj?.isGroup ? activeConvObj.groupName : activePartner?.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Say hello and start a conversation on MSGI ONE
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {['👋 Hey! Great connecting', '🎓 How is everything going?', '💡 Would love to chat!'].map((ice) => (
                          <button
                            key={ice}
                            type="button"
                            onClick={() => setInput(ice)}
                            className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 hover:text-amber-900 border border-slate-200/70 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                          >
                            {ice}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const isMine = String(m.senderId) === String(currentUserId);
                    return (
                      <div key={m._id || idx} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[78%] sm:max-w-[66%] rounded-2xl px-4 py-2.5 shadow-sm ${
                            isMine
                              ? 'royal-gradient text-white rounded-br-sm shadow-md'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200/80 dark:border-slate-700'
                          }`}
                        >
                          {m.media?.length > 0 && (
                            <div className="space-y-1.5 mb-1.5">
                              {m.media.map((item, mi) =>
                                item.type === 'video' ? (
                                  <video key={mi} src={item.url} controls className="rounded-xl max-h-60 w-full object-cover" />
                                ) : (
                                  <img key={mi} src={item.url} alt="attachment" className="rounded-xl max-h-60 w-full object-cover" />
                                )
                              )}
                            </div>
                          )}
                          {m.text && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>}
                          <div className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${isMine ? 'text-slate-300 dark:text-slate-500' : 'text-slate-400'}`}>
                            <span>{formatTime(m.createdAt)}</span>
                            {isMine && <CheckCheck className="h-3.5 w-3.5 text-amber-400 dark:text-amber-600" />}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Media Preview */}
              {media.length > 0 && (
                <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-2 overflow-x-auto">
                  {media.map((m, i) => (
                    <div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 flex-shrink-0">
                      {m.type === 'video' ? (
                        <video src={m.url} className="w-full h-full object-cover" />
                      ) : (
                        <img src={m.url} alt="preview" className="w-full h-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() => removeMedia(i)}
                        className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={sendMessage}
                className="relative flex items-center gap-2 px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95"
              >
                {emojiPickerOpen && (
                  <div className="absolute bottom-full left-4 mb-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-glass-lg p-2 grid grid-cols-6 gap-1 z-20">
                    {EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setInput((prev) => prev + em);
                          setEmojiPickerOpen(false);
                        }}
                        className="p-1.5 text-lg rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setEmojiPickerOpen((v) => !v)}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Emoji"
                >
                  <Smile className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Attach photo or video"
                >
                  <Paperclip className="h-5 w-5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                />

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Message ${activeConvObj?.isGroup ? activeConvObj.groupName : activePartner?.name}...`}
                  className="flex-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                />

                <button
                  type="submit"
                  disabled={sending || (!input.trim() && media.length === 0)}
                  className="h-10 w-10 rounded-full royal-gradient text-amber-300 shadow-md hover:opacity-95 disabled:bg-slate-200 disabled:bg-none disabled:text-slate-400 disabled:shadow-none flex items-center justify-center transition-all flex-shrink-0"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-2xl royal-gradient text-white flex items-center justify-center mb-4 shadow-lg">
                <MessageSquare className="h-7 w-7 text-amber-300" />
              </div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white mb-1.5">
                MSGI ONE Messaging
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-5 leading-relaxed">
                Connect directly with MSEC students, faculty mentors, and alumni. Select a chat or start a new conversation on the left.
              </p>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                <ShieldCheck className="h-4 w-4 text-amber-500" /> End-to-end campus network
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
