import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  Paperclip,
  Smile,
  ChevronLeft,
  Search as SearchIcon,
  MessageSquarePlus,
  Check,
  CheckCheck,
  X,
  Users,
  ExternalLink,
  ShieldCheck,
  MessageSquare,
  Lock,
  BadgeCheck,
  ChevronDown,
  Pin,
  Pencil,
  Trash2,
  Reply,
  Copy,
  Coins,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { compressImageFile, readFileAsDataUrl } from '../utils/imageCompress.js';
import { getRoleLabel, getRoleColor, getToken } from '../utils/auth.js';
import { ChatListSkeleton } from '../components/MsgiLoader.jsx';
import { ensureUserE2eeKeyPair, encryptText, decryptText, encryptMediaList, decryptMediaList } from '../utils/e2ee.js';
import MsgiSlidingTabs from '../components/MsgiSlidingTabs.jsx';
import { useToast } from '../components/ToastContext.jsx';

const EMOJIS = ['👍', '❤️', '🎉', '🙌', '💡', '😂', '🔥', '🎓', '👏', '🚀', '🌟', '✨'];
const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏'];
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const CHAT_CACHE_PREFIX = 'msgione_chat_cache_v1_';

function readChatCache(userId) {
  if (!userId) return { conversations: [], messagesByConv: {} };
  try {
    const raw = localStorage.getItem(`${CHAT_CACHE_PREFIX}${userId}`);
    if (!raw) return { conversations: [], messagesByConv: {} };
    const parsed = JSON.parse(raw);
    return {
      conversations: Array.isArray(parsed?.conversations) ? parsed.conversations : [],
      messagesByConv: parsed?.messagesByConv && typeof parsed.messagesByConv === 'object' ? parsed.messagesByConv : {},
    };
  } catch {
    return { conversations: [], messagesByConv: {} };
  }
}

function writeChatCache(userId, conversations, messagesByConv) {
  if (!userId) return;
  try {
    const trimmedConvs = (conversations || []).slice(0, 30);
    const trimmedMsgs = {};
    trimmedConvs.slice(0, 15).forEach((conv) => {
      const list = messagesByConv?.[conv._id];
      if (Array.isArray(list) && list.length > 0) {
        trimmedMsgs[conv._id] = list.slice(-25).map((m) => ({
          ...m,
          // Keep media metadata only in localStorage to avoid exceeding storage quota
          media: Array.isArray(m.media)
            ? m.media.map((item) => ({
              ...item,
              url: typeof item.url === 'string' && item.url.startsWith('data:') ? '' : item.url,
            }))
            : [],
        }));
      }
    });
    localStorage.setItem(
      `${CHAT_CACHE_PREFIX}${userId}`,
      JSON.stringify({ conversations: trimmedConvs, messagesByConv: trimmedMsgs })
    );
  } catch {
    // ignore storage quota errors
  }
}

const isRenderableMediaUrl = (url) =>
  typeof url === 'string' && /^(data:|https?:\/\/|blob:|\/)/i.test(url.trim());

