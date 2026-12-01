import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { BsCheckAll } from 'react-icons/bs';
import { BiChevronDown, BiTrash, BiTimer, BiMicrophone, BiX, BiPhoneCall, BiVideo, BiDotsVerticalRounded, BiPlus, BiSearch, BiLock, BiArrowBack, BiSend, BiCheck, BiSmile, BiVolumeMute, BiImages, BiCamera, BiMap, BiFile, BiBarChartAlt2, BiCalendarEvent, BiCheckSquare, BiPencil, BiWallet, BiAlarm, BiTime, BiJoystick, BiPhotoAlbum, BiShow } from 'react-icons/bi';
import AttachSheet from './AttachSheet';
const CameraCapture = React.lazy(() => import('./CameraCapture'));
import MediaPreview from './MediaPreview';
import api from './api';
import Avatar from './Avatar';
import MessageBubble from './MessageBubble';
import ForwardModal from './ForwardModal';
import { useModal } from './PromptModal';
import { useRealtime, sendSocket, isSocketOpen } from './socket';
import { getMe, getPicUrl, errMsg, humanDuration, startCall, formatListTime, shortFile } from './config';
import { THEME_CSS, resolveTheme, getAppTheme, themeVars, paintPage } from './theme';
import { Seal, SealButton, Logo, Tick } from './ui';
const KandySheet = React.lazy(() => import('./KandySheet'));
import Doodle from './Doodle';
import { startSharing } from './liveShare';
import { shownName, getNick, setNick, getDraft, setDraft } from './nick';
import { QuickReplyList, ToneSheet } from './Extras5UI';
import { t } from './i18n';
import { gifsAvailable as gifsOn, GallerySheet, InfoSheet, PollSheet, GroupSheet, ReactionsSheet, StickerPanel, MentionList, exportChatText } from './ChatSheets';
import { setActiveChat } from './notify';
import { useChatExtras } from './chatExtras';
import { useBackClose } from './backClose';
import { pushLogin } from './push';
import { playSound } from './sounds';
import { celebrationKind, playCelebration } from './celebrate';
import { dust } from './fx2';
import { glassify } from './glass';
import { arriveAvatar, leaveAvatar } from './shared';
import LockOpen from './LockOpen';
import EmojiPicker from './EmojiPicker';
import ProfileModal from './ProfileModal';
import { rainAll } from './fx';
import { CapsuleSheet, WhisperSheet, ReminderSheet, ExpenseSheet, BalancesSheet, ModeChip } from './PlusUI';


const DISAPPEAR_CHOICES = [
  { label: 'Off 🛑', value: 0 },
  { label: '10 Seconds 💣', value: 10 },
  { label: '1 Minute', value: 60 },
  { label: '1 Hour', value: 3600 },
  { label: '24 Hours', value: 86400 },
  { label: '7 Days', value: 604800 },
  { label: 'Custom Time ⏳', value: 'custom' },
];

const formatDateLabel = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatRec = (secs) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