function ChatMediaImage({ src, alt, fileName, isMine, onOpen }) {
  const [failed, setFailed] = useState(false);

  if (failed || !isRenderableMediaUrl(src)) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs ${
          isMine
            ? 'bg-white/15 text-white/90 border border-white/20'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
        }`}
      >
        <Paperclip className="h-3.5 w-3.5 flex-shrink-0 opacity-80" />
        <span className="truncate">{fileName || 'Attachment unavailable'}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen?.();
      }}
      className="group relative block w-full overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-zoom-in"
      aria-label={`Open ${fileName || 'attachment'}`}
    >
      <img
        src={src}
        alt={alt || 'attachment'}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="rounded-xl max-h-60 w-full object-cover bg-black/10 transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </button>
  );
}

export default function Messages({ user }) {
  const { showToast } = useToast();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const targetUserId = searchParams.get('user');
  const currentUserId = user?.id || user?._id;
  const initialCache = readChatCache(currentUserId);
  const [conversations, setConversations] = useState(initialCache.conversations);
  const [connections, setConnections] = useState([]);
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessagesConvId, setLoadingMessagesConvId] = useState(null);
  const [hasMoreByConv, setHasMoreByConv] = useState({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const messagesByConvRef = useRef(initialCache.messagesByConv);
  const prefetchedConvsRef = useRef(new Set());
  const decryptedMediaCacheRef = useRef(new Map());
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [brokenAvatars, setBrokenAvatars] = useState({});
  const [typingByConv, setTypingByConv] = useState({});
  const typingTimersRef = useRef({});
  const lastTypingSentRef = useRef(0);
  const stopTypingTimerRef = useRef(null);
  const [activeMsgMenu, setActiveMsgMenu] = useState(null); // { id, mode: 'dropdown' | 'longpress' }
  const [reactionBarPos, setReactionBarPos] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null); // { _id, text }
  const [replyingTo, setReplyingTo] = useState(null); // { messageId, senderName, text }
  const longPressTimerRef = useRef(null);
  const msgRefs = useRef({});
  const [showNewChat, setShowNewChat] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([]);
  const [input, setInput] = useState('');
  const [media, setMedia] = useState([]);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [loading, setLoading] = useState(initialCache.conversations.length === 0);
  const [sending, setSending] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const conversationsRef = useRef([]);
  const activeConvIdRef = useRef(activeConvId);

  useEffect(() => {
    conversationsRef.current = conversations;
    if (currentUserId && conversations.length > 0) {
      writeChatCache(currentUserId, conversations, messagesByConvRef.current);
    }
  }, [conversations, currentUserId]);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  const updateConvMessagesCache = useCallback(
    (convId, nextList) => {
      if (!convId || !Array.isArray(nextList)) return;
      messagesByConvRef.current[convId] = nextList;
      if (currentUserId) {
        writeChatCache(currentUserId, conversationsRef.current, messagesByConvRef.current);
      }
    },
    [currentUserId]
  );

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      const el = messagesContainerRef.current;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
    }, 50);
  }, []);

  const getE2eeOpts = useCallback(
    (convObj) => ({
      localUserId: currentUserId,
      peerPublicKey: !convObj?.isGroup ? convObj?.partners?.[0]?.e2eePublicKey || '' : '',
    }),
    [currentUserId]
  );

  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    ensureUserE2eeKeyPair(currentUserId).then((res) => {
      if (!active || !res?.publicKey) return;
      if (res.isNew || user?.e2eePublicKey !== res.publicKey) {
        apiClient.post('/api/users/e2ee-key', { publicKey: res.publicKey }).catch(() => { });
      }
    });
    return () => {
      active = false;
    };
  }, [currentUserId, user?.e2eePublicKey]);

  const loadDirectory = useCallback(async () => {
    try {
      const [connRes, dirRes] = await Promise.allSettled([
        apiClient.get('/api/connections/my', { cache: false }),
        apiClient.get('/api/users/search?limit=15', { cache: false }),
      ]);
      if (connRes.status === 'fulfilled' && connRes.value?.success) {
        setConnections((connRes.value.connections || []).filter((person) => person && typeof person === 'object'));
      }
      if (dirRes.status === 'fulfilled' && dirRes.value?.success) {
        setDirectoryUsers(dirRes.value.users || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const convRes = await apiClient.get('/api/messages/conversations', { cache: false });
      if (convRes?.success) {
        const rawList = convRes.conversations || [];
        const list = await Promise.all(
          rawList.map(async (conv) => {
            const participants = conv.participants || conv.partners?.map((p) => p._id) || [];
            const e2eeOpts = getE2eeOpts(conv);
            if (typeof conv.lastMessage === 'string') {
              return { ...conv, lastMessage: await decryptText(conv.lastMessage, conv._id, participants, e2eeOpts) };
            }
            if (conv.lastMessage && typeof conv.lastMessage === 'object' && conv.lastMessage.text) {
              return {
                ...conv,
                lastMessage: {
                  ...conv.lastMessage,
                  text: await decryptText(conv.lastMessage.text, conv._id, participants, e2eeOpts),
                },
              };
            }
            return conv;
          })
        );
        setConversations((prev) => {
          const prevById = new Map(prev.map((c) => [c._id, c]));
          const mergedList = list.map((incoming) => {
            const existing = prevById.get(incoming._id);
            const existingTs = existing?.lastMessageAt ? new Date(existing.lastMessageAt).getTime() : 0;
            const incomingTs = incoming?.lastMessageAt ? new Date(incoming.lastMessageAt).getTime() : 0;
            if (existing && existingTs > incomingTs && existing.lastMessage) {
              return {
                ...incoming,
                lastMessage: existing.lastMessage,
                lastMessageAt: existing.lastMessageAt,
              };
            }
            return incoming;
          });
          return mergedList.sort(
            (a, b) => new Date(b.lastMessageAt || b.updatedAt || 0) - new Date(a.lastMessageAt || a.updatedAt || 0)
          );
        });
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
              .post('/api/messages/conversations', { participantId: targetUserId })
              .then((res) => {
                if (res.success && res.conversation) {
                  setConversations((prev) => [
                    res.conversation,
                    ...prev.filter((c) => c._id !== res.conversation._id),
                  ]);
                  setActiveConvId(res.conversation._id);
                } else {
                  showToast(res.error || 'Could not start this conversation.', 'error');
                }
              })
              .catch((error) => showToast(error.data?.error || 'Could not start this conversation.', 'error'));
          }
        } else if (list.length > 0 && !activeConvIdRef.current && window.innerWidth >= 768) {
          setActiveConvId(list[0]._id);
        }
      }
    } catch (e) {
      console.error('Conversations load error', e);
    } finally {
      setLoading(false);
    }
  }, [id, targetUserId, showToast, getE2eeOpts]);

  const loadMessages = useCallback(async (convId, shouldScroll = false, options = {}) => {
    if (!convId) return;
    const { isBackgroundPrefetch = false } = options;
    if (!isBackgroundPrefetch && !messagesByConvRef.current[convId]?.length) {
      setLoadingMessagesConvId(convId);
    }
    try {
      const res = await apiClient.get(`/api/messages/conversation/${convId}/messages?limit=50`, { cache: false });
      if (res.success) {
        const convObj = conversationsRef.current.find((c) => c._id === convId);
        const participants = convObj?.participants || convObj?.partners?.map((p) => p._id) || [currentUserId];
        const e2eeOpts = getE2eeOpts(convObj);
        const decrypted = await Promise.all(
          (res.messages || []).map(async (m) => {
            const msgId = String(m._id || '');
            let resolvedMedia = m.media;
            if (m.media?.length) {
              const cachedMedia = msgId ? decryptedMediaCacheRef.current.get(msgId) : null;
              if (cachedMedia) {
                resolvedMedia = cachedMedia;
              } else {
                resolvedMedia = await decryptMediaList(m.media, convId, participants, e2eeOpts);
                if (msgId && resolvedMedia?.some((item) => item?.url)) {
                  decryptedMediaCacheRef.current.set(msgId, resolvedMedia);
                }
              }
            }
            return {
              ...m,
              text: m.text ? await decryptText(m.text, convId, participants, e2eeOpts) : m.text,
              media: resolvedMedia,
            };
          })
        );

        setHasMoreByConv((prev) => ({ ...prev, [convId]: Boolean(res.hasMore) }));
        const prevCached = messagesByConvRef.current[convId] || [];
        const pendingOptimistic = prevCached.filter((m) => m._optimistic);
        const merged = pendingOptimistic.length > 0 ? [...decrypted, ...pendingOptimistic] : decrypted;
        updateConvMessagesCache(convId, merged);

        if (isBackgroundPrefetch && String(activeConvIdRef.current) !== String(convId)) {
          return;
        }

        let hasNewIncoming = false;
        if (String(activeConvIdRef.current) === String(convId)) {
          setMessages((prev) => {
            const prevLastId = prev[prev.length - 1]?._id;
            const nextLastId = merged[merged.length - 1]?._id;
            if (merged.length > prev.length || (nextLastId && nextLastId !== prevLastId)) {
              hasNewIncoming = true;
            }
            if (
              prev.length === merged.length &&
              prevLastId === nextLastId &&
              prev.every((m, idx) => (m.readBy?.length || 0) === (merged[idx]?.readBy?.length || 0))
            ) {
              return prev;
            }
            return merged;
          });
        }

        const latestMsg = merged[merged.length - 1];
        setConversations((prev) => {
          const target = prev.find((c) => c._id === convId);
          if (!target) return prev;
          const hadUnread = (target.unreadCount || 0) > 0;
          const targetTs = target.lastMessageAt ? new Date(target.lastMessageAt).getTime() : 0;
          const latestTs = latestMsg?.createdAt ? new Date(latestMsg.createdAt).getTime() : 0;
          const needsLastMsgSync = latestMsg && (latestTs > targetTs || (latestTs === targetTs && target.lastMessage?._id !== latestMsg._id));
          if (!hadUnread && !needsLastMsgSync) return prev;
          return prev.map((c) =>
            c._id === convId
              ? {
                ...c,
                unreadCount: 0,
                ...(needsLastMsgSync ? { lastMessage: latestMsg, lastMessageAt: latestMsg.createdAt } : {}),
              }
              : c
          );
        });
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
        if (shouldScroll || hasNewIncoming) scrollToBottom();
      }
    } catch (e) {
      console.error('Messages error', e);
    } finally {
      setLoadingMessagesConvId((prev) => (prev === convId ? null : prev));
    }
  }, [scrollToBottom, currentUserId, getE2eeOpts, updateConvMessagesCache]);

  const loadOlderMessages = useCallback(async () => {
    const convId = activeConvIdRef.current;
    if (!convId || loadingOlder || !hasMoreByConv[convId]) return;
    const currentList = messagesByConvRef.current[convId] || messages;
    const oldest = currentList[0]?.createdAt;
    if (!oldest) return;

    setLoadingOlder(true);
    try {
      const container = messagesContainerRef.current;
      const prevHeight = container?.scrollHeight || 0;
      const res = await apiClient.get(
        `/api/messages/conversation/${convId}/messages?limit=50&before=${encodeURIComponent(oldest)}`,
        { cache: false }
      );
      if (res.success) {
        const convObj = conversationsRef.current.find((c) => c._id === convId);
        const participants = convObj?.participants || convObj?.partners?.map((p) => p._id) || [currentUserId];
        const e2eeOpts = getE2eeOpts(convObj);
        const decryptedOlder = await Promise.all(
          (res.messages || []).map(async (m) => ({
            ...m,
            text: m.text ? await decryptText(m.text, convId, participants, e2eeOpts) : m.text,
            media: m.media?.length ? await decryptMediaList(m.media, convId, participants, e2eeOpts) : m.media,
          }))
        );
        setHasMoreByConv((prev) => ({ ...prev, [convId]: Boolean(res.hasMore) }));
        const existingIds = new Set(currentList.map((m) => String(m._id)));
        const uniqueOlder = decryptedOlder.filter((m) => !existingIds.has(String(m._id)));
        if (uniqueOlder.length > 0) {
          const combined = [...uniqueOlder, ...currentList];
          updateConvMessagesCache(convId, combined);
          if (String(activeConvIdRef.current) === String(convId)) {
            setMessages(combined);
            requestAnimationFrame(() => {
              if (container) {
                container.scrollTop = container.scrollHeight - prevHeight;
              }
            });
          }
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, hasMoreByConv, messages, currentUserId, getE2eeOpts, updateConvMessagesCache]);

  useEffect(() => {
    if (!conversations.length) return;
    const candidates = conversations
      .filter((c) => c._id !== activeConvId && (c.unreadCount || 0) === 0 && !prefetchedConvsRef.current.has(c._id))
      .slice(0, 3);
    candidates.forEach((c) => {
      prefetchedConvsRef.current.add(c._id);
      loadMessages(c._id, false, { isBackgroundPrefetch: true });
    });
  }, [conversations, activeConvId, loadMessages]);

  useEffect(() => {
    loadDirectory();
    loadConversations();
    const convIv = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadConversations();
      }
    }, 25000);
    return () => clearInterval(convIv);
  }, [loadDirectory, loadConversations]);

  // Real-time SSE stream for instant WhatsApp-like message delivery & read receipts
  useEffect(() => {
    const token = getToken();
    if (!token || !currentUserId || typeof EventSource === 'undefined') return;

    const apiBase = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
    const es = new EventSource(`${apiBase}/messages/stream?token=${encodeURIComponent(token)}`);

    es.addEventListener('new_message', async (ev) => {
      try {
        const payload = JSON.parse(ev.data || '{}');
        const { conversationId, message } = payload;
        if (!conversationId || !message) return;

        const convObj = conversationsRef.current.find((c) => c._id === conversationId);
        if (!convObj) {
          loadConversations();
          return;
        }

        const participants = convObj.participants || convObj.partners?.map((p) => p._id) || [currentUserId];
        const e2eeOpts = getE2eeOpts(convObj);
        const decryptedMsg = {
          ...message,
          text: message.text ? await decryptText(message.text, conversationId, participants, e2eeOpts) : message.text,
          media: message.media?.length
            ? await decryptMediaList(message.media, conversationId, participants, e2eeOpts)
            : message.media,
        };

        const isViewingConv = String(activeConvIdRef.current) === String(conversationId);
        if (isViewingConv) {
          setMessages((prev) => {
            if (prev.some((m) => String(m._id) === String(decryptedMsg._id))) return prev;
            return [...prev, decryptedMsg];
          });
          scrollToBottom();
          if (String(decryptedMsg.senderId) !== String(currentUserId)) {
            apiClient.get(`/api/messages/conversation/${conversationId}/messages`, { cache: false }).catch(() => { });
          }
        }

        // Clear typing indicator when a new message arrives from that sender
        setTypingByConv((prev) => {
          if (!prev[conversationId]) return prev;
          const next = { ...prev };
          delete next[conversationId];
          return next;
        });

        setConversations((prev) => {
          const updated = prev.map((c) => {
            if (String(c._id) !== String(conversationId)) return c;
            return {
              ...c,
              lastMessage: decryptedMsg,
              lastMessageAt: decryptedMsg.createdAt,
              unreadCount: isViewingConv ? 0 : (c.unreadCount || 0) + 1,
            };
          });
          updated.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0));
          return updated;
        });
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      } catch {
        // ignore parse/decrypt error
      }
    });

    es.addEventListener('typing', (ev) => {
      try {
        const { conversationId, userId, userName, isTyping } = JSON.parse(ev.data || '{}');
        if (!conversationId || String(userId) === String(currentUserId)) return;

        if (typingTimersRef.current[conversationId]) {
          clearTimeout(typingTimersRef.current[conversationId]);
          delete typingTimersRef.current[conversationId];
        }

        if (!isTyping) {
          setTypingByConv((prev) => {
            if (!prev[conversationId]) return prev;
            const next = { ...prev };
            delete next[conversationId];
            return next;
          });
          return;
        }

        setTypingByConv((prev) => ({ ...prev, [conversationId]: { userId, userName } }));
        typingTimersRef.current[conversationId] = setTimeout(() => {
          setTypingByConv((prev) => {
            if (!prev[conversationId]) return prev;
            const next = { ...prev };
            delete next[conversationId];
            return next;
          });
        }, 4000);
      } catch {
        // ignore
      }
    });

    es.addEventListener('messages_read', (ev) => {
      try {
        const { conversationId, readerId } = JSON.parse(ev.data || '{}');
        if (!conversationId || !readerId) return;

        if (String(activeConvIdRef.current) === String(conversationId)) {
          setMessages((prev) =>
            prev.map((m) => {
              if (String(m.senderId) !== String(currentUserId)) return m;
              const existing = Array.isArray(m.readBy) ? m.readBy : [];
              if (existing.some((idVal) => String(idVal) === String(readerId))) return m;
              return { ...m, readBy: [...existing, readerId] };
            })
          );
        }

        setConversations((prev) =>
          prev.map((c) => {
            if (String(c._id) !== String(conversationId)) return c;
            if (!c.lastMessage || typeof c.lastMessage !== 'object') return c;
            const existing = Array.isArray(c.lastMessage.readBy) ? c.lastMessage.readBy : [];
            if (existing.some((idVal) => String(idVal) === String(readerId))) return c;
            return {
              ...c,
              lastMessage: { ...c.lastMessage, readBy: [...existing, readerId] },
            };
          })
        );
      } catch {
        // ignore
      }
    });

    es.addEventListener('message_updated', async (ev) => {
      try {
        const payload = JSON.parse(ev.data || '{}');
        const { conversationId, messageId, reactions, text, editedAt, isDeleted } = payload;
        if (!conversationId || !messageId) return;

        let nextPlainText = text;
        if (typeof text === 'string' && text) {
          const convObj = conversationsRef.current.find((c) => c._id === conversationId);
          const participants = convObj?.participants || convObj?.partners?.map((p) => p._id) || [currentUserId];
          nextPlainText = await decryptText(text, conversationId, participants, getE2eeOpts(convObj));
        }

        if (String(activeConvIdRef.current) === String(conversationId)) {
          setMessages((prev) =>
            prev.map((m) => {
              if (String(m._id) !== String(messageId)) return m;
              return {
                ...m,
                ...(reactions !== undefined ? { reactions } : {}),
                ...(nextPlainText !== undefined ? { text: nextPlainText } : {}),
                ...(editedAt !== undefined ? { editedAt } : {}),
                ...(isDeleted !== undefined ? { isDeleted, media: isDeleted ? [] : m.media } : {}),
              };
            })
          );
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('conversation_pinned', (ev) => {
      try {
        const { conversationId, pinnedMessageId } = JSON.parse(ev.data || '{}');
        if (!conversationId) return;
        setConversations((prev) =>
          prev.map((c) => (String(c._id) === String(conversationId) ? { ...c, pinnedMessageId } : c))
        );
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
    };
  }, [currentUserId, getE2eeOpts, loadConversations, scrollToBottom]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setLoadingMessagesConvId(null);
      return;
    }
    const cached = messagesByConvRef.current[activeConvId];
    if (Array.isArray(cached) && cached.length > 0) {
      setMessages(cached);
      setLoadingMessagesConvId(null);
      scrollToBottom();
    } else {
      setMessages([]);
      setLoadingMessagesConvId(activeConvId);
    }
    loadMessages(activeConvId, true);
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadMessages(activeConvId, false);
      }
    }, 15000);
    return () => clearInterval(iv);
  }, [activeConvId, loadMessages, scrollToBottom]);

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
      } else {
        showToast(res.error || 'Could not start this conversation.', 'error');
      }
    } catch (error) {
      showToast(error.data?.error || 'Could not start this conversation.', 'error');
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
      } else {
        showToast(res.error || 'Could not create this group conversation.', 'error');
      }
    } catch (err) {
      showToast(err.data?.error || 'Could not create this group conversation.', 'error');
    }
  };

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) continue;
      try {
        const type = f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : 'file';
        const url = type === 'image'
          ? await compressImageFile(f, { maxWidth: 1080, maxHeight: 1080, quality: 0.76 })
          : await readFileAsDataUrl(f);
        setMedia((prev) => [...prev, { url, type, fileName: f.name }].slice(0, 4));
      } catch {
        // ignore
      }
    }
  };

  const removeMedia = (idx) => setMedia((prev) => prev.filter((_, i) => i !== idx));

  const canEditMessage = (m) =>
    !!m &&
    String(m.senderId) === String(currentUserId) &&
    !m.isDeleted &&
    !m._optimistic &&
    !!m.text &&
    Date.now() - new Date(m.createdAt).getTime() <= EDIT_WINDOW_MS;

  const handleReact = async (msgId, emoji) => {
    setActiveMsgMenu(null);
    if (!msgId || !emoji) return;
    // Optimistic reaction toggle
    setMessages((prev) =>
      prev.map((m) => {
        if (String(m._id) !== String(msgId)) return m;
        const list = Array.isArray(m.reactions) ? [...m.reactions] : [];
        const idx = list.findIndex((r) => String(r.userId) === String(currentUserId));
        if (idx !== -1) {
          if (list[idx].emoji === emoji) list.splice(idx, 1);
          else list[idx] = { ...list[idx], emoji };
        } else {
          list.push({ userId: currentUserId, emoji });
        }
        return { ...m, reactions: list };
      })
    );
    try {
      await apiClient.post(`/api/messages/message/${msgId}/react`, { emoji });
    } catch {
      showToast('Could not update reaction', 'error');
    }
  };

  const handleDeleteMessage = async (msgId) => {
    setActiveMsgMenu(null);
    if (!msgId) return;
    setMessages((prev) =>
      prev.map((m) =>
        String(m._id) === String(msgId) ? { ...m, isDeleted: true, text: '', media: [], reactions: [] } : m
      )
    );
    try {
      await apiClient.del(`/api/messages/message/${msgId}`);
    } catch (err) {
      showToast(err.data?.error || 'Could not delete message', 'error');
    }
  };

  const handlePinMessage = async (msgId) => {
    setActiveMsgMenu(null);
    if (!activeConvId) return;
    try {
      const res = await apiClient.post(`/api/messages/conversation/${activeConvId}/pin`, { messageId: msgId });
      if (res.success) {
        setConversations((prev) =>
          prev.map((c) => (String(c._id) === String(activeConvId) ? { ...c, pinnedMessageId: res.pinnedMessageId } : c))
        );
        showToast(res.pinnedMessageId ? 'Message pinned' : 'Message unpinned');
      }
    } catch {
      showToast('Could not update pin', 'error');
    }
  };

  const handleCopyMessage = (m) => {
    setActiveMsgMenu(null);
    if (!m?.text) return;
    navigator.clipboard?.writeText(m.text).then(() => showToast('Copied to clipboard')).catch(() => { });
  };

  const startEditMessage = (m) => {
    setActiveMsgMenu(null);
    if (!canEditMessage(m)) {
      showToast('Messages can only be edited within 15 minutes of sending', 'error');
      return;
    }
    setReplyingTo(null);
    setEditingMsg({ _id: m._id, text: m.text });
    setInput(m.text);
  };

  useLayoutEffect(() => {
    if (!activeMsgMenu?.id) {
      setReactionBarPos(null);
      return;
    }
    const updatePos = () => {
      const rowEl = msgRefs.current[activeMsgMenu.id];
      if (!rowEl) return;
      const bubbleEl = rowEl.querySelector('.group') || rowEl;
      const rect = bubbleEl.getBoundingClientRect();
      const spaceAbove = rect.top - 78;
      const spaceBelow = window.innerHeight - rect.bottom - 82;
      const openAbove = spaceAbove >= 56 || spaceAbove >= spaceBelow;
      const pillWidth = Math.min(286, window.innerWidth - 24);
      const isRightSide = rect.left + rect.width / 2 > window.innerWidth / 2;
      let left = isRightSide ? rect.right - pillWidth : rect.left;
      left = Math.max(12, Math.min(left, window.innerWidth - pillWidth - 12));
      setReactionBarPos({
        left,
        openAbove,
        ...(openAbove
          ? { bottom: Math.max(12, window.innerHeight - rect.top + 8) }
          : { top: Math.min(window.innerHeight - 64, rect.bottom + 8) }),
      });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [activeMsgMenu]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!activeConvId) return;
    if (!input.trim() && media.length === 0) return;

    const targetConvId = activeConvId;
    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = null;
    }
    lastTypingSentRef.current = 0;
    apiClient.post(`/api/messages/conversation/${targetConvId}/typing`, { isTyping: false }).catch(() => { });
    const plainText = input.trim();

    // Handle Edit Mode
    if (editingMsg) {
      const editId = editingMsg._id;
      const nowIso = new Date().toISOString();
      setEditingMsg(null);
      setInput('');
      setEmojiPickerOpen(false);
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(editId) ? { ...m, text: plainText, editedAt: nowIso } : m))
      );
      try {
        const convObj = conversations.find((c) => c._id === targetConvId);
        const participants = convObj?.participants || convObj?.partners?.map((p) => p._id) || [currentUserId];
        const cipherText = await encryptText(plainText, targetConvId, participants, getE2eeOpts(convObj));
        const res = await apiClient.patch(`/api/messages/message/${editId}`, { text: cipherText });
        if (!res.success) {
          showToast(res.error || 'Could not edit message', 'error');
        }
      } catch (err) {
        showToast(err.data?.error || 'Could not edit message', 'error');
      }
      return;
    }

    const plainMedia = media.map((m) => ({ url: m.url, type: m.type, fileName: m.fileName }));
    const replyPayload = replyingTo ? { ...replyingTo } : undefined;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const optimisticMessage = {
      _id: tempId,
      conversationId: targetConvId,
      senderId: currentUserId,
      senderName: user?.name || 'You',
      text: plainText,
      media: plainMedia,
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      readBy: [currentUserId],
      createdAt: nowIso,
      _optimistic: true,
    };

    // Instant optimistic UI update
    setInput('');
    setMedia([]);
    setReplyingTo(null);
    setEmojiPickerOpen(false);
    setMessages((prev) => {
      const next = [...prev, optimisticMessage];
      updateConvMessagesCache(targetConvId, next);
      return next;
    });
    setConversations((prev) => {
      const target = prev.find((c) => c._id === targetConvId);
      if (!target) return prev;
      const updated = { ...target, lastMessage: optimisticMessage, lastMessageAt: nowIso };
      return [updated, ...prev.filter((c) => c._id !== targetConvId)];
    });
    scrollToBottom();

    setSending(true);
    try {
      const convObj = conversationsRef.current.find((c) => c._id === targetConvId);
      const participants = convObj?.participants || convObj?.partners?.map((p) => p._id) || [currentUserId];
      const e2eeOpts = getE2eeOpts(convObj);

      const [cipherText, cipherMedia] = await Promise.all([
        plainText ? encryptText(plainText, targetConvId, participants, e2eeOpts) : Promise.resolve(''),
        plainMedia.length > 0 ? encryptMediaList(plainMedia, targetConvId, participants, e2eeOpts) : Promise.resolve([]),
      ]);

      const res = await apiClient.post(`/api/messages/conversation/${targetConvId}/send`, {
        text: cipherText,
        media: cipherMedia,
        ...(replyPayload ? { replyTo: replyPayload } : {}),
      });
      if (res.success && res.message) {
        const localMessage = { ...res.message, text: plainText, media: plainMedia, ...(replyPayload ? { replyTo: replyPayload } : {}) };
        setMessages((prev) => {
          const next = prev.map((m) => (m._id === tempId ? localMessage : m));
          updateConvMessagesCache(targetConvId, next);
          return next;
        });
        setConversations((prev) => {
          const target = prev.find((c) => c._id === targetConvId);
          if (!target) return prev;
          const updated = { ...target, lastMessage: localMessage, lastMessageAt: res.message.createdAt };
          return [updated, ...prev.filter((c) => c._id !== targetConvId)];
        });
      } else {
        setMessages((prev) => {
          const next = prev.filter((m) => m._id !== tempId);
          updateConvMessagesCache(targetConvId, next);
          return next;
        });
      }
    } catch (e) {
      console.error('Send error', e);
      setMessages((prev) => {
        const next = prev.filter((m) => m._id !== tempId);
        updateConvMessagesCache(targetConvId, next);
        return next;
      });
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

  const renderReadReceiptTick = (msg, onDarkBubble = false) => {
    if (!msg) return null;
    if (msg._optimistic) {
      return (
        <Check
          className={`h-3.5 w-3.5 flex-shrink-0 ${onDarkBubble ? 'text-white/70' : 'text-slate-400'}`}
          aria-label="Sending"
        />
      );
    }
    const isSeen = Array.isArray(msg.readBy) && msg.readBy.some((id) => String(id) !== String(currentUserId));
    if (!isSeen) {
      return (
        <CheckCheck
          className={`h-3.5 w-3.5 flex-shrink-0 ${onDarkBubble ? 'text-white/75' : 'text-slate-400'}`}
          aria-label="Delivered"
        />
      );
    }
    const gradId = `msgi-seen-${onDarkBubble ? 'b' : 'l'}-${msg._id || 'x'}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`h-3.5 w-3.5 flex-shrink-0 ${onDarkBubble ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]' : ''}`}
        aria-label="Seen"
      >
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="2" y1="6" x2="22" y2="18">
            <stop offset="0%" stopColor={onDarkBubble ? '#7CE7DF' : '#387E89'} />
            <stop offset="50%" stopColor={onDarkBubble ? '#FDE2C8' : '#66C7C0'} />
            <stop offset="100%" stopColor="#F1A78C" />
          </linearGradient>
        </defs>
        <path d="M18 6 7 17l-5-5" />
        <path d="m22 10-7.5 7.5L13 16" />
      </svg>
    );
  };

  const filteredConversations = conversations.filter((c) => {
    const p = c.partners?.[0];
    const displayName = c.isGroup
      ? `${c.groupName || ''} ${(c.partners || []).map((partner) => partner.name).join(' ')}`
      : p?.name || '';
    const matchesSearch = !searchQuery.trim() || displayName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole =
      roleFilter === 'all'
        ? true
        : roleFilter === 'funding'
          ? Boolean(c.aidRequestId)
          : !c.isGroup && p?.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const convItemRefs = useRef({});
  const [activeBarStyle, setActiveBarStyle] = useState({ top: 0, height: 0, opacity: 0 });

  useLayoutEffect(() => {
    const el = activeConvId ? convItemRefs.current[activeConvId] : null;
    if (el && !loading) {
      setActiveBarStyle({
        top: el.offsetTop + 8,
        height: Math.max(24, el.offsetHeight - 16),
        opacity: 1,
      });
    } else {
      setActiveBarStyle((prev) => ({ ...prev, opacity: 0 }));
    }
  }, [activeConvId, filteredConversations.length, loading, roleFilter, searchQuery]);

  const activeThemeKey = activeConvObj?.isGroup ? 'group' : activePartner?.role || 'student';
  const ROLE_CHAT_THEMES = {
    alumni: {
      header: 'bg-white dark:bg-slate-900 border-b-[#F1A78C]/40',
      canvas: 'bg-[#FDF9F7] bg-[radial-gradient(#F1A78C40_1px,transparent_1px)] [background-size:20px_20px] dark:bg-slate-950',
      card: 'border-[#F1A78C]/40 shadow-sm',
      avatar: 'bg-[#387E89] text-white',
    },
    faculty: {
      header: 'bg-white dark:bg-slate-900 border-b-[#66C7C0]/50',
      canvas: 'bg-[#F5FAF9] bg-[radial-gradient(#66C7C045_1px,transparent_1px)] [background-size:20px_20px] dark:bg-slate-950',
      card: 'border-[#66C7C0]/45 shadow-sm',
      avatar: 'bg-[#2D6D76] text-white',
    },
    student: {
      header: 'bg-white dark:bg-slate-900 border-b-[#E5EAE7]',
      canvas: 'bg-[#F7F8F5] bg-[radial-gradient(#387E8928_1px,transparent_1px)] [background-size:20px_20px] dark:bg-slate-950',
      card: 'border-[#E5EAE7] shadow-sm',
      avatar: 'bg-[#387E89] text-white',
    },
    admin: {
      header: 'bg-white dark:bg-slate-900 border-b-[#E5EAE7]',
      canvas: 'bg-[#F7F8F5] bg-[radial-gradient(#26363A20_1px,transparent_1px)] [background-size:20px_20px] dark:bg-slate-950',
      card: 'border-[#E5EAE7] shadow-sm',
      avatar: 'bg-[#26363A] text-white',
    },
    group: {
      header: 'bg-white dark:bg-slate-900 border-b-[#66C7C0]/45',
      canvas: 'bg-[#F7F8F5] bg-[radial-gradient(#66C7C035_1px,transparent_1px)] [background-size:20px_20px] dark:bg-slate-950',
      card: 'border-[#E5EAE7] shadow-sm',
      avatar: 'bg-[#387E89] text-white',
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
      <div
        className={`${activeConvId
          ? 'fixed inset-0 z-[95] rounded-none border-0 h-[100dvh] md:static md:z-auto md:glass-panel md:h-[calc(100vh-136px)] md:min-h-[460px] md:shadow-xl'
          : 'glass-panel h-[calc(100dvh-152px)] lg:h-[calc(100vh-136px)] md:min-h-[460px] shadow-xl'
          } overflow-hidden flex bg-white dark:bg-slate-950`}
      >
        {/* Left Sidebar: MSGI ONE Chats & Network */}
        <aside
          className={`${activeConvId ? 'hidden md:flex' : 'flex'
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

            {/* Role & Channel Filter Pills */}
            <MsgiSlidingTabs
              activeKey={roleFilter}
              onChange={setRoleFilter}
              containerClassName="grid grid-cols-5 items-center gap-0.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 p-1"
              buttonClassName="py-1 text-[10.5px] font-semibold"
              inactiveTextClassName="text-slate-500 hover:text-[#387E89] dark:hover:text-white"
              tabs={[
                { id: 'all', label: 'All' },
                { id: 'student', label: 'Students' },
                { id: 'faculty', label: 'Faculty' },
                { id: 'alumni', label: 'Alumni' },
                { id: 'funding', label: 'Funding' },
              ].map((t) => ({ id: t.id, content: t.label }))}
            />
          </div>

          {/* New Chat / Group Channel Picker */}
          {showNewChat && (
            <div className="p-3.5 border-b border-[#DCE6E3] dark:border-slate-800 bg-gradient-to-b from-[#F4FAF9] to-[#F7F8F5] dark:from-slate-800/80 dark:to-slate-900 max-h-80 overflow-y-auto space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 flex-1 rounded-xl bg-white dark:bg-slate-900 p-1 border border-[#DCE6E3] dark:border-slate-700 text-[11px] font-bold shadow-sm">
                  <button
                    type="button"
                    onClick={() => setGroupMode(false)}
                    className={`py-1.5 px-2.5 rounded-lg transition-all ${!groupMode ? 'bg-[#387E89] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-[#387E89]'
                      }`}
                  >
                    Direct Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupMode(true)}
                    className={`py-1.5 px-2.5 rounded-lg transition-all ${groupMode ? 'bg-[#387E89] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-[#387E89]'
                      }`}
                  >
                    + Group Channel
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewChat(false)}
                  aria-label="Close new chat"
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {groupMode ? (
                <form onSubmit={startGroupChat} className="space-y-2.5">
                  <div className="relative">
                    <Users className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#387E89]" />
                    <input
                      type="text"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="Channel name (e.g. 2025 Placement Prep)..."
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-[#CFE2DE] dark:border-slate-700 pl-9 pr-3 py-2 text-xs text-[#26363A] dark:text-white placeholder:text-slate-400 focus:border-[#387E89] focus:outline-none shadow-sm"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                    {peopleSource.map((p) => {
                      const checked = selectedGroupMembers.includes(p._id);
                      return (
                        <label
                          key={p._id}
                          className={`flex items-center justify-between gap-2.5 p-2 rounded-xl border cursor-pointer transition-all ${checked
                            ? 'bg-[#EAF3F2]/80 border-[#387E89]/50 dark:bg-[#387E89]/20 dark:border-[#387E89]'
                            : 'bg-white/90 border-[#E5EAE7] hover:border-[#CFE2DE] dark:bg-slate-900 dark:border-slate-700'
                            }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedGroupMembers((prev) =>
                                  checked ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                                )
                              }
                              className="h-4 w-4 rounded border-[#CFE2DE] text-[#387E89] focus:ring-[#387E89]"
                            />
                            {p.profilePhoto && !brokenAvatars[p._id] ? (
                              <img
                                src={p.profilePhoto}
                                alt={p.name}
                                decoding="async"
                                onError={() => setBrokenAvatars((prev) => ({ ...prev, [p._id]: true }))}
                                className="w-7 h-7 rounded-full object-cover flex-shrink-0 border border-[#E5EAE7]"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#387E89] text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                                {getInitials(p.name)}
                              </div>
                            )}
                            <span className="text-xs font-bold text-[#26363A] dark:text-slate-200 truncate">{p.name}</span>
                          </div>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${getRoleColor(p.role)}`}>
                            {getRoleLabel(p.role)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={!groupName.trim() || selectedGroupMembers.length === 0}
                    className="w-full rounded-xl bg-gradient-to-r from-[#387E89] to-[#2D6D76] hover:brightness-105 text-white py-2 text-xs font-bold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                  >
                    Create Group Channel ({selectedGroupMembers.length})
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
                      {p.profilePhoto && !brokenAvatars[p._id] ? (
                        <img
                          src={p.profilePhoto}
                          alt={p.name}
                          decoding="async"
                          onError={() => setBrokenAvatars((prev) => ({ ...prev, [p._id]: true }))}
                          className="w-8 h-8 rounded-full object-cover flex-shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {getInitials(p.name)}
                        </div>
                      )}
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
          <div data-lenis-prevent className="relative flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-100/80 dark:divide-slate-800/80">
            {!loading && (
              <span
                aria-hidden="true"
                style={{
                  top: `${activeBarStyle.top}px`,
                  height: `${activeBarStyle.height}px`,
                  opacity: activeBarStyle.opacity,
                }}
                className="pointer-events-none absolute left-0 z-10 w-1 rounded-r-full bg-[#387E89] dark:bg-amber-400 transition-[top,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
            )}
            {loading ? (
              <ChatListSkeleton />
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
                      ref={(el) => { convItemRefs.current[conv._id] = el; }}
                      type="button"
                      onClick={() => setActiveConvId(conv._id)}
                      className={`relative w-full flex items-center gap-3 px-4 py-3 text-left transition-colors duration-200 ${isActive
                        ? 'bg-slate-100/90 dark:bg-slate-800'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                    >
                      {conv.isGroup ? (
                        <div
                          className={`w-11 h-11 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm ${
                            conv.aidRequestId
                              ? 'bg-gradient-to-br from-[#387E89] via-[#48B0A8] to-[#E88B6B]'
                              : 'royal-gradient'
                          }`}
                        >
                          {conv.aidRequestId ? <Coins className="h-5 w-5" /> : <Users className="h-5 w-5" />}
                        </div>
                      ) : p?.profilePhoto && !brokenAvatars[p._id] ? (
                        <img
                          src={p.profilePhoto}
                          alt={p.name}
                          decoding="async"
                          onError={() => setBrokenAvatars((prev) => ({ ...prev, [p._id]: true }))}
                          className="w-11 h-11 rounded-full object-cover flex-shrink-0 border border-slate-200 bg-slate-100"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 ${p?.role === 'alumni'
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
                            {conv.isGroup ? conv.groupName || 'Campus Group' : p?.name || 'Campus Chat'}
                          </p>
                          <span className="text-[10px] text-slate-400 flex-shrink-0">
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          {typingByConv[conv._id] ? (
                            <div className="inline-flex items-center gap-1.5 min-w-0">
                              <span className="inline-flex items-center gap-0.5 flex-shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#387E89] animate-bounce" style={{ animationDelay: '0ms' }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#66C7C0] animate-bounce" style={{ animationDelay: '150ms' }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#F1A78C] animate-bounce" style={{ animationDelay: '300ms' }} />
                              </span>
                              <span className="text-xs font-bold bg-gradient-to-r from-[#387E89] via-[#48B0A8] to-[#E88B6B] bg-clip-text text-transparent truncate">
                                typing…
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 min-w-0">
                              {typeof conv.lastMessage === 'object' &&
                                conv.lastMessage !== null &&
                                String(conv.lastMessage.senderId) === String(currentUserId) &&
                                renderReadReceiptTick(conv.lastMessage, false)}
                              <p className={`text-xs truncate ${(conv.unreadCount || 0) > 0 ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                                {lastText}
                              </p>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {(conv.unreadCount || 0) > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                              </span>
                            )}
                            {conv.aidRequestId ? (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 bg-[#FFF4EF] text-[#B85B38] border-[#F4CBB9] dark:bg-[#E88B6B]/20 dark:text-[#F7B9A3] dark:border-[#E88B6B]/40">
                                Funding
                              </span>
                            ) : conv.isGroup ? (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 bg-[#EAF3F2] text-[#2D6D76] border-[#BBE2DC] dark:bg-[#387E89]/20 dark:text-[#8DD7CF] dark:border-[#387E89]/40">
                                Group
                              </span>
                            ) : p?.role ? (
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 ${getRoleColor(p.role)}`}>
                                {getRoleLabel(p.role)}
                              </span>
                            ) : null}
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
                        {p.profilePhoto ? (
                          <img
                            src={p.profilePhoto}
                            alt={p.name}
                            loading="lazy"
                            decoding="async"
                            className="w-10 h-10 rounded-full object-cover flex-shrink-0 border border-slate-200 dark:border-slate-700"
                          />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 ${p.role === 'alumni'
                              ? 'brand-gold-gradient'
                              : p.role === 'faculty'
                                ? 'royal-gradient'
                                : 'bg-slate-900'
                              }`}
                          >
                            {getInitials(p.name)}
                          </div>
                        )}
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
        <section className={`${activeConvId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 min-h-0 bg-slate-50/70 dark:bg-slate-950/70`}>
          {activeConvId && (activePartner || activeConvObj?.isGroup) ? (
            <>
              {/* Chat Header */}
              <div className={`flex-shrink-0 flex items-center justify-between gap-2.5 px-3.5 sm:px-5 py-3 border-b dark:border-slate-800 ${chatTheme.header}`}>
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
                      {activePartner.profilePhoto ? (
                        <img
                          src={activePartner.profilePhoto}
                          alt={activePartner.name}
                          decoding="async"
                          className="w-10 h-10 rounded-full object-cover flex-shrink-0 border border-[#E5EAE7] shadow-sm"
                        />
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm ${activePartner?.role === 'alumni'
                            ? 'brand-gold-gradient'
                            : activePartner?.role === 'faculty'
                              ? 'royal-gradient'
                              : 'bg-slate-900'
                            }`}
                        >
                          {getInitials(activePartner?.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {activePartner?.name}
                            </h2>
                            {(['faculty', 'alumni', 'admin'].includes(activePartner.role) || activePartner.emailVerified) && (
                              <BadgeCheck
                                title="Verified MSEC Member"
                                className="h-4 w-4 fill-[#1D9BF0] text-white flex-shrink-0"
                              />
                            )}
                          </span>
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border flex-shrink-0 ${getRoleColor(activePartner.role)}`}>
                            {getRoleLabel(activePartner.role)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate flex items-center gap-1.5 mt-0.5">
                          {typingByConv[activeConvId] ? (
                            <span className="inline-flex items-center gap-1 font-bold bg-gradient-to-r from-[#387E89] via-[#48B0A8] to-[#E88B6B] bg-clip-text text-transparent">
                              typing…
                            </span>
                          ) : (
                            <span>{[activePartner?.department, activePartner?.batch].filter(Boolean).join(' · ') || 'MSGI ONE Member'}</span>
                          )}
                          <span
                            title="End-to-end encrypted chat"
                            aria-label="End-to-end encrypted chat"
                            className="inline-flex items-center text-emerald-600 dark:text-emerald-400 flex-shrink-0"
                          >
                            <Lock className="h-3 w-3" />
                          </span>
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <div className="flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm ${
                            activeConvObj.aidRequestId
                              ? 'bg-gradient-to-br from-[#387E89] via-[#48B0A8] to-[#E88B6B]'
                              : 'royal-gradient'
                          }`}
                        >
                          {activeConvObj.aidRequestId ? <Coins className="h-5 w-5" /> : getInitials(activeConvObj.groupName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {activeConvObj.groupName}
                            </h2>
                            <span
                              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                                activeConvObj.aidRequestId
                                  ? 'bg-[#FFF4EF] text-[#B85B38] border-[#F4CBB9] dark:bg-[#E88B6B]/20 dark:text-[#F7B9A3] dark:border-[#E88B6B]/40'
                                  : 'bg-[#EAF3F2] text-[#2D6D76] border-[#BBE2DC] dark:bg-[#387E89]/20 dark:text-[#8DD7CF] dark:border-[#387E89]/40'
                              }`}
                            >
                              {activeConvObj.aidRequestId
                                ? 'Funding'
                                : `Group · ${activeConvObj.participants?.length || (activeConvObj.partners?.length || 0) + 1}`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                            {activeConvObj.aidRequestId && activeConvObj.partners?.length
                              ? `You · ${activeConvObj.partners
                                  .map((pt) => `${pt.name} (${getRoleLabel(pt.role)})`)
                                  .join(' · ')}`
                              : 'MSGI ONE Collaboration Channel'}
                          </p>
                        </div>
                      </div>
                      {activeConvObj.aidRequestId && (
                        <Link
                          to="/launchpad?tab=funding"
                          className="inline-flex items-center gap-1 rounded-xl border border-[#387E89]/35 bg-[#F4FAF9] px-2.5 py-1.5 text-[11px] font-bold text-[#2D6D76] hover:bg-[#EAF3F2] flex-shrink-0 transition-colors"
                          title="Open Funding Hub"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span className="hidden sm:inline">Funding Hub</span>
                          <span className="sm:hidden">Hub</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Long-Press Contextual Action Bar (WhatsApp style) */}
              {activeMsgMenu?.mode === 'longpress' && (() => {
                const selectedMsg = messages.find((item) => String(item._id) === String(activeMsgMenu.id));
                if (!selectedMsg) return null;
                const isPinned = String(activeConvObj?.pinnedMessageId) === String(selectedMsg._id);
                return (
                  <div className="relative overflow-hidden flex items-center justify-between gap-2 px-3 py-2 bg-[#26363A] dark:bg-slate-900 text-white border-b border-[#387E89]/40 animate-fadeIn">
                    <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#F1A78C]" />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveMsgMenu(null)}
                        className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </button>
                      <span className="text-[11px] font-semibold text-[#8DD7CF] hidden xs:inline">1 selected</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {!selectedMsg.isDeleted && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingTo({
                              messageId: selectedMsg._id,
                              senderName: selectedMsg.senderName || activePartner?.name || 'User',
                              text: selectedMsg.text || '[Media]',
                            });
                            setEditingMsg(null);
                            setActiveMsgMenu(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/15"
                          title="Reply"
                        >
                          <Reply className="h-4 w-4" />
                        </button>
                      )}
                      {!selectedMsg.isDeleted && (
                        <button
                          type="button"
                          onClick={() => handlePinMessage(selectedMsg._id)}
                          className="p-2 rounded-lg hover:bg-white/15"
                          title={isPinned ? 'Unpin' : 'Pin'}
                        >
                          <Pin className={`h-4 w-4 ${isPinned ? 'fill-white' : ''}`} />
                        </button>
                      )}
                      {selectedMsg.text && !selectedMsg.isDeleted && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(selectedMsg)}
                          className="p-2 rounded-lg hover:bg-white/15"
                          title="Copy"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      )}
                      {canEditMessage(selectedMsg) && (
                        <button
                          type="button"
                          onClick={() => startEditMessage(selectedMsg)}
                          className="p-2 rounded-lg hover:bg-white/15"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {String(selectedMsg.senderId) === String(currentUserId) && !selectedMsg.isDeleted && !selectedMsg._optimistic && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(selectedMsg._id)}
                          className="p-2 rounded-lg hover:bg-rose-500/40"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Pinned Message Banner */}
              {(() => {
                const pinnedMsg = activeConvObj?.pinnedMessageId
                  ? messages.find((item) => String(item._id) === String(activeConvObj.pinnedMessageId) && !item.isDeleted)
                  : null;
                if (!pinnedMsg) return null;
                return (
                  <div className="flex items-center justify-between gap-2 px-4 py-2 bg-[#F2FAF8] dark:bg-slate-800/90 border-b border-[#CFE2DE] dark:border-slate-700 text-xs">
                    <button
                      type="button"
                      onClick={() => msgRefs.current[pinnedMsg._id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      className="flex items-center gap-2 min-w-0 text-left flex-1"
                    >
                      <Pin className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                      <span className="font-bold text-[#2D6D76] dark:text-[#8DD7CF] flex-shrink-0">Pinned:</span>
                      <span className="truncate text-slate-600 dark:text-slate-300">
                        {pinnedMsg.text || '[Media]'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinMessage(pinnedMsg._id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 dark:bg-slate-800/85 border border-[#387E89]/25 dark:border-[#387E89]/35 text-[11px] font-bold text-[#2C656E] dark:text-[#7AD3DF] shadow-sm hover:bg-[#387E89] hover:text-white hover:border-[#387E89] hover:shadow active:scale-95 transition-all duration-150 flex-shrink-0 no-underline"
                    >
                      <X className="h-3 w-3" /> Unpin
                    </button>
                  </div>
                );
              })()}

              {/* Messages Area */}
              <div
                ref={messagesContainerRef}
                data-lenis-prevent
                onClick={() => { if (activeMsgMenu) setActiveMsgMenu(null); }}
                className={`flex-1 overflow-y-auto no-scrollbar overscroll-contain p-4 sm:p-6 space-y-3 transition-colors duration-300 ${chatTheme.canvas}`}
              >
                {hasMoreByConv[activeConvId] && messages.length > 0 && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={loadOlderMessages}
                      disabled={loadingOlder}
                      className="px-3 py-1 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 shadow-sm disabled:opacity-50"
                    >
                      {loadingOlder ? 'Loading older messages...' : 'Load older messages'}
                    </button>
                  </div>
                )}
                {(loadingMessagesConvId === activeConvId || (messages.length === 0 && Boolean(activeConvObj?.lastMessage))) && messages.length === 0 ? (
                  <div className="space-y-3 py-2 animate-pulse" aria-label="Loading messages">
                    <div className="flex justify-start">
                      <div className="h-10 w-44 rounded-2xl bg-slate-200/80 dark:bg-slate-800" />
                    </div>
                    <div className="flex justify-end">
                      <div className="h-10 w-52 rounded-2xl bg-[#387E89]/25 dark:bg-[#387E89]/30" />
                    </div>
                    <div className="flex justify-start">
                      <div className="h-12 w-60 rounded-2xl bg-slate-200/80 dark:bg-slate-800" />
                    </div>
                    <div className="flex justify-end">
                      <div className="h-9 w-36 rounded-2xl bg-[#387E89]/25 dark:bg-[#387E89]/30" />
                    </div>
                  </div>
                ) : messages.length === 0 ? (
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
                        <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#387E89] bg-[#387E89]/10 px-2.5 py-0.5 rounded-full mt-2">
                          <Lock className="h-2.5 w-2.5" /> Messages are end-to-end encrypted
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
                    const isMenuOpen = activeMsgMenu && String(activeMsgMenu.id) === String(m._id);
                    const isPinned = String(activeConvObj?.pinnedMessageId) === String(m._id);
                    const groupedReactions = Array.isArray(m.reactions) && m.reactions.length > 0
                      ? Object.entries(
                        m.reactions.reduce((acc, r) => {
                          if (!r?.emoji) return acc;
                          acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                          return acc;
                        }, {})
                      )
                      : [];

                    return (
                      <div
                        key={m._id || idx}
                        ref={(el) => { if (m._id) msgRefs.current[m._id] = el; }}
                        className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} ${groupedReactions.length > 0 ? 'mb-3' : ''
                          } ${isMenuOpen && activeMsgMenu.mode === 'longpress' ? 'bg-[#387E89]/10 -mx-4 px-4 py-1 rounded-xl' : ''}`}
                      >
                        <div
                          onTouchStart={() => {
                            if (!m._id || m._optimistic) return;
                            longPressTimerRef.current = setTimeout(() => {
                              setActiveMsgMenu({ id: m._id, mode: 'longpress' });
                            }, 420);
                          }}
                          onTouchEnd={() => {
                            if (longPressTimerRef.current) {
                              clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                          }}
                          onTouchMove={() => {
                            if (longPressTimerRef.current) {
                              clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                          }}
                          className={`group relative max-w-[78%] sm:max-w-[66%] rounded-2xl px-4 py-2.5 shadow-sm select-none sm:select-text ${isMine
                            ? 'royal-gradient text-white rounded-br-sm shadow-md'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200/80 dark:border-slate-700'
                            }`}
                        >
                          {/* Desktop Hover Chevron (v) */}
                          {!m.isDeleted && !m._optimistic && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMsgMenu((prev) =>
                                  prev && String(prev.id) === String(m._id)
                                    ? null
                                    : { id: m._id, mode: 'dropdown' }
                                );
                              }}
                              aria-label="Message options"
                              className={`hidden sm:flex absolute top-1.5 right-1.5 h-6 w-6 items-center justify-center rounded-full backdrop-blur-md opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 active:scale-95 transition-all duration-150 ease-out ${isMenuOpen ? '!opacity-100 !scale-100' : ''
                                } ${isMine
                                  ? `bg-white/20 hover:bg-white/30 text-white border border-white/25 shadow-[0_2px_8px_rgba(0,0,0,0.18)] ${isMenuOpen ? 'ring-2 ring-white/40 bg-white/30' : ''
                                  }`
                                  : `bg-white/90 hover:bg-white text-slate-600 border border-slate-200/80 shadow-[0_2px_8px_rgba(15,23,42,0.08)] dark:bg-slate-800/90 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-600/70 ${isMenuOpen ? 'ring-2 ring-[#387E89]/30' : ''
                                  }`
                                }`}
                            >
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform duration-150 ${isMenuOpen ? 'rotate-180' : ''}`}
                                strokeWidth={2.25}
                              />
                            </button>
                          )}

                          {/* Desktop Dropdown Action Menu */}
                          {isMenuOpen && activeMsgMenu.mode === 'dropdown' && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute top-9 z-30 w-44 rounded-2xl border border-[#E5EAE7]/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md py-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)] text-slate-700 dark:text-slate-200 text-xs font-semibold ${isMine ? 'right-0' : 'left-0'
                                }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo({
                                    messageId: m._id,
                                    senderName: m.senderName || activePartner?.name || 'User',
                                    text: m.text || '[Media]',
                                  });
                                  setEditingMsg(null);
                                  setActiveMsgMenu(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                              >
                                <Reply className="h-3.5 w-3.5 text-[#387E89]" /> Reply
                              </button>
                              {m.text && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyMessage(m)}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                                >
                                  <Copy className="h-3.5 w-3.5 text-slate-500" /> Copy
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePinMessage(m._id)}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                              >
                                <Pin className="h-3.5 w-3.5 text-[#387E89]" /> {isPinned ? 'Unpin' : 'Pin'}
                              </button>
                              {canEditMessage(m) && (
                                <button
                                  type="button"
                                  onClick={() => startEditMessage(m)}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[#387E89]" /> Edit
                                </button>
                              )}
                              {isMine && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(m._id)}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </button>
                              )}
                            </div>
                          )}

                          {/* Quoted Reply Block */}
                          {m.replyTo?.text && !m.isDeleted && (
                            <div
                              className={`mb-1.5 rounded-xl px-2.5 py-1.5 text-[11px] border-l-2 ${isMine
                                ? 'bg-black/15 border-[#7CE7DF] text-white/90'
                                : 'bg-[#F4FAF9] dark:bg-slate-900/60 border-[#387E89] text-slate-600 dark:text-slate-300'
                                }`}
                            >
                              <p className="font-bold truncate">{m.replyTo.senderName}</p>
                              <p className="truncate opacity-85">{m.replyTo.text}</p>
                            </div>
                          )}

                          {m.isDeleted ? (
                            <p className={`text-xs italic ${isMine ? 'text-white/75' : 'text-slate-400'}`}>
                              This message was deleted
                            </p>
                          ) : (
                            <>
                              {m.media?.length > 0 && (
                                <div className="space-y-1.5 mb-1.5">
                                  {m.media.map((item, mi) =>
                                    !item?.url ? (
                                      <div
                                        key={mi}
                                        aria-label="Loading attachment"
                                        className="h-44 w-52 max-w-full rounded-xl msgi-shimmer border border-white/15"
                                      />
                                    ) : !isRenderableMediaUrl(item.url) ? (
                                      <button
                                        key={mi}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          showToast('Encrypted on an earlier session/device — cannot be opened here.', 'info');
                                        }}
                                        className={`w-full text-left flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs transition-colors ${
                                          isMine
                                            ? 'bg-white/15 hover:bg-white/20 text-white/90 border border-white/20'
                                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        <Lock className="h-3.5 w-3.5 flex-shrink-0 opacity-80" />
                                        <span className="truncate">{item.fileName ? `Encrypted: ${item.fileName}` : 'Encrypted attachment'}</span>
                                      </button>
                                    ) : item.type === 'video' ? (
                                      <video key={mi} src={item.url} controls preload="metadata" className="rounded-xl max-h-60 w-full object-cover" />
                                    ) : item.type === 'file' ? (
                                      <a
                                        key={mi}
                                        href={item.url}
                                        download={item.fileName || 'attachment'}
                                        onClick={(e) => e.stopPropagation()}
                                        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                                          isMine
                                            ? 'bg-white/15 hover:bg-white/20 text-white border border-white/20'
                                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        <Paperclip className="h-3.5 w-3.5 flex-shrink-0" />
                                        <span className="truncate">{item.fileName || 'Download attachment'}</span>
                                      </a>
                                    ) : (
                                      <ChatMediaImage
                                        key={mi}
                                        src={item.url}
                                        alt={item.fileName || 'attachment'}
                                        fileName={item.fileName}
                                        isMine={isMine}
                                        onOpen={() => setPreviewMedia({ url: item.url, fileName: item.fileName || 'attachment' })}
                                      />
                                    )
                                  )}
                                </div>
                              )}
                              {m.card?.kind ? (
                                <div
                                  className={`relative overflow-hidden rounded-2xl border p-3.5 space-y-2.5 min-w-[230px] max-w-[300px] ${
                                    isMine
                                      ? 'bg-white/95 text-[#26363A] border-white/40 shadow-sm'
                                      : 'bg-gradient-to-br from-[#F4FAF9] via-white to-[#FFF7F3] dark:from-slate-800/95 dark:via-slate-900 dark:to-slate-800/80 border-[#DCEAE7] dark:border-slate-700 text-[#26363A] dark:text-white'
                                  }`}
                                >
                                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#E88B6B]" />
                                  <div className="flex items-center justify-between gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#387E89]/12 dark:bg-[#66C7C0]/20 text-[#2D6D76] dark:text-[#8DD7CF] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                                      {m.card.kind === 'aid_pledge' ? (
                                        <Coins className="h-3 w-3" />
                                      ) : (
                                        <ShieldCheck className="h-3 w-3" />
                                      )}
                                      {m.card.badge || 'MSGI Update'}
                                    </span>
                                    {m.card.amount > 0 && (
                                      <span className="text-xs font-black tabular-nums text-[#2D6D76] dark:text-[#8DD7CF]">
                                        ₹{Number(m.card.amount).toLocaleString('en-IN')}
                                      </span>
                                    )}
                                  </div>

                                  <div>
                                    <p className="text-xs font-extrabold leading-snug">{m.card.title}</p>
                                    {m.card.subtitle && (
                                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                                        {m.card.subtitle}
                                        {m.card.targetAmount > 0 ? ` · Goal ₹${Number(m.card.targetAmount).toLocaleString('en-IN')}` : ''}
                                      </p>
                                    )}
                                  </div>

                                  {(m.card.studentName || m.card.facultyName || m.card.alumniName) && (
                                    <div className="space-y-1 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-[#E5EEEC] dark:border-slate-700/80 px-2.5 py-2 text-[10.5px]">
                                      {m.card.studentName && (
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-slate-400 uppercase text-[9.5px]">Student</span>
                                          <span className="font-bold truncate">{m.card.studentName}</span>
                                        </div>
                                      )}
                                      {m.card.facultyName && (
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-slate-400 uppercase text-[9.5px]">Faculty</span>
                                          <span className="font-bold truncate text-[#2D6D76] dark:text-[#8DD7CF]">{m.card.facultyName}</span>
                                        </div>
                                      )}
                                      {m.card.alumniName && (
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-slate-400 uppercase text-[9.5px]">Alumni</span>
                                          <span className="font-bold truncate text-[#B85B38] dark:text-[#F7B9A3]">{m.card.alumniName}</span>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {m.card.note && (
                                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words">
                                      {m.card.note}
                                    </p>
                                  )}

                                  {m.card.actionUrl && (
                                    <Link
                                      to={m.card.actionUrl}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#387E89] hover:bg-[#2D6D76] text-white py-1.5 px-3 text-[11px] font-bold transition-colors"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      <span>{m.card.actionLabel || 'Open in Launchpad'}</span>
                                    </Link>
                                  )}
                                </div>
                              ) : (
                                m.text && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words pr-4 sm:pr-5">{m.text}</p>
                              )}
                            </>
                          )}

                          <div className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${isMine ? 'text-white/75' : 'text-slate-400'}`}>
                            {isPinned && !m.isDeleted && <Pin className="h-2.5 w-2.5 mr-0.5" />}
                            {m.editedAt && !m.isDeleted && <span className="mr-0.5 opacity-90">Edited</span>}
                            <span>{formatTime(m.createdAt)}</span>
                            {isMine && !m.isDeleted && renderReadReceiptTick(m, true)}
                          </div>

                          {/* Emoji Reactions Pill */}
                          {groupedReactions.length > 0 && !m.isDeleted && (
                            <div
                              className={`absolute -bottom-3 ${isMine ? 'right-2' : 'left-2'} flex items-center gap-1 rounded-full bg-white dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 px-1.5 py-0.5 shadow-sm text-[11px]`}
                            >
                              {groupedReactions.map(([em, count]) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleReact(m._id, em);
                                  }}
                                  className="inline-flex items-center gap-0.5 hover:scale-110 transition-transform text-slate-700 dark:text-slate-200"
                                >
                                  <span>{em}</span>
                                  {count > 1 && <span className="text-[10px] font-bold">{count}</span>}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                {typingByConv[activeConvId] && (
                  <div className="flex justify-start animate-fadeIn">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-[#CFE2DE] dark:border-slate-700 bg-white/95 dark:bg-slate-800 px-3.5 py-2.5 shadow-sm">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[#387E89] animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-2 h-2 rounded-full bg-[#66C7C0] animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-2 h-2 rounded-full bg-[#F1A78C] animate-bounce" style={{ animationDelay: '300ms' }} />
                      </span>
                      <span className="text-[11px] font-bold bg-gradient-to-r from-[#387E89] via-[#48B0A8] to-[#E88B6B] bg-clip-text text-transparent">
                        {activeConvObj?.isGroup ? `${typingByConv[activeConvId].userName} is typing…` : 'typing…'}
                      </span>
                    </div>
                  </div>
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
                        <img src={m.url} alt="preview" decoding="async" className="w-full h-full object-cover" />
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

              {/* Reply / Edit Banner */}
              {(editingMsg || replyingTo) && (
                <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-[#CFE2DE] dark:border-slate-800 bg-[#F2FAF8] dark:bg-slate-800/80 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {editingMsg ? (
                      <Pencil className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                    ) : (
                      <Reply className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-[#2D6D76] dark:text-[#8DD7CF]">
                        {editingMsg ? 'Editing message' : `Replying to ${replyingTo.senderName}`}
                      </p>
                      <p className="truncate text-slate-500 dark:text-slate-400">
                        {editingMsg ? editingMsg.text : replyingTo.text}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingMsg) setInput('');
                      setEditingMsg(null);
                      setReplyingTo(null);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/70"
                    aria-label="Cancel edit or reply"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={sendMessage}
                className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 sm:py-3 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95"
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
                  className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
                  aria-label="Emoji"
                >
                  <Smile className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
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
                  onChange={(e) => {
                    const val = e.target.value;
                    setInput(val);
                    if (!activeConvId) return;
                    if (!val.trim()) {
                      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
                      lastTypingSentRef.current = 0;
                      apiClient.post(`/api/messages/conversation/${activeConvId}/typing`, { isTyping: false }).catch(() => { });
                      return;
                    }
                    const nowTs = Date.now();
                    if (nowTs - lastTypingSentRef.current > 1800) {
                      lastTypingSentRef.current = nowTs;
                      apiClient.post(`/api/messages/conversation/${activeConvId}/typing`, { isTyping: true }).catch(() => { });
                    }
                    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
                    stopTypingTimerRef.current = setTimeout(() => {
                      lastTypingSentRef.current = 0;
                      apiClient.post(`/api/messages/conversation/${activeConvId}/typing`, { isTyping: false }).catch(() => { });
                    }, 2500);
                  }}
                  placeholder={`Message ${activeConvObj?.isGroup ? activeConvObj.groupName : activePartner?.name}...`}
                  className="flex-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                />

                <button
                  type="submit"
                  disabled={sending || (!input.trim() && media.length === 0)}
                  className="h-10 w-10 rounded-full bg-[#387E89] hover:bg-[#2D6D76] text-white shadow-sm disabled:bg-[#E5EAE7] disabled:text-[#26363A]/40 disabled:shadow-none flex items-center justify-center transition-all flex-shrink-0"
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

      {/* Smart Viewport-Aware Floating Emoji Reaction Pill (above or below selected message) */}
      {activeMsgMenu?.id && reactionBarPos && (() => {
        const selectedMsg = messages.find((item) => String(item._id) === String(activeMsgMenu.id));
        if (!selectedMsg || selectedMsg.isDeleted) return null;
        const myReactions = new Set(
          (selectedMsg.reactions || [])
            .filter((r) => String(r.userId) === String(currentUserId))
            .map((r) => r.emoji)
        );
        return createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${reactionBarPos.left}px`,
              ...(reactionBarPos.openAbove
                ? { bottom: `${reactionBarPos.bottom}px` }
                : { top: `${reactionBarPos.top}px` }),
            }}
            className="z-[190] flex items-center gap-1 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-[#DCE6E3] dark:border-slate-700 px-2 py-1.5 shadow-[0_12px_32px_rgba(38,54,58,0.18)] animate-fadeIn"
          >
            {REACTION_EMOJIS.map((em) => {
              const active = myReactions.has(em);
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleReact(selectedMsg._id, em)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-base transition-transform hover:scale-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#66C7C0] ${active ? 'bg-[#EAF3F2] dark:bg-[#387E89]/30 ring-1 ring-[#387E89]/50 scale-110' : ''
                    }`}
                >
                  {em}
                </button>
              );
            })}
          </div>,
          document.body
        );
      })()}
      {previewMedia && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewMedia(null)}
          className="fixed inset-0 z-[210] bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl flex items-center justify-between gap-3 mb-3 text-white"
          >
            <p className="text-xs font-semibold truncate text-white/85">
              {previewMedia.fileName || 'Attachment'}
            </p>
            <div className="flex items-center gap-2">
              <a
                href={previewMedia.url}
                download={previewMedia.fileName || 'attachment'}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Save
              </a>
              <button
                type="button"
                onClick={() => setPreviewMedia(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                aria-label="Close attachment preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <img
            src={previewMedia.url}
            alt={previewMedia.fileName || 'attachment'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-2xl object-contain shadow-2xl border border-white/10"
          />
        </div>,
        document.body
      )}
    </div>
  );
}