function ChatView() {
  const { contactName } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [me, setMe] = useState(null);
  const [friendId, setFriendId] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [meta, setMeta] = useState(null);
  const [receiver, setReceiver] = useState(null);
  const [messages, setMessages] = useState([]);
  const [booting, setBooting] = useState(true);
  const [opening, setOpening] = useState(false);
  const contactRef = useRef('');
  const [notFound, setNotFound] = useState(false);
  const [unlocked, setUnlocked] = useState(true);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');

  const [newMessage, setNewMessage] = useState(() => getDraft(contactName));
  const [selectedFiles, setSelectedFiles] = useState([]);       // photos, videos, audio, documents waiting to be sent
  const [sendProg, setSendProg] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [isViewOnce, setIsViewOnce] = useState(false);
  const [viewOnceData, setViewOnceData] = useState(null);
  const [sending, setSending] = useState(false);

  const [showTopMenu, setShowTopMenu] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [reactionsFor, setReactionsFor] = useState(null);
  const docInputRef = useRef(null);
  const camInputRef = useRef(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [pinnedMsg, setPinnedMsg] = useState(null);
  const [showTone, setShowTone] = useState(false);
  const [showKandy, setShowKandy] = useState(false);
  const [quickReplies, setQuickReplies] = useState([]);
  const [slashQuery, setSlashQuery] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  const [showGallery, setShowGallery] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const [showDoodle, setShowDoodle] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [watching, setWatching] = useState(false);
  useEffect(() => { if (friendId) api.get('users/online-watch/').then((r) => setWatching((r.data || []).includes(friendId))).catch(() => {}); }, [friendId]);
  useEffect(() => { const t = setTimeout(() => { if (!editing) setDraft(contactName, newMessage); }, 400); return () => clearTimeout(t); }, [newMessage, contactName, editing]);
  const [nickTick, setNickTick] = useState(0);
  const [showCapsule, setShowCapsule] = useState(false);
  const [showWhisper, setShowWhisper] = useState(false);
  const [showExpense, setShowExpense] = useState(false);
  const [showBalances, setShowBalances] = useState(false);
  const [remindFor, setRemindFor] = useState(null);          // a message (or {} for a plain reminder)
  const [sendMode, setSendMode] = useState(null);           // { unlock_at } time capsule, or { whisper:[ids], names:[..] }
  const [infoMsg, setInfoMsg] = useState(null);
  const [panelTab, setPanelTab] = useState('emoji');
  const [mentionQuery, setMentionQuery] = useState(null);
  const [stamp, setStamp] = useState(0);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const [friendTyping, setFriendTyping] = useState(false);
  const [groupTyping, setGroupTyping] = useState({});
  const [tick, setTick] = useState(0);
  const [showCount, setShowCount] = useState(60);        // only the newest messages are drawn, older ones load on demand
  const msgSig = useRef('');
  const celebSeen = useRef(null);       // ids already looked at, so only NEW incoming greetings pop confetti

  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const prevMessagesLength = useRef(0);
  const isUserScrolling = useRef(false);
  const [showJump, setShowJump] = useState(false);       // the round 'go to newest' button
  const [unseen, setUnseen] = useState(0);               // new messages that arrived while you were reading older ones
  const mediaRecorderRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const cancelRecordRef = useRef(false);
  const audioChunksRef = useRef([]);
  const typingTimerRef = useRef(null);
  const lastTypingSent = useRef(0);
  const friendTypingTimer = useRef(null);
  const searchTimer = useRef(null);
  const photoInputRef = useRef(null);
  const inputRef = useRef(null);
  const caretRef = useRef(null);          // last cursor position in the message box (for emojis)
  const markedAt = useRef(0);
  const initToken = useRef(0);
  const statusSeen = useRef(new Map());   // my message id -> last tick status (to play the tick sound)
  const tickRef = useRef(0);
  const ids = useRef({});
  ids.current = { friendId, groupId, chatId: meta?.chat_id, me, locked: !!meta?.is_locked, unlocked };

  const appKey = getAppTheme();
  const T = meta && meta.theme && meta.theme !== 'default' ? resolveTheme(meta.theme) : resolveTheme(appKey);
  const [modal, ask] = useModal(T);
  const isGroupChat = !!groupId;
  const locked = !!meta?.is_locked && !unlocked;
  // the back button closes the search bar / emoji panel / attach menu first
  useBackClose(searchOpen, () => { setSearchOpen(false); setSearchQ(''); setSearchResults([]); });
  useBackClose(showEmoji, () => setShowEmoji(false));
  const extras = useChatExtras({ chatId: meta?.chat_id, ask, messagesLen: messages.length, T, theme: meta?.theme, onTheme: (v) => applyTheme(v) });

  useEffect(() => { setPinnedMsg(meta?.pinned_message || null); }, [meta?.chat_id, meta?.pinned_message?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get('quick-replies/').then((r) => setQuickReplies(r.data.replies || [])).catch(() => {}); }, []);

  // ------------------------------------------------------------- data loaders
  const fetchMeta = async () => {
    const { friendId: f, groupId: g } = ids.current;
    if (!f && !g) return null;
    try {
      const res = await api.get(g ? `chats/meta/?chat_id=${g}` : `chats/meta/?friend_id=${f}`);
      setMeta(res.data);
      setUnlocked(res.data.is_unlocked);
      return res.data;
    } catch (e) {
      if (e?.response?.status === 403 || e?.response?.status === 404) navigate('/home');
      return null;
    }
  };

  const fetchReceiver = async () => {
    const { friendId: f } = ids.current;
    if (!f) return;
    try {
      const res = await api.get(`users/${f}/`);
      setReceiver(res.data);
      const meId = ids.current.me?.id;
      if (meId != null && res.data.typing_with != null && Number(res.data.typing_with) === Number(meId)) setFriendTyping(true);
    } catch (e) { /* ignore */ }
  };

  const markRead = (list) => {
    const { friendId: f, groupId: g, me: mine } = ids.current;
    if (!mine || Date.now() - markedAt.current < 1500) return;
    if (g) {
      const need = list.some((m) => m.sender !== mine.id && m.message_type !== 'system' && !(m.read_by || []).includes(mine.id));
      if (need) { markedAt.current = Date.now(); api.post('messages/mark_group_read/', { chat_id: g }).catch(() => {}); }
    } else if (f) {
      const need = list.some((m) => m.sender === f && m.status !== 'read');
      if (need) { markedAt.current = Date.now(); api.post('messages/mark_as_read/', { sender_id: f }).catch(() => {}); }
    }
  };

  const fetching = useRef(false);
  const fetchAgain = useRef(false);
  const fetchMessages = async () => {
    const { friendId: f, groupId: g, locked: isLocked, unlocked: isUnlocked } = ids.current;
    if (!f && !g) return;
    if (isLocked && !isUnlocked) return;
    // one request at a time: on a slow connection the 2-second poll must not stack up requests (that is what made the chat hang)
    if (fetching.current) { fetchAgain.current = true; return; }
    fetching.current = true;
    try {
      // only the newest messages are fetched (a long chat is not re-downloaded every few seconds); "Load older" raises the limit
      const lim = Math.max(200, showCount + 120);
      const res = await api.get(g ? `messages/?chat=${g}&limit=${lim}` : `messages/?receiver=${f}&limit=${lim}`);
      if (ids.current.friendId !== f || ids.current.groupId !== g) return;     // you opened another chat meanwhile: this answer is stale
      if (Array.isArray(res.data)) {
        const sig = JSON.stringify(res.data);
        if (sig === msgSig.current) return;                // nothing changed: skip the re-render
        msgSig.current = sig;
        setMessages(res.data);
        markRead(res.data);
        // a friend's "Happy Birthday" / "Congrats" arriving while the chat is open: confetti (not for old history)
        const mineNow = ids.current.me?.id;
        if (celebSeen.current === null) celebSeen.current = new Set(res.data.map((m) => m.id));
        else {
          let party = null;
          res.data.forEach((m) => {
            if (celebSeen.current.has(m.id)) return;
            celebSeen.current.add(m.id);
            const kind = m.sender !== mineNow && m.message_type === 'text' && !m.time_lock ? celebrationKind(m.content) : null;
            if (kind) party = kind;
          });
          if (party) playCelebration(party);
        }
        // double-tick / blue-tick sound when one of MY messages is delivered or read
        const mineId = ids.current.me?.id;
        if (mineId != null && !g) {
          let ticked = false;
          res.data.forEach((m) => {
            if (m.sender !== mineId) return;
            const old = statusSeen.current.get(m.id);
            if (old && old !== m.status && m.status !== 'sent') ticked = true;
            statusSeen.current.set(m.id, m.status);
          });
          if (ticked) playSound('tick');
        }
      }
    } catch (e) {
      if (e?.response?.status === 423) setUnlocked(false);
    } finally {
      fetching.current = false;
      if (fetchAgain.current) { fetchAgain.current = false; setTimeout(() => latest.current.fetchMessages(), 0); }
    }
  };

  // keep latest versions for timers / socket handlers
  const latest = useRef({});
  latest.current = { fetchMeta, fetchReceiver, fetchMessages };

  // ------------------------------------------------------------ boot a chat
  useEffect(() => {
    const myToken = ++initToken.current;
    setBooting(true);
    setNotFound(false);
    setMessages([]);
    msgSig.current = '';
    celebSeen.current = null;
    setShowCount(60);
    setMeta(null);
    setReceiver(null);
    setFriendId(null);
    setGroupId(null);
    setUnlocked(true);
    setPinEntry('');
    setPinError('');
    setReplyingTo(null);
    setEditing(null);
    setSearchOpen(false);
    prevMessagesLength.current = 0;
    isUserScrolling.current = false;
    statusSeen.current = new Map();

    (async () => {
      try {
        const meData = await getMe();
        pushLogin(meData.id);
        let fid = location.state?.friendId ?? null;
        let gid = location.state?.chatId ?? null;
        if (!fid && !gid) {
          const r = await api.get(`users/?search=${encodeURIComponent(contactName)}`);
          const u = (Array.isArray(r.data) ? r.data : []).find((x) => x.username === contactName);
          if (u) fid = u.id;
          else {
            const ov = await api.get('chats/overview/');
            const g = ((ov.data && ov.data.groups) || []).find((x) => x.group_name === contactName);
            if (g) gid = g.chat_id;
          }
        }
        if (myToken !== initToken.current) return;
        if (!fid && !gid) { setNotFound(true); setBooting(false); return; }
        setMe(meData);
        setFriendId(fid);
        setGroupId(gid);
        ids.current = { ...ids.current, friendId: fid, groupId: gid, me: meData };
        if (fid) latest.current.fetchReceiver();      // friend details load alongside the chat info, not after it
        const m = await latest.current.fetchMeta();
        if (myToken !== initToken.current) return;
        if (m) {
          setActiveChat(m.chat_id);
          if (m.is_unlocked) {
            ids.current = { ...ids.current, chatId: m.chat_id, locked: m.is_locked, unlocked: true };
            await latest.current.fetchMessages();
          }
        }
        setBooting(false);
      } catch (e) {
        if (myToken === initToken.current) { setNotFound(true); setBooting(false); }
      }
    })();
  }, [contactName, location.key]);

  // leaving the chat: stop mic, relock, clear typing, clear active chat
  useEffect(() => () => {
    cancelRecordRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch (e) { /* ignore */ }
    }
    clearInterval(recordingIntervalRef.current);
    clearTimeout(typingTimerRef.current);
    clearTimeout(friendTypingTimer.current);
    setActiveChat(null);
    const { chatId, locked: wasLocked, friendId: f, groupId: g } = ids.current;
    if (wasLocked && chatId) api.post('chats/relock/', { chat_id: chatId }).catch(() => {});
    try {
      if (g) sendSocket({ type: 'typing', chat_id: g, is_typing: false });
      else if (f && !sendSocket({ type: 'typing', to: f, is_typing: false })) api.post('users/stop_typing/').catch(() => {});
    } catch (e) { /* ignore */ }
  }, []);

  // "Load older" asked for more than we have downloaded: fetch a bigger slice
  useEffect(() => { if (showCount > 60) { msgSig.current = ''; latest.current.fetchMessages(); } }, [showCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------- polling
  useEffect(() => {
    const interval = setInterval(() => {
      tickRef.current += 1;
      if (document.hidden) return;                              // app in the background: no polling
      if (!window.__chatManagerMounted && tickRef.current % 8 === 0) api.post('users/heartbeat/').catch(() => {});
      const open = isSocketOpen();
      if (!open || tickRef.current % 5 === 0) {
        latest.current.fetchMessages();
        if (!open) latest.current.fetchReceiver();
      }
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // ------------------------------------------------------------- realtime
  useRealtime((evt) => {
    const cur = ids.current;
    switch (evt.event) {
      case '_open':
        latest.current.fetchMeta().then(() => latest.current.fetchMessages());
        latest.current.fetchReceiver();
        break;
      case 'message':
        if (cur.chatId && Number(evt.chat_id) === Number(cur.chatId)) {
          latest.current.fetchMessages();
          if (evt.action === 'new' && evt.sender_id === cur.friendId) setFriendTyping(false);
        }
        break;
      case 'read':
        if (cur.friendId && evt.reader_id === cur.friendId) latest.current.fetchMessages();
        break;
      case 'rain':
        if (cur.chatId && Number(evt.chat_id) === Number(cur.chatId) && Number(evt.from_id) !== Number(localStorage.getItem('user_id'))) rainAll(evt.emoji);
        break;
      case 'group_read':
        if (cur.chatId && Number(evt.chat_id) === Number(cur.chatId)) latest.current.fetchMessages();
        break;
      case 'chat_updated':
        if (cur.chatId && Number(evt.chat_id) === Number(cur.chatId)) { latest.current.fetchMeta().then(() => latest.current.fetchMessages()); }
        break;
      case 'blocklist': case 'friends_changed':
        latest.current.fetchMeta();
        break;
      case 'presence':
        if (cur.friendId && evt.user_id === cur.friendId) setReceiver((p) => (p ? { ...p, is_online: evt.is_online } : p));
        break;
      case 'typing':
        if (cur.groupId && Number(evt.chat_id) === Number(cur.groupId)) {
          setGroupTyping((p) => {
            const n = { ...p };
            if (evt.is_typing) n[evt.from_name] = Date.now(); else delete n[evt.from_name];
            return n;
          });
        } else if (cur.friendId && evt.from_id === cur.friendId && !evt.chat_id) {
          clearTimeout(friendTypingTimer.current);
          if (evt.is_typing) {
            setFriendTyping(true);
            friendTypingTimer.current = setTimeout(() => setFriendTyping(false), 4000);
          } else setFriendTyping(false);
        }
        break;
      default:
        break;
    }
  });

  useEffect(() => {
    if (!Object.keys(groupTyping).length) return undefined;
    const t = setInterval(() => {
      setGroupTyping((p) => {
        const now = Date.now();
        const n = {};
        Object.entries(p).forEach(([k, v]) => { if (now - v < 4000) n[k] = v; });
        return Object.keys(n).length === Object.keys(p).length ? p : n;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [groupTyping]);

  // when the friend polled-typing fallback sets friendTyping, clear it later
  useEffect(() => {
    if (!friendTyping) return undefined;
    const t = setTimeout(() => setFriendTyping(false), 4500);
    return () => clearTimeout(t);
  }, [friendTyping]);

  // 1-second ticker only while disappearing messages are on (hides expired messages instantly)
  const dTime = meta?.disappearing_time || 0;
  useEffect(() => {
    if (!dTime) return undefined;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [dTime]);

  // screenshot alert (direct chats)
  useEffect(() => {
    const onKey = (e) => {
      if (!friendId || groupId) return;
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && (e.code === 'Digit3' || e.code === 'Digit4'))) {
        api.post('messages/screenshot_alert/', { receiver_id: friendId }).catch(() => {});
      }
    };
    window.addEventListener('keyup', onKey);
    return () => window.removeEventListener('keyup', onKey);
  }, [friendId, groupId]);

  // ------------------------------------------------------------- scrolling
  const handleScroll = () => {
    if (chatContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
      isUserScrolling.current = scrollHeight - scrollTop - clientHeight > 100;
      const far = scrollHeight - scrollTop - clientHeight > 320;
      setShowJump((v) => (v === far ? v : far));
      if (!far) setUnseen(0);
    }
  };

  // Scrolls ONLY the messages box (not the whole page), so the input never gets pushed off screen.
  const scrollToBottom = (smooth = true) => {
    const el = chatContainerRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (messages.length > prevMessagesLength.current) {
      const first = prevMessagesLength.current === 0;
      if (first || !isUserScrolling.current) scrollToBottom(!first);
      else setUnseen((u) => u + (messages.length - prevMessagesLength.current));
    }
    prevMessagesLength.current = messages.length;
  }, [messages]);

  const jumpTo = (id) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) {
      if (showCount < 100000) { setShowCount(100000); setTimeout(() => jumpTo(id), 120); return; }   // it was an older message: draw everything, then jump
      ask({ type: 'alert', title: 'Message not found in this chat' }); return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(id);
    setTimeout(() => setHighlightId(null), 2200);
  };

  // ------------------------------------------------------------- typing
  const sendTyping = (isTyping) => {
    const { friendId: f, groupId: g } = ids.current;
    if (g) { sendSocket({ type: 'typing', chat_id: g, is_typing: isTyping }); return; }
    if (!f) return;
    if (!sendSocket({ type: 'typing', to: f, is_typing: isTyping })) {
      if (isTyping) api.post('users/typing/', { receiver_id: f }).catch(() => {});
      else api.post('users/stop_typing/').catch(() => {});
    }
  };
  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    if (isGroupChat) {
      const m = e.target.value.slice(0, e.target.selectionStart).match(/(^|\s)@([\w.\-]*)$/);
      setMentionQuery(m ? m[2] : null);
    }
    const sl = e.target.value.match(/^\/(\w*)$/);                  // "/busy" -> quick reply suggestions
    setSlashQuery(sl && quickReplies.length ? sl[1] : null);
    if (Date.now() - lastTypingSent.current > 1500) { lastTypingSent.current = Date.now(); sendTyping(true); }
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => { lastTypingSent.current = 0; sendTyping(false); }, 1800);
  };

  const pickMention = (name) => {
    const pos = caretRef.current == null ? newMessage.length : Math.min(caretRef.current, newMessage.length);
    const before = newMessage.slice(0, pos).replace(/@([\w.\-]*)$/, `@${name} `);
    setNewMessage(before + newMessage.slice(pos));
    caretRef.current = before.length;
    setMentionQuery(null);
    setTimeout(() => inputRef.current && inputRef.current.focus(), 30);
  };

  // emoji button: put the emoji where the cursor was (or at the end)
  const insertEmoji = (emoji) => {
    const pos = caretRef.current == null ? newMessage.length : Math.min(caretRef.current, newMessage.length);
    setNewMessage(newMessage.slice(0, pos) + emoji + newMessage.slice(pos));
    caretRef.current = pos + emoji.length;
  };
  const toggleEmoji = () => {
    setShowAttach(false);
    if (!showEmoji && inputRef.current) inputRef.current.blur();    // hide the keyboard, show the emojis
    setShowEmoji(!showEmoji);
  };

  // desktop: Enter = send, Shift+Enter = new line. Phone: Enter = new line
  const onComposerKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      sendMessage(e);
    }
  };

  // auto-grow the composer textarea (max 120px)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [newMessage, isRecording]);

  // ------------------------------------------------------------- sending
  const handleSendError = async (error, fallback) => {
    if (error?.response?.status === 423) { setUnlocked(false); return; }
    await ask({ type: 'alert', title: errMsg(error, fallback) });
    fetchMeta();
  };

  const submitEdit = async () => {
    const text = newMessage.trim();
    if (!text || !editing) return;
    setSending(true);
    try {
      await api.post(`messages/${editing.id}/edit/`, { content: text });
      setEditing(null);
      setNewMessage('');
      fetchMessages();
    } catch (error) { await handleSendError(error, 'Edit failed'); }
    setSending(false);
  };

  const sendMessage = async (e, customContent = null, msgType = 'text') => {
    if (e) e.preventDefault();
    if (sending) return;
    if (editing) { submitEdit(); return; }
    let content = customContent != null ? customContent : newMessage;
    if (!content.trim() && selectedFiles.length === 0) return;

    // every picked file goes out as its own message; the typed text / reply rides on the first one
    const jobs = selectedFiles.length ? selectedFiles : [null];
    const keepKeyboard = !!inputRef.current && document.activeElement === inputRef.current;   // keyboard was open
    const typed = customContent == null ? newMessage : null;
    if (typed !== null) { setNewMessage(''); clearTimeout(typingTimerRef.current); }          // empty the box at once, not after the network
    setSending(true);
    try {
      for (let i = 0; i < jobs.length; i += 1) {
        const f = jobs[i];
        const first = i === 0;
        const text = first ? content : '';
        const formData = new FormData();
        if (groupId) formData.append('chat', groupId);
        else formData.append('receiver', friendId);
        const body = isViewOnce ? `[VIEW_ONCE]${text}` : text;
        if (body.trim()) formData.append('content', body);
        if (f) formData.append('file_url', shortFile(f));
        if (msgType !== 'text' && first) formData.append('message_type', msgType);
        if (replyingTo && first) formData.append('reply_to', replyingTo.id);
        if (sendMode?.unlock_at) formData.append('unlock_at', sendMode.unlock_at);
        if (sendMode?.timelock) { formData.append('time_lock', '1'); if (sendMode.relock) formData.append('time_lock_relock', '1'); }
        if (sendMode?.whisper) sendMode.whisper.forEach((id) => formData.append('whisper_to', id));
        if (jobs.length > 1) setSendProg(`${i + 1}/${jobs.length}`);

        const response = await api.post('messages/', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        if (response?.data) {
          setMessages((prev) => (prev.some((m) => m.id === response.data.id) ? prev : [...prev, response.data]));
          statusSeen.current.set(response.data.id, response.data.status);
          if (celebSeen.current) celebSeen.current.add(response.data.id);
          const kind = msgType === 'text' && first && !sendMode?.unlock_at ? celebrationKind(text) : null;
          if (kind) playCelebration(kind);
        }
        if (f) setSelectedFiles((prev) => prev.slice(1));          // this one is sent: the rest stay for a retry
        if (first) { setNewMessage(''); setReplyingTo(null); }
      }
      playSound('send');
      setStamp((k) => k + 1);
      setMentionQuery(null);
      setShowEmoji(false);
      caretRef.current = null;
      setNewMessage('');
      setSelectedFiles([]);
      setReplyingTo(null);
      setIsViewOnce(false);
      setSendMode(null);
      clearTimeout(typingTimerRef.current);
      sendTyping(false);
      isUserScrolling.current = false;
      setTimeout(() => scrollToBottom(true), 100);
    } catch (error) {
      if (typed !== null) setNewMessage((cur) => cur || typed);                                // failed: give the text back
      await handleSendError(error, 'Failed to send message!');
    }
    setSendProg('');
    setSending(false);
    if (keepKeyboard) setTimeout(() => inputRef.current && inputRef.current.focus(), 0);       // keep the keyboard up for the next message
  };

  // pick several files at once (photos, videos, audio, documents); they are added to what is already waiting
  const MAX_FILES = 10;
  const addFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    setShowAttach(false);
    if (!picked.length) return;
    const room = MAX_FILES - selectedFiles.length;
    if (picked.length > room) ask({ type: 'alert', title: `You can send up to ${MAX_FILES} files at once` });
    setSelectedFiles((prev) => [...prev, ...picked.slice(0, Math.max(room, 0))]);
  };

  const shareLocation = () => {
    setShowAttach(false);
    if (!navigator.geolocation) { ask({ type: 'alert', title: 'Geolocation is not supported by your browser' }); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const { latitude, longitude } = position.coords;
      sendMessage(null, `https://www.google.com/maps?q=${latitude},${longitude}`, 'location');
    }, () => ask({ type: 'alert', title: 'Unable to retrieve your location' }));
  };

  // ------------------------------------------------------------- voice notes
  const sendAudioMessage = async (blob) => {
    const formData = new FormData();
    if (groupId) formData.append('chat', groupId);
    else formData.append('receiver', friendId);
    formData.append('voice_note', blob, `voice.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    formData.append('message_type', 'audio');
    if (replyingTo) formData.append('reply_to', replyingTo.id);
    setReplyingTo(null);
    try {
      const response = await api.post('messages/', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (response?.data) {
        setMessages((prev) => (prev.some((m) => m.id === response.data.id) ? prev : [...prev, response.data]));
        statusSeen.current.set(response.data.id, response.data.status);
      }
      playSound('send');
      setTimeout(() => scrollToBottom(true), 100);
    } catch (error) { await handleSendError(error, 'Failed to send audio!'); }
  };

  // Hold the mic: it records while you hold. Let go to send, slide left to cancel. A quick tap still starts hands-free recording.
  const [slide, setSlide] = useState(0);
  const [holding, setHolding] = useState(false);
  const buzz = (p) => { if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } } };
  const micDown = (e) => {
    if (e.button > 0 || isRecording) return;
    const h = { t0: Date.now(), x0: e.clientX, slid: false };
    setHolding(true); setSlide(0); buzz(14);
    startRecording();
    const mv = (ev) => {
      const dx = Math.max(-150, Math.min(0, ev.clientX - h.x0));
      setSlide(dx);
      if (dx < -90 && !h.slid) { h.slid = true; buzz([10, 30, 10]); } else if (dx > -70 && h.slid) { h.slid = false; buzz(8); }
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setHolding(false); setSlide(0);
      if (Date.now() - h.t0 < 450) return;                  // a tap: keep recording hands-free
      if (h.slid) { buzz([30, 40, 30]); cancelRecording(); } else { buzz(12); sendRecording(); }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm'
        : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      setIsRecording(true);
      setRecordingTime(0);
      cancelRecordRef.current = false;
      recordingIntervalRef.current = setInterval(() => setRecordingTime((p) => p + 1), 1000);
      recorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunksRef.current.push(ev.data); };
      recorder.onstop = () => {
        clearInterval(recordingIntervalRef.current);
        stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        if (cancelRecordRef.current) return;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) sendAudioMessage(blob);
      };
      recorder.start(200);
    } catch (err) {
      ask({ type: 'alert', title: 'Microphone permission denied machan! Browser settings-la check pannu.' });
    }
  };
  const cancelRecording = () => {
    cancelRecordRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
  };
  const sendRecording = () => {
    cancelRecordRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
  };

  // ------------------------------------------------------------- message actions
  const onReact = async (msg, emoji) => {
    try { await api.post(`messages/${msg.id}/react/`, { emoji }); fetchMessages(); } catch (e) { /* ignore */ }
  };

  // delete with undo
  const pendingRef = useRef(null);
  const [pendingDel, setPendingDel] = useState(null);
  const [hiddenIds, setHiddenIds] = useState(() => new Set());
  const flushPending = () => { const p = pendingRef.current; if (p) { clearTimeout(p.timer); pendingRef.current = null; p.commit(); } };
  const undoDelete = () => {
    const p = pendingRef.current; if (!p) return;
    clearTimeout(p.timer); pendingRef.current = null;
    setHiddenIds((h) => { const n = new Set(h); n.delete(p.id); return n; });
    setPendingDel(null);
    if (navigator.vibrate) { try { navigator.vibrate([20, 40, 20]); } catch (e) { /* ignore */ } }
  };
  useEffect(() => {                         // shake the phone = undo
    if (!pendingDel) return undefined;
    let last = 0;
    const onMotion = (e) => {
      const a = e.accelerationIncludingGravity; if (!a) return;
      const g = Math.abs(a.x || 0) + Math.abs(a.y || 0) + Math.abs(a.z || 0);
      const now = Date.now();
      if (g > 38 && now - last > 600) { last = now; undoDelete(); }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [pendingDel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { flushPending(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onDelete = async (msg) => {
    const isSender = msg.sender === me?.id;
    const choices = [];
    if (isSender) choices.push({ label: '🗑 Delete for Everyone', value: 'everyone' });
    choices.push({ label: 'Delete for Me', value: 'me' });
    const v = await ask({ type: 'choice', title: 'Message Options', choices });
    if (!v) return;
    try {
      // It crumbles away now, but is only really deleted after 6 seconds: tap Undo or shake the phone to bring it back.
      await dust(document.getElementById(`msg-${msg.id}`));
      flushPending();
      const commit = async () => {
        try {
          if (v === 'everyone') await api.patch(`messages/${msg.id}/`, { is_deleted: true });
          else await api.post(`messages/${msg.id}/hide/`);
          setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Delete failed') }); }
        setPendingDel((p) => (p && p.id === msg.id ? null : p));
        setHiddenIds((h) => { const n = new Set(h); n.delete(msg.id); return n; });
      };
      const timer = setTimeout(() => { pendingRef.current = null; commit(); }, 6000);
      pendingRef.current = { id: msg.id, timer, commit };
      setHiddenIds((h) => new Set(h).add(msg.id));
      setPendingDel({ id: msg.id });
      playSound('delete');
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Delete failed') }); }
  };

  // the pinned message lives on the server, so every member sees the same one
  const onPin = async (msg) => {
    const unpin = !!(pinnedMsg && pinnedMsg.id === msg.id);
    try {
      await api.post('chats/pin-message/', { chat_id: meta.chat_id, message_id: unpin ? null : msg.id });
      setPinnedMsg(unpin ? null : { id: msg.id, content: msg.content, message_type: msg.message_type, file_name: msg.file_name });
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Could not pin') }); }
  };

  const onEdit = (msg) => {
    setEditing(msg);
    setReplyingTo(null);
    setNewMessage(msg.content || '');
    setTimeout(() => inputRef.current && inputRef.current.focus(), 50);
  };

  const onCopy = async (msg) => {
    try { await navigator.clipboard.writeText((msg.content || '').replace('[VIEW_ONCE]', '')); } catch (e) { /* ignore */ }
  };

  // seen-by (groups) and message info (direct) share one screen
  const onSeenBy = (msg) => setInfoMsg(msg);

  const onStar = async (msg) => {
    try {
      const r = await api.post('messages/star/', { message_id: msg.id });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_starred: !!r.data.starred } : m)));
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Could not star this message') }); }
  };

  const onVote = async (optionId) => {
    try {
      const r = await api.post('polls/vote/', { option_id: optionId });
      if (r.data && r.data.id) setMessages((prev) => prev.map((m) => (m.id === r.data.id ? r.data : m)));
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Could not vote') }); }
  };

  // locked message: stays open after they unlock it, or locks again every time they leave the chat
  const chooseLockMode = async () => {
    setShowAttach(false);
    if (sendMode?.timelock) { setSendMode(null); return; }
    const v = await ask({ type: 'choice', title: 'Locked message', message: 'They open it by typing the time it was sent, like 1230.', choices: [
      { label: '🔓 Stays open once they unlock it', value: 'stay' },
      { label: '🔒 Locks again when they leave the chat', value: 'relock' }] });
    if (!v) return;
    setSendMode({ timelock: true, relock: v === 'relock' });
    setTimeout(() => inputRef.current && inputRef.current.focus(), 80);
  };

  // "lock again" messages close when I leave this chat or put the app in the background
  const relockRef = useRef(() => {});
  relockRef.current = () => {
    const mineId = Number(localStorage.getItem('user_id'));
    if (!meta?.chat_id || !messages.some((m) => m.time_lock_relock && m.time_lock && !m.masked && m.sender !== mineId)) return;
    api.post('messages/time_relock/', { chat_id: meta.chat_id }).catch(() => {});
    setMessages((prev) => prev.map((m) => (m.time_lock_relock && m.time_lock && m.sender !== mineId
      ? { ...m, masked: 'timelock', content: '', file_url: null, voice_note: null, file_name: null } : m)));
  };
  useEffect(() => {
    const onHide = () => { if (document.hidden) relockRef.current(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); relockRef.current(); };
  }, []);

  const createExpense = async (payload) => {
    const r = await api.post('expenses/create/', { chat_id: meta.chat_id, ...payload });
    if (r.data && r.data.id) setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data]));
    playSound('send');
    setShowExpense(false);
    setTimeout(() => scrollToBottom(true), 100);
  };

  const onSettle = async (expenseId, userId) => {
    try {
      const r = await api.post('expenses/settle/', { expense_id: expenseId, user_id: userId });
      if (r.data && r.data.id) setMessages((prev) => prev.map((m) => (m.id === r.data.id ? r.data : m)));
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Could not update') }); }
  };

  const createReminder = async ({ text, remind_at }) => {
    await api.post('reminders/create/', { chat_id: meta.chat_id, text, remind_at, message_id: remindFor?.id });
    setRemindFor(null);
    ask({ type: 'alert', title: 'Reminder set', message: 'Both of you will get it at that time.' });
  };

  const createPoll = async (payload) => {
    try {
      const r = await api.post('polls/create/', { chat_id: meta.chat_id, ...payload });
      if (r.data && r.data.id) setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data]));
      playSound('send');
      setTimeout(() => scrollToBottom(true), 100);
      return true;
    } catch (e) { await handleSendError(e, 'Could not create the poll'); return false; }
  };

  const watchToggle = async () => {
    try {
      const r = await api.post('users/online-watch/', { user_id: friendId, on: !watching });
      const on = (r.data || []).includes(friendId);
      setWatching(on);
      if (on) ask({ type: 'alert', title: 'Done', message: `You will get one notification when ${contactName} is next online.` });
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };
  const nicknameMenu = async () => {
    const v = await ask({ type: 'prompt', title: `Nickname for ${contactName}`, message: 'Only you see it. Leave empty to remove.', initial: getNick(contactName), maxLength: 30, okText: 'Save' });
    if (v === null || v === undefined || v === false) return;
    setNick(contactName, String(v).trim());
    setNickTick((n) => n + 1);
  };
  const createChecklist = async (payload) => {
    try {
      const r = await api.post('checklist/create/', { chat_id: meta.chat_id, ...payload });
      if (r.data && r.data.id) setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data]));
      setTimeout(() => scrollToBottom(true), 100);
      return true;
    } catch (e) { await handleSendError(e, 'Could not create the checklist'); return false; }
  };
  const startLive = () => {
    setShowAttach(false);
    if (!navigator.geolocation) { ask({ type: 'alert', title: 'Geolocation is not supported by your browser' }); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const r = await api.post('live/start/', { chat_id: meta.chat_id, lat: pos.coords.latitude, lng: pos.coords.longitude, minutes: 60 });
        if (r.data && r.data.id) { setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data])); startSharing(r.data.id); }
        setTimeout(() => scrollToBottom(true), 100);
      } catch (e) { await handleSendError(e, 'Could not share live location'); }
    }, () => ask({ type: 'alert', title: 'Unable to retrieve your location' }));
  };
  const pickLocation = async () => {
    const v = await ask({ type: 'choice', title: 'Share location', choices: [{ label: '📍 Current location', value: 'now' }, { label: '🔴 Live location (1 hour)', value: 'live' }] });
    if (v === 'now') shareLocation(); else if (v === 'live') startLive();
  };
  const pickSendLater = async () => {
    const v = await ask({ type: 'choice', title: 'Send later', choices: [
      { label: '⏰ Schedule message', value: 'schedule' }, { label: '⏳ Time capsule', value: 'capsule' }, { label: '🔒 Locked message', value: 'lock' }] });
    if (v === 'schedule') extras.openSchedule(newMessage, () => setNewMessage(''));
    else if (v === 'capsule') setShowCapsule(true);
    else if (v === 'lock') chooseLockMode();
  };
  const startGame = async () => {
    setShowAttach(false);
    const kind = await ask({ type: 'choice', title: isGroupChat ? 'Play with the group' : 'Play a game', choices: isGroupChat
      ? [{ label: '🎲 Ludo (2-4 players)', value: 'ludo' }, { label: '🤔 Would you rather', value: 'wyr' }, { label: '👀 Most likely to', value: 'mlt' }, { label: '🪨📄✂️ Group rock paper scissors', value: 'grps' }, { label: '🔢 Guess the number', value: 'gnum' }, { label: '🎡 Truth or dare spinner', value: 'gspin' }]
      : [{ label: '🎲 Ludo', value: 'ludo' }, { label: '❌⭕ Tic-tac-toe', value: 'ttt' }, { label: '🪨📄✂️ Rock paper scissors', value: 'rps' }, { label: '🤔 Would you rather', value: 'wyr' }, { label: '🔢 Guess the number', value: 'gnum' }] });
    if (!kind) return;
    try {
      const r = await api.post('games/create/', { chat_id: meta.chat_id, kind });
      if (r.data && r.data.id) setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data]));
      setTimeout(() => scrollToBottom(true), 100);
    } catch (e) { await handleSendError(e, 'Could not start the game'); }
  };
  const createAlbum = async () => {
    const title = await ask({ type: 'prompt', title: 'New photo album', message: 'Everybody in this chat can add photos. It disappears after 24 hours.', initial: '', maxLength: 60, okText: 'Create' });
    if (title === null || title === undefined || title === false) return;
    try {
      const r = await api.post('albums/create/', { chat_id: meta.chat_id, title });
      if (r.data && r.data.id) setMessages((prev) => (prev.some((m) => m.id === r.data.id) ? prev : [...prev, r.data]));
      setTimeout(() => scrollToBottom(true), 100);
    } catch (e) { await handleSendError(e, 'Could not create the album'); }
  };
  const onAlbumChanged = (m) => setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));

  const sendSticker = (emoji) => sendMessage(null, `[STICKER]${emoji}`);
  const sendGif = (url) => sendMessage(null, `[GIF]${url}`);

  const closeViewOnce = async () => {
    if (!viewOnceData) return;
    const msgId = viewOnceData.id;
    setViewOnceData(null);
    localStorage.setItem(`viewed_once_${msgId}`, 'true');
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    try {
      if (groupId) await api.post(`messages/${msgId}/hide/`);
      else await api.delete(`messages/${msgId}/`);
    } catch (err) {
      try { await api.post(`messages/${msgId}/hide/`); } catch (e) { /* ignore */ }
    }
  };

  // ------------------------------------------------------------- search
  const doSearch = (q) => {
    setSearchQ(q);
    clearTimeout(searchTimer.current);
    if (!q.trim() || !meta) { setSearchResults([]); return; }
    searchTimer.current = setTimeout(async () => {
      try {
        const r = await api.get(`messages/search/?chat_id=${meta.chat_id}&q=${encodeURIComponent(q)}`);
        setSearchResults(Array.isArray(r.data) ? r.data : []);
      } catch (e) { setSearchResults([]); }
    }, 300);
  };

  // ------------------------------------------------------------- lock screen
  const submitPin = async (e) => {
    e.preventDefault();
    setPinError('');
    try {
      await api.post('chats/unlock/', { chat_id: meta.chat_id, pin: pinEntry });
      setPinEntry('');
      setOpening(true);                                                // the padlock opens before the chat appears
      await new Promise((r) => setTimeout(r, window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700));
      setOpening(false);
      ids.current = { ...ids.current, unlocked: true };
      setUnlocked(true);
      await fetchMeta();
      await fetchMessages();
    } catch (err) {
      const d = err?.response?.data;
      if (err?.response?.status === 429) setPinError(errMsg(err, 'Too many attempts. Konjam neram kazhichu try pannunga.'));
      else setPinError(`❌ Incorrect PIN${d?.attempts_left != null ? ` (${d.attempts_left} attempts left)` : ''}`);
      setPinEntry('');
    }
  };

  const forgotPin = async () => {
    const pw = await ask({ type: 'prompt', title: 'Forgot PIN? Enter your account password to remove this chat lock', inputType: 'password', placeholder: 'Account password' });
    if (!pw) return;
    try {
      await api.post('chats/lock_reset/', { chat_id: meta.chat_id, password: pw });
      setPinEntry('');
      ids.current = { ...ids.current, unlocked: true };
      setUnlocked(true);
      await fetchMeta();
      await fetchMessages();
    } catch (err) { setPinError(errMsg(err, 'Could not reset')); }
  };

  // ------------------------------------------------------------- menu actions
  const askPin = (title) => ask({ type: 'prompt', title, inputType: 'password', maxLength: 4, placeholder: '••••' });

  const lockMenu = async () => {
    if (!meta) return;
    if (!meta.is_locked) {
      const pin = await askPin('Set a 4-digit PIN 🔒');
      if (pin == null) return;
      if (!/^\d{4}$/.test(pin)) { ask({ type: 'alert', title: 'PIN must be exactly 4 digits' }); return; }
      try { await api.post('chats/lock/', { chat_id: meta.chat_id, pin }); await fetchMeta(); ask({ type: 'alert', title: 'Chat locked 🔐' }); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
      return;
    }
    const what = await ask({ type: 'choice', title: 'Chat Lock', choices: [{ label: '🔁 Change PIN', value: 'change' }, { label: '🔓 Remove lock', value: 'remove' }] });
    if (!what) return;
    const oldPin = await askPin('Enter current PIN');
    if (oldPin == null) return;
    let pin = '';
    if (what === 'change') {
      pin = await askPin('Enter NEW 4-digit PIN');
      if (pin == null) return;
      if (!/^\d{4}$/.test(pin)) { ask({ type: 'alert', title: 'PIN must be exactly 4 digits' }); return; }
    }
    try {
      await api.post('chats/lock/', { chat_id: meta.chat_id, old_pin: oldPin, pin });
      await fetchMeta();
      ask({ type: 'alert', title: what === 'change' ? 'PIN changed ✅' : 'Lock removed 🔓' });
    } catch (e) {
      const d = e?.response?.data;
      ask({ type: 'alert', title: `${errMsg(e, 'Failed')}${d?.attempts_left != null ? ` (${d.attempts_left} attempts left)` : ''}` });
    }
  };

  const disappearingMenu = async () => {
    if (!meta) return;
    let v = await ask({ type: 'choice', title: 'Disappearing messages', current: meta.disappearing_time, choices: DISAPPEAR_CHOICES });
    if (v == null) return;
    if (v === 'custom') {
      const s = await ask({ type: 'prompt', title: 'Enter seconds (e.g. 3600 = 1 hour)', inputType: 'number', maxLength: 8, initial: '3600' });
      if (s == null) return;
      v = parseInt(s, 10);
      if (!v || v < 1) { ask({ type: 'alert', title: 'Enter a valid number' }); return; }
    }
    try {
      await api.post('chats/disappearing/', { chat_id: meta.chat_id, seconds: v });
      await fetchMeta();
      await fetchMessages();
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const applyTheme = async (v) => {
    if (!meta) return;
    try { await api.post('chats/theme/', { chat_id: meta.chat_id, theme: v }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const toggleSetting = async (key) => {
    try { await api.post('chats/settings/', { chat_id: meta.chat_id, [key]: !meta[key] }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const clearChat = async () => {
    const hasStarred = messages.some((m) => m.is_starred);
    const hasPinned = !!pinnedMsg;
    let keep = false;
    if (hasStarred || hasPinned) {
      // starred / pinned messages: let the user decide whether they go too
      const what = hasStarred && hasPinned ? 'starred and pinned' : (hasStarred ? 'starred' : 'pinned');
      const v = await ask({
        type: 'choice',
        title: 'Clear this chat?',
        message: `You have ${what} messages in this chat. Should they be deleted too?`,
        choices: [
          { label: `Keep ${what} messages`, value: 'keep' },
          { label: `Delete everything, even ${what}`, value: 'all', danger: true },
        ],
      });
      if (!v) return;
      keep = v === 'keep';
    } else {
      const ok = await ask({ type: 'confirm', title: 'Clear this chat for you?', danger: true, okText: 'Clear' });
      if (!ok) return;
    }
    try {
      await api.post(`chats/${meta.chat_id}/clear_chat/`, keep ? { keep_starred: true, keep_ids: pinnedMsg ? [pinnedMsg.id] : [] } : {});
      if (keep) {
        setMessages((prev) => prev.filter((m) => m.is_starred || (pinnedMsg && m.id === pinnedMsg.id)));
      } else {
        setMessages([]);
        if (pinnedMsg) {
          try { localStorage.removeItem(`pinned_msg_${groupId ? `group_${groupId}` : `user_${friendId}`}`); } catch (e) { /* ignore */ }
          setPinnedMsg(null);
        }
      }
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const reportUser = async () => {
    const reason = await ask({ type: 'choice', title: `Report ${contactName}?`, message: 'The admin will review this account.', choices: [
      { label: 'Spam', value: 'spam' }, { label: 'Harassment', value: 'harassment' }, { label: 'Fake account', value: 'fake' },
      { label: 'Inappropriate content', value: 'inappropriate' }, { label: 'Something else', value: 'other' }] });
    if (!reason) return;
    try { await api.post('reports/', { user_id: friendId, reason }); ask({ type: 'alert', title: 'Reported', message: 'Thanks. The admin will look at it.' }); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };
  const blockToggle = async () => {
    if (!friendId) return;
    if (meta?.blocked_by_me) {
      try { await api.post('users/unblock/', { user_id: friendId }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
      return;
    }
    const ok = await ask({ type: 'confirm', title: `Block ${contactName}?`, message: 'They cannot message or call you.', danger: true, okText: 'Block' });
    if (!ok) return;
    try { await api.post('users/block/', { user_id: friendId }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const unfriend = async () => {
    const ok = await ask({ type: 'confirm', title: `Unfriend ${contactName}?`, danger: true, okText: 'Unfriend' });
    if (!ok) return;
    try { await api.post('users/unfriend/', { user_id: friendId }); navigate('/home'); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const exitGroup = async () => {
    const ok = await ask({ type: 'confirm', title: 'Exit this group?', danger: true, okText: 'Exit' });
    if (!ok) return;
    try { await api.post(`chats/${groupId}/leave_group/`); navigate('/home'); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed to exit group') }); }
  };

  const deleteGroup = async () => {
    const ok = await ask({ type: 'confirm', title: 'Delete this group for everyone?', danger: true, okText: 'Delete' });
    if (!ok) return;
    try { await api.delete(`chats/${groupId}/`); navigate('/home'); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Only the group creator can delete the group') }); }
  };

  const muteMenu = async () => {
    if (!meta) return;
    if (meta.is_muted) {
      try { await api.post('chats/settings/', { chat_id: meta.chat_id, mute_hours: 0 }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
      return;
    }
    const hours = await ask({ type: 'choice', title: 'Mute notifications for', choices: [{ label: '8 hours', value: 8 }, { label: '1 week', value: 168 }, { label: 'Always', value: -1 }] });
    if (hours == null) return;
    try { await api.post('chats/settings/', { chat_id: meta.chat_id, mute_hours: hours }); await fetchMeta(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const archiveToggle = async () => {
    try {
      await api.post('chats/settings/', { chat_id: meta.chat_id, is_archived: !meta.is_archived });
      if (!meta.is_archived) navigate('/home'); else fetchMeta();
    } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const doExport = () => exportChatText(contactName, messages);

  const menuItems = !meta ? [] : [
    ['✨ Ask Kandy (AI)', () => setShowKandy(true)],
    ...(!isGroupChat ? [['View profile', () => setProfileOpen(true)], ['Set nickname', nicknameMenu], [watching ? '🔕 Cancel online alert' : '🔔 Tell me when online', watchToggle]] : [['Group info and members', () => setShowGroup(true)]]),
    [t('Search in this chat'), () => { setSearchOpen(true); }],
    ['Media, docs and links', () => setShowGallery(true)],
    [`Disappearing: ${humanDuration(meta.disappearing_time)}`, disappearingMenu],
    [meta.is_locked ? 'Chat lock (change or remove)' : 'Chat lock', lockMenu],
    ['Chat theme and wallpaper', extras.openTheme],
    [t('Chat tone'), () => setShowTone(true)],
    [`Scheduled messages (${extras.scheduledCount})`, extras.openScheduledList],
    ['Expense balances', () => setShowBalances(true)],
    [meta.is_pinned ? 'Unpin chat' : 'Pin chat', () => toggleSetting('is_pinned')],
    [meta.is_muted ? 'Unmute' : 'Mute…', muteMenu],
    [meta.is_archived ? 'Unarchive' : 'Archive chat', archiveToggle],
    ['Export chat (.txt)', doExport],
    ['Clear chat (for me)', clearChat, true],
    ...(!isGroupChat ? [
      [meta.blocked_by_me ? 'Unblock' : 'Block', blockToggle, !meta.blocked_by_me],
      ['Report', reportUser, true],
      ['Unfriend', unfriend, true],
    ] : [
      ['Exit group', exitGroup, true],
      ...(meta.created_by === me?.id ? [['Delete group', deleteGroup, true]] : []),
    ]),
  ];

  // ------------------------------------------------------------- derived view data
  const dStarted = meta?.disappearing_started_at ? new Date(meta.disappearing_started_at).getTime() : null;
  const nowMs = Date.now();
  const visibleAll = useMemo(() => messages.filter((m) => {
    if (!m) return false;
    if (hiddenIds.has(m.id)) return false;
    if ((m.content || '').startsWith('[VIEW_ONCE]') && localStorage.getItem(`viewed_once_${m.id}`) === 'true') return false;
    if (dTime > 0 && dStarted && m.message_type !== 'system') {
      const created = new Date(m.created_at).getTime();
      if (created >= dStarted && nowMs - created > dTime * 1000) return false;
    }
    return true;
  }), [messages, dTime, dStarted, tick, hiddenIds]);
  void tick;
  const hiddenOlder = Math.max(0, visibleAll.length - showCount);
  const visible = hiddenOlder ? visibleAll.slice(-showCount) : visibleAll;
  const byId = useMemo(() => { const m = new Map(); messages.forEach((x) => { if (x) m.set(x.id, x); }); return m; }, [messages]);

  const typingNames = Object.keys(groupTyping).filter((n) => n !== me?.username);
  const subtitle = isGroupChat
    ? (typingNames.length ? `${typingNames.join(', ')} ${typingNames.length > 1 ? 'are' : 'is'} typing…` : `${(meta?.participants || []).length} members`)
    : (meta?.blocked_me ? '' : (friendTyping ? 'typing…' : (receiver?.is_online ? 'Online' : (receiver?.last_seen ? `last seen ${formatListTime(receiver.last_seen)}` : 'Offline'))));
  const online = !isGroupChat && !friendTyping && !!receiver?.is_online && !meta?.blocked_me;

  let lastDisplayedDate = null;

  // ------------------------------------------------------------- render
  const shellClass = `chat-shell ${T.light ? 't-light' : ''}`;
  const vars = themeVars(T);
  useEffect(() => { paintPage(T); }, [T.bg]);

  // ---- polish: the friend's photo glides in from the chat list (and back out), and the top bar is frosted glass ----
  contactRef.current = contactName;
  useLayoutEffect(() => {
    if (booting || notFound) return;
    arriveAvatar(contactName, document.querySelector('.sc-chat-id [data-avatar]'));
  }, [booting, notFound]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => { leaveAvatar(contactRef.current, document.querySelector('.sc-chat-id [data-avatar]')); }, []);
  useEffect(() => {
    if (booting || notFound || !unlocked) return undefined;
    return glassify(document.querySelector('.sc-chat-top'), chatContainerRef.current);
  }, [booting, notFound, unlocked]);

  if (booting || notFound) {
    return (
      <div className={shellClass} style={{ ...vars, alignItems: 'center' }}>
        <style>{THEME_CSS}</style>
        <div style={{ textAlign: 'center', alignSelf: 'center', color: 'var(--text)' }}>
          {booting ? (<><Logo size={76} pulse style={{ margin: '0 auto' }} /><p style={{ marginTop: 16, color: 'var(--sub)' }}>Opening chat…</p></>) : (
            <><p>Could not find this chat.</p><button type="button" className="sc-btn" onClick={() => navigate('/home')}>Back to chats</button></>
          )}
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className={shellClass} style={vars}>
        <style>{THEME_CSS}</style>
        <div className="sc-card" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 28, gap: 6 }}>
          {opening ? <LockOpen size={84} /> : <Logo size={84} />}
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, margin: '14px 0 2px' }}>{opening ? 'Unlocked' : `${contactName} is locked`}</h2>
          <p style={{ color: 'var(--sub)', margin: 0 }}>Enter this chat's 4-digit PIN</p>
          <form onSubmit={submitPin} style={{ width: '100%', maxWidth: 260 }}>
            <input autoFocus type="password" inputMode="numeric" maxLength={4} value={pinEntry} placeholder="••••" aria-label="Chat PIN"
              onChange={(e) => setPinEntry(e.target.value.replace(/\D/g, ''))}
              className="sc-field" style={{ textAlign: 'center', fontSize: 26, letterSpacing: 12, height: 56, margin: '18px 0 8px' }} />
            {pinError && <div style={{ color: '#ff7d8c', fontSize: 14, marginBottom: 8 }}>{pinError}</div>}
            <button type="button" onClick={forgotPin} style={{ background: 'none', border: 0, color: 'var(--accent)', fontSize: 14, margin: '0 0 12px', cursor: 'pointer' }}>Forgot PIN?</button>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button type="button" className="sc-btn ghost" onClick={() => navigate('/home')}>Back</button>
              <button type="submit" className="sc-btn" disabled={pinEntry.length !== 4}>Unlock</button>
            </div>
          </form>
        </div>
        {modal}
      </div>
    );
  }

  const mentionNames = isGroupChat ? new Set((meta?.participants || []).map((p) => p.username.toLowerCase())) : null;
  const bubbleCommon = {
    isGroup: isGroupChat,
    T,
    mentionNames,
    onReply: (m) => { setEditing(null); setReplyingTo(m); setTimeout(() => inputRef.current && inputRef.current.focus(), 50); },
    onDelete,
    onReact,
    onPin,
    onForward: (m) => setForwardMsg(m),
    onEdit,
    onCopy,
    onSeenBy,
    onInfo: (m) => setInfoMsg(m),
    onStar,
    onVote,
    meId: me?.id,
    onRemind: (m) => setRemindFor(m),
    onSettle,
    onAlbumChanged,
    onShowReactions: (m) => setReactionsFor(m),
    onAsk: ask,
    onUnlockTime: async (m) => {
      const code = await ask({ type: 'prompt', title: 'Locked message', message: 'Type the time this message was sent, like 1230.', placeholder: '1230', inputType: 'text', inputMode: 'numeric', maxLength: 5, okText: 'Open' });
      if (code === null || !String(code).trim()) return;
      try {
        const r = await api.post('messages/time_unlock/', { message_id: m.id, code, tz_offset: new Date().getTimezoneOffset() });
        if (r.data && r.data.id) setMessages((prev) => prev.map((x) => (x.id === r.data.id ? r.data : x)));
      } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Could not open it') }); }
    },
    onRain: (m, emoji) => { api.post('messages/rain/', { message_id: m.id, emoji }).catch(() => {}); },
    onBalances: () => setShowBalances(true),
    onCapsuleOpened: () => fetchMessages(),
    onOpenViewOnce: (m) => setViewOnceData(m),
  };

  const hasText = !!newMessage.trim() || selectedFiles.length > 0;
  const mediaSelected = selectedFiles.some((f) => /^(image|video)\//.test(f.type || ''));
  const closePanels = () => { setShowAttach(false); setShowEmoji(false); };
  const replyPreview = (m) => (m.content ? m.content.replace('[VIEW_ONCE]', '').replace('[STICKER]', '') : (m.file_name || 'Media'));

  return (
    <div className={`${shellClass} position-relative`} style={vars}>
      <style>
        {`
        @keyframes blinker { 50% { opacity: 0; } }
        .blink-anim { animation: blinker 1s linear infinite; }
        @keyframes popIn { 0% { transform: scale(0.8); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        .pop-anim { animation: popIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        ${THEME_CSS}
        `}
      </style>

      {modal}
      {extras.modals}
      {extras.wallpaperInput}
      {forwardMsg && (
        <ForwardModal msg={forwardMsg} T={T} onClose={(sent) => { setForwardMsg(null); if (sent) ask({ type: 'alert', title: 'Forwarded' }); }} />
      )}

      {profileOpen && !isGroupChat && (
        <ProfileModal user={receiver} name={contactName} T={T} online={online} onClose={() => setProfileOpen(false)} />
      )}
      {showGallery && <GallerySheet T={T} chatId={meta.chat_id} onClose={() => setShowGallery(false)} />}
      {showGroup && isGroupChat && <GroupSheet T={T} meta={meta} me={me} ask={ask} onClose={() => setShowGroup(false)} onChanged={fetchMeta} />}
      {showDoodle && <Doodle T={T} onClose={() => setShowDoodle(false)} onDone={(f) => setSelectedFiles((prev) => [...prev, f].slice(0, MAX_FILES))} />}
      {reactionsFor && (() => {
        const names = {};
        (meta?.participants || []).forEach((p) => { names[p.id] = p.username; });
        if (!isGroupChat && friendId != null) names[Number(friendId)] = contactName;
        const live = messages.find((m) => m.id === reactionsFor.id) || reactionsFor;
        return <ReactionsSheet T={T} msg={live} names={names} me={me} onClose={() => setReactionsFor(null)} />;
      })()}
      {showKandy && <React.Suspense fallback={null}><KandySheet T={T} messages={messages} meId={me?.id} draft={newMessage} onUseText={(v) => setNewMessage(v)} onClose={() => setShowKandy(false)} /></React.Suspense>}
      {showTone && meta && <ToneSheet T={T} chatId={meta.chat_id} friendId={friendId} isGroup={isGroupChat} tone={meta.tone} callTone={meta.call_tone} onClose={() => { setShowTone(false); fetchMeta(); }} ask={ask} />}
      {showPoll && <PollSheet T={T} onClose={() => setShowPoll(false)} onCreate={createPoll} />}
      {showCapsule && <CapsuleSheet T={T} onClose={() => setShowCapsule(false)} onSet={(iso) => { setSendMode({ unlock_at: iso }); setShowCapsule(false); setTimeout(() => inputRef.current && inputRef.current.focus(), 80); }} />}
      {showWhisper && isGroupChat && <WhisperSheet T={T} members={meta?.participants} meId={me?.id} onClose={() => setShowWhisper(false)}
        onSet={(ids) => { setSendMode({ whisper: ids, names: (meta?.participants || []).filter((p) => ids.includes(p.id)).map((p) => p.username) }); setShowWhisper(false); setTimeout(() => inputRef.current && inputRef.current.focus(), 80); }} />}
      {showExpense && meta && <ExpenseSheet T={T} members={meta.participants} meId={me?.id} onClose={() => setShowExpense(false)} onCreate={createExpense} />}
      {showBalances && meta && <BalancesSheet T={T} chatId={meta.chat_id} meId={me?.id} onClose={() => setShowBalances(false)} />}
      {remindFor && <ReminderSheet T={T} defaultText={remindFor.content && !String(remindFor.content).startsWith('[') ? String(remindFor.content).slice(0, 120) : ''} onClose={() => setRemindFor(null)} onCreate={createReminder} />}
      {infoMsg && <InfoSheet T={T} msg={infoMsg} isGroup={isGroupChat} participants={meta?.participants} onClose={() => setInfoMsg(null)} />}

      {viewOnceData && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(8,4,12,.96)', backdropFilter: 'blur(10px)' }}>
          <div className="pop-anim" style={{ position: 'relative', width: '100%', maxWidth: 440, padding: 22, borderRadius: 28, background: 'var(--raised)', border: '1px solid var(--line)', textAlign: 'center', color: 'var(--text)' }}>
            <button type="button" className="sc-iconbtn" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close and destroy" onClick={closeViewOnce}><BiX /></button>
            <Seal size={52} seed={7} style={{ margin: '0 auto' }} />
            <h4 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, margin: '10px 0 16px' }}>Seal broken</h4>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {viewOnceData.file_url && viewOnceData.message_type === 'video' && <video src={getPicUrl(viewOnceData.file_url)} controls autoPlay style={{ maxWidth: '100%', maxHeight: '50vh', borderRadius: 16 }} />}
              {viewOnceData.file_url && viewOnceData.message_type === 'image' && <img src={getPicUrl(viewOnceData.file_url)} alt="View once" style={{ maxWidth: '100%', maxHeight: '50vh', borderRadius: 16 }} />}
              {viewOnceData.file_url && viewOnceData.message_type === 'document' && <a href={getPicUrl(viewOnceData.file_url)} target="_blank" rel="noreferrer" className="sc-btn">{viewOnceData.file_name || 'Open document'}</a>}
              {viewOnceData.content && viewOnceData.content.replace('[VIEW_ONCE]', '') && (
                <div style={{ fontSize: 22, fontWeight: 600, marginTop: 16, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{viewOnceData.content.replace('[VIEW_ONCE]', '')}</div>
              )}
            </div>
            <p style={{ margin: '18px 0 0', color: 'var(--sub)', fontSize: 13 }}><BiTimer /> This message is destroyed when you close it.</p>
          </div>
        </div>
      )}

      <div className="sc-card">

        {/* ---------------------------------------------------------- header */}
        <header className="sc-chat-top">
          <button type="button" className="sc-iconbtn" style={{ background: 'transparent' }} aria-label="Back to chats" onClick={() => navigate('/home')}><BiArrowBack /></button>
          <div className="sc-chat-id" role="button" tabIndex={0} style={{ cursor: 'pointer' }}
               onClick={() => (isGroupChat ? setShowGroup(true) : setProfileOpen(true))}
               onKeyDown={(e) => { if (e.key === 'Enter') (isGroupChat ? setShowGroup(true) : setProfileOpen(true)); }}>
            {isGroupChat
              ? (meta?.group_photo ? <Avatar src={meta.group_photo} name={contactName} size={42} T={T} /> : <Logo size={42} />)
              : <Avatar src={receiver?.profile_picture} name={contactName} size={42} online={online} T={T} />}
            <div style={{ minWidth: 0 }}>
              <h2 className="sc-chat-name">
                <span className="t">{shownName(contactName)}{nickTick ? '' : ''}</span>{!isGroupChat && <Tick on={receiver?.is_verified || (meta?.participants || []).some((p) => p.is_verified && p.username === contactName)} />}
                {meta?.is_muted && <BiVolumeMute style={{ color: 'var(--sub)', fontSize: 16 }} aria-label="Muted" />}
                {meta?.is_locked && <BiLock style={{ color: 'var(--accent)', fontSize: 15 }} aria-label="Locked" />}
                {dTime > 0 && <span className="sc-badge" style={{ height: 18, minWidth: 0, fontSize: 10, gap: 3, display: 'inline-flex', alignItems: 'center' }}><BiTimer />{humanDuration(dTime)}</span>}
              </h2>
              <span className={`sc-chat-sub${online ? ' on' : ''}`}>{/typing…$/.test(subtitle) ? <span className="m-typing">{subtitle.replace('…', '')}<i /><i /><i /></span> : subtitle}</span>
            </div>
          </div>
          <button type="button" className="sc-iconbtn" aria-label="Voice call"
            onClick={() => startCall(isGroupChat ? { group: true, chatId: groupId, name: contactName, callType: 'audio' } : { friendId, name: contactName, callType: 'audio' })}><BiPhoneCall /></button>
          <button type="button" className="sc-iconbtn" aria-label="Video call"
            onClick={() => startCall(isGroupChat ? { group: true, chatId: groupId, name: contactName, callType: 'video' } : { friendId, name: contactName, callType: 'video' })}><BiVideo /></button>
          <div style={{ position: 'relative' }}>
            <button type="button" className="sc-iconbtn" aria-label="More options" onClick={() => setShowTopMenu(!showTopMenu)}><BiDotsVerticalRounded /></button>
            {showTopMenu && (
              <>
                <div onClick={() => setShowTopMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 900 }} />
                <div className="sc-menu hide-scroll" style={{ top: '110%', right: 0, minWidth: 250, maxHeight: '65vh', overflowY: 'auto' }}>
                  {menuItems.map(([label, fn, danger]) => (
                    <button key={label} type="button" className={danger ? 'danger' : ''} onClick={() => { setShowTopMenu(false); fn(); }}>{label}</button>
                  ))}
                </div>
              </>
            )}
          </div>
        </header>

        {/* ---------------------------------------------------------- search */}
        {searchOpen && (
          <div style={{ flexShrink: 0, padding: '8px 12px 0' }}>
            <div className="sc-search" style={{ margin: 0 }}>
              <BiSearch style={{ fontSize: 20 }} />
              <input autoFocus placeholder={t('Search in this chat')} value={searchQ} onChange={(e) => doSearch(e.target.value)} aria-label="Search in this chat" />
              <button type="button" className="sc-dots" aria-label="Close search" onClick={() => { setSearchOpen(false); setSearchQ(''); setSearchResults([]); }}><BiX /></button>
            </div>
            {searchQ.trim() && (
              <div className="sc-set-group hide-scroll" style={{ maxHeight: 180, overflowY: 'auto', margin: '8px 0 0' }}>
                {searchResults.length === 0 && <div style={{ padding: 14, color: 'var(--sub)' }}>No messages found.</div>}
                {searchResults.map((m) => (
                  <button key={m.id} type="button" className="sc-set" style={{ padding: '10px 14px' }}
                    onClick={() => { setSearchOpen(false); setSearchQ(''); setSearchResults([]); setTimeout(() => jumpTo(m.id), 100); }}>
                    <span className="txt"><small style={{ color: 'var(--accent)', fontWeight: 600 }}>{m.sender_name} · {formatListTime(m.created_at)}</small><b style={{ fontWeight: 500, fontFamily: 'var(--font-body)' }} className="text-truncate">{m.content}</b></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------------- messages */}
        <div
          className={`sc-msgs hide-scroll${Object.keys(extras.wallpaperStyle || {}).length ? '' : ' sc-aurora'}`}
          style={extras.wallpaperStyle}
          ref={chatContainerRef}
          onScroll={handleScroll}
          onLoadCapture={() => { if (!isUserScrolling.current) scrollToBottom(false); }}
        >
          {pinnedMsg && (
            <div className="sc-chip-row accent" style={{ position: 'sticky', top: 0, zIndex: 100, margin: '0 0 8px' }}>
              <div className="text-truncate" style={{ flex: 1, cursor: 'pointer' }} onClick={() => jumpTo(pinnedMsg.id)}>
                <b>Pinned </b><span style={{ color: 'var(--sub)' }}>{pinnedMsg.content ? pinnedMsg.content.replace('[VIEW_ONCE]', '') : (pinnedMsg.file_name || 'Media message')}</span>
              </div>
              <button type="button" className="sc-dots" aria-label="Unpin" onClick={() => onPin(pinnedMsg)}><BiX /></button>
            </div>
          )}

          <div className="sc-note"><BiLock style={{ verticalAlign: '-2px' }} /> Private chat. Swipe a message right to reply, long-press for more.</div>

          {isGroupChat && meta?.group_description && <div className="sc-note">{meta.group_description}</div>}

          {hiddenOlder > 0 && <button type="button" className="sc-btn ghost" style={{ display: 'block', margin: '6px auto 10px' }} onClick={() => setShowCount((n) => n + 60)}>Load {Math.min(60, hiddenOlder)} older messages</button>}
          {visible.map((msg) => {
            const label = formatDateLabel(msg.created_at);
            const showDate = lastDisplayedDate !== label;
            lastDisplayedDate = label;
            const replyMsg = msg.reply_to ? byId.get(msg.reply_to) || null : null;
            return (
              <React.Fragment key={msg.id}>
                {showDate && <div className="sc-datechip">{label}</div>}
                <MessageBubble
                  msg={msg}
                  isMe={msg.sender === me?.id}
                  replyMsg={replyMsg}
                  highlighted={highlightId === msg.id}
                  pinned={pinnedMsg?.id === msg.id}
                  {...bubbleCommon}
                />
              </React.Fragment>
            );
          })}
          <div ref={messagesEndRef} />
          {showJump && (
            <div className="m-jump-wrap">
              <button type="button" className="m-jump" aria-label={unseen ? `${unseen} new messages, go to newest` : 'Go to newest message'} onClick={() => { scrollToBottom(true); setUnseen(0); }}>
                <BiChevronDown />{unseen > 0 && <span className="m-jump-n">{unseen > 99 ? '99+' : unseen}</span>}
              </button>
            </div>
          )}
        </div>
        {pendingDel && (
          <div className="m-undo" role="status">
            <span>Message deleted</span>
            <button type="button" onClick={undoDelete}>Undo</button>
            <small>or shake</small>
          </div>
        )}

        {/* ---------------------------------------------------------- composer */}
        {meta?.blocked_by_me ? (
          <div className="sc-composer" style={{ textAlign: 'center', color: 'var(--sub)' }}>
            You blocked {contactName}. <button type="button" className="sc-btn ghost" style={{ height: 34, marginLeft: 8 }} onClick={blockToggle}>Unblock</button>
          </div>
        ) : meta?.blocked_me ? (
          <div className="sc-composer" style={{ textAlign: 'center', color: 'var(--sub)' }}>You can't send messages to this contact.</div>
        ) : isGroupChat && meta?.announce_only && !meta?.is_admin ? (
          <div className="sc-composer" style={{ textAlign: 'center', color: 'var(--sub)' }}>📢 Only admins can send messages in this group.</div>
        ) : (
          <form onSubmit={sendMessage} className="sc-composer">
            {slashQuery !== null && (
              <QuickReplyList replies={quickReplies} query={slashQuery} onPick={(txt) => { setNewMessage(txt); setSlashQuery(null); setTimeout(() => inputRef.current && inputRef.current.focus(), 30); }} />
            )}
            {mentionQuery !== null && isGroupChat && (
              <MentionList names={(meta?.participants || []).map((p) => p.username).filter((n) => n !== me?.username)} query={mentionQuery} onPick={pickMention} />
            )}
            <ModeChip mode={sendMode} onClear={() => setSendMode(null)} />
            {replyingTo && (
              <div className="sc-chip-row accent">
                <div style={{ flex: 1, minWidth: 0 }}><b>Replying to {replyingTo.sender_name}</b><div className="text-truncate" style={{ color: 'var(--sub)' }}>{replyPreview(replyingTo)}</div></div>
                <button type="button" className="sc-dots" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}><BiX /></button>
              </div>
            )}
            {editing && (
              <div className="sc-chip-row accent"><b style={{ flex: 1 }}>Editing message</b>
                <button type="button" className="sc-dots" aria-label="Cancel edit" onClick={() => { setEditing(null); setNewMessage(''); }}><BiX /></button>
              </div>
            )}
            {mediaSelected && (
              <MediaPreview files={selectedFiles} caption={newMessage} setCaption={setNewMessage} sending={sending} progress={sendProg}
                viewOnce={isViewOnce} onToggleViewOnce={() => setIsViewOnce(!isViewOnce)} name={contactName}
                onRemove={(i) => setSelectedFiles((p) => p.filter((_, j) => j !== i))}
                onAdd={() => photoInputRef.current && photoInputRef.current.click()}
                onClose={() => { setSelectedFiles([]); setNewMessage(''); }}
                onSend={() => sendMessage()} />
            )}
            {selectedFiles.length > 0 && !mediaSelected && (
              <div className="sc-chip-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <b style={{ flex: 1 }}>{sendProg ? `Sending ${sendProg}…` : `${selectedFiles.length} file${selectedFiles.length > 1 ? 's' : ''} ready to send`}</b>
                  {!sending && <button type="button" className="sc-dots" aria-label="Remove all attachments" onClick={() => setSelectedFiles([])}><BiX /></button>}
                </div>
                <div className="px-files">
                  {selectedFiles.map((f, i) => (
                    <span key={`${f.name}-${i}`} className="px-file">
                      <span className="n">{f.type.startsWith('image') ? '🖼️' : f.type.startsWith('video') ? '🎬' : f.type.startsWith('audio') ? '🎵' : '📄'} {f.name}</span>
                      {!sending && <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setSelectedFiles((p) => p.filter((_, j) => j !== i))}><BiX /></button>}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {isViewOnce && (
              <div className="sc-chip-row accent"><Seal size={22} seed={5} /><span style={{ flex: 1 }}>Sealed: disappears after they open it</span>
                <button type="button" className="sc-dots" aria-label="Turn off sealed mode" onClick={() => setIsViewOnce(false)}><BiX /></button>
              </div>
            )}

            {showAttach && (
              <AttachSheet T={T} onClose={() => setShowAttach(false)} items={[
                { group: 'Share', label: 'Gallery', icon: <BiImages />, hue: 215, onClick: () => photoInputRef.current && photoInputRef.current.click() },
                { group: 'Share', label: 'Camera', icon: <BiCamera />, hue: 340, onClick: () => { setShowAttach(false); setShowCamera(true); } },
                { group: 'Share', label: 'Location', icon: <BiMap />, hue: 160, onClick: () => { setShowAttach(false); pickLocation(); } },
                { group: 'Share', label: 'Document', icon: <BiFile />, hue: 265, onClick: () => docInputRef.current && docInputRef.current.click() },
                { group: 'Create', label: 'Poll', icon: <BiBarChartAlt2 />, hue: 40, onClick: () => { setShowAttach(false); setShowPoll(true); } },
                { group: 'Create', label: 'Doodle', icon: <BiPencil />, hue: 20, onClick: () => { setShowAttach(false); setShowDoodle(true); } },
                ...(isGroupChat ? [{ group: 'Create', label: 'Split expense', icon: <BiWallet />, hue: 100, onClick: () => { setShowAttach(false); setShowExpense(true); } }] : []),
                { group: 'Create', label: 'Remind us', icon: <BiAlarm />, hue: 190, onClick: () => { setShowAttach(false); setRemindFor({}); } },
                { group: 'More', label: 'Play a game', icon: <BiJoystick />, hue: 250, onClick: startGame },
                { group: 'More', label: 'Send later', icon: <BiTime />, hue: 55, on: !!sendMode?.timelock, onClick: () => { setShowAttach(false); pickSendLater(); } },
                ...(isGroupChat ? [{ group: 'More', label: 'Whisper', icon: <BiShow />, hue: 280, onClick: () => { setShowAttach(false); setShowWhisper(true); } }] : []),
              ]} />
            )}
            {showCamera && (
              <React.Suspense fallback={null}><CameraCapture
                onClose={() => setShowCamera(false)}
                onFallback={() => { setShowCamera(false); setTimeout(() => camInputRef.current && camInputRef.current.click(), 50); }}
                onCapture={(f) => { setShowCamera(false); setSelectedFiles((prev) => [...prev, f].slice(0, 10)); }}
              /></React.Suspense>
            )}
            <input ref={photoInputRef} type="file" multiple className="d-none" accept="image/*,video/*" onChange={(e) => addFiles(e)} />
            <input ref={docInputRef} type="file" multiple className="d-none" accept="*/*" onChange={(e) => addFiles(e)} />
            <input ref={camInputRef} type="file" className="d-none" accept="image/*" capture="environment" onChange={(e) => addFiles(e)} />


            {showEmoji && !isRecording && (
              <div style={{ marginBottom: 8 }}>
                <div className="sc-choice" style={{ marginBottom: 8 }}>
                  <button type="button" aria-pressed={panelTab === 'emoji'} onClick={() => setPanelTab('emoji')}>Emoji</button>
                  <button type="button" aria-pressed={panelTab === 'sticker'} onClick={() => setPanelTab('sticker')}>Stickers{gifsOn ? ' and GIFs' : ''}</button>
                </div>
                {panelTab === 'emoji' ? <EmojiPicker T={T} onPick={insertEmoji} /> : <StickerPanel onSticker={sendSticker} onGif={sendGif} />}
              </div>
            )}

            {isRecording ? (
              <div className="sc-pill" style={{ alignItems: 'center', padding: '8px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, color: '#ff7d8c', fontWeight: 700 }}>
                  <span className="m-mic-dot"><i /><i /><b /></span>{formatRec(recordingTime)}
                  {holding && <span className={`m-slide-hint${slide < -90 ? ' bad' : ''}`} style={{ transform: `translateX(${slide * 0.6}px)`, opacity: Math.max(0.25, 1 + slide / 130) }}>{slide < -90 ? 'Release to cancel' : '‹ Slide to cancel'}</span>}
                </div>
                <button type="button" className="sc-tool" onClick={cancelRecording} aria-label="Cancel recording"><BiTrash /></button>
                <button type="button" className="sc-tool on" onClick={sendRecording} aria-label="Send voice message"><BsCheckAll /></button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                <div className="sc-pill" style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ position: 'relative' }}>
                    <button type="button" className={`sc-tool${showAttach ? ' on' : ''}`} onClick={() => { setShowEmoji(false); setShowAttach(!showAttach); }} aria-label="Attach"><BiPlus /></button>
                  </div>
                  <button type="button" className={`sc-tool${showEmoji ? ' on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={toggleEmoji} aria-label="Emoji and stickers"><BiSmile /></button>
                  <textarea
                    ref={inputRef}
                    rows={1}
                    placeholder={editing ? 'Edit message' : t('Message')}
                    aria-label="Message"
                    value={newMessage}
                    onChange={(e) => { caretRef.current = e.target.selectionStart; handleTyping(e); }}
                    onSelect={(e) => { caretRef.current = e.target.selectionStart; }}
                    onFocus={closePanels}
                    onKeyDown={onComposerKey}
                  />
                  <button type="button" className={`sc-tool${isViewOnce ? ' on' : ''}`} onClick={() => setIsViewOnce(!isViewOnce)} aria-label="View once" aria-pressed={isViewOnce} title="View once"
                    style={{ fontWeight: 800, fontSize: 13 }}><span style={{ display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: '50%', border: '2px solid currentColor', lineHeight: 1 }}>1</span></button>
                </div>
                {hasText ? (
                  <SealButton label={editing ? 'Save edit' : 'Send'} disabled={sending} stampKey={stamp} onClick={sendMessage}>
                    {editing ? <BiCheck /> : <BiSend />}
                  </SealButton>
                ) : (
                  <>
                  <button type="button" className="sc-iconbtn" style={{ width: 46, height: 46 }} onClick={() => setShowCamera(true)} aria-label="Camera"><BiCamera /></button>
                  <button type="button" className="sc-iconbtn" style={{ width: 46, height: 46, background: 'var(--mine)', color: 'var(--mine-text)', touchAction: 'none', userSelect: 'none' }} onPointerDown={micDown} onContextMenu={(e) => e.preventDefault()} aria-label="Record voice message" title="Hold to record"><BiMicrophone /></button>
                  </>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

export default ChatView;
