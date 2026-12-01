import { t } from './i18n';
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { BiSearch, BiCheck, BiX, BiBell, BiUserPlus, BiLock, BiDotsVerticalRounded, BiPhoneCall, BiPhoneIncoming, BiPhoneOutgoing, BiVideo, BiChat, BiGroup, BiAperture, BiUser, BiQrScan, BiArchive, BiChevronRight, BiVolumeMute, BiPlus, BiMessageSquareDetail, BiMoviePlay, BiTrash, BiUserMinus, BiCheckCircle } from 'react-icons/bi';
import FeedbackSheet from './Feedback';
import api from './api';
import Avatar from './Avatar';
import StatusTab from './StatusTab';
import { useModal } from './PromptModal';
import { useRealtime, disconnectSocket, isSocketOpen } from './socket';
import { getMe, getToken, clearMe, errMsg, formatListTime, formatDuration, startCall, asList } from './config';
import { THEME_CSS, resolveTheme, getAppTheme, setAppTheme, themeVars, paintPage } from './theme';
import { Logo, Sheet, Tick } from './ui';
import { QrSheet } from './Sheets';
import ProfileHub from './ProfileHub';
import { GlobalSearch } from './PlusUI2';
import { shownName, getDraft } from './nick';
import { RequestsSheet, FindPeopleSheet } from './People';
import { requestNotifyPermission, notifyPermission, setActiveChat } from './notify';
import { pushLogin, pushLogout } from './push';
import { useBackClose } from './backClose';
import { NotesStrip, NoteSheet } from './Notes';
import { KandyOrb } from './KandyOrb';
import { forgetAccount, listAccounts, switchAccount, wipeSession } from './accounts';
import { BsCheck, BsCheckAll } from 'react-icons/bs';
import { usePullRefresh, PullIndicator } from './pull';
import { themeReveal } from './motion';
import { glassify } from './glass';
import { arriveAvatar, leaveAvatar } from './shared';

// grey shimmering rows shown while the very first load is on its way
function SkelRows({ n = 6 }) {
  return (
    <div aria-hidden="true" aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="sc-row sk-row">
          <div className="sk" style={{ width: 52, height: 52, borderRadius: '50%', flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'grid', gap: 9, minWidth: 0 }}>
            <div className="sk" style={{ height: 14, width: `${48 + ((i * 17) % 30)}%` }} />
            <div className="sk" style={{ height: 11, width: `${70 - ((i * 11) % 28)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// one row of the chats / groups list
function ChatRow({ avatar, title, subtitle, subtitleHot, time, unread, pinned, muted, locked, onOpen, menu, menuOpen, setMenuOpen, selectMode, selected, onToggle, onLongPress }) {
  const press = useRef(null);
  const rowEl = useRef(null);
  const sw = useRef({ x: 0, y: 0, dx: 0, on: false, dead: false });
  const startPress = () => { if (!onLongPress || selectMode) return; press.current = setTimeout(() => { press.current = null; onLongPress(); }, 550); };
  const stopPress = () => { if (press.current) { clearTimeout(press.current); press.current = null; } };
  // glide: drag the row sideways. Left = chat options, right = select. Let go past the line to trigger; it springs back.
  const swStart = (e) => { const t = e.touches[0]; Object.assign(sw.current, { x: t.clientX, y: t.clientY, dx: 0, on: false, dead: false }); startPress(); };
  const swMove = (e) => {
    const s = sw.current; if (s.dead || selectMode) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { s.dead = true; stopPress(); return; }
      if (Math.abs(dx) < 14) return;
      s.on = true; stopPress();
    }
    s.dx = Math.max(-110, Math.min(110, dx * 0.7));
    const el = rowEl.current; if (!el) return;
    el.style.transition = 'none'; el.style.transform = `translateX(${s.dx}px)`;
    el.dataset.swipe = s.dx < 0 ? 'left' : 'right'; el.classList.toggle('armed', Math.abs(s.dx) > 70);
  };
  const swEnd = () => {
    stopPress();
    const s = sw.current, el = rowEl.current;
    if (el) { el.style.transition = ''; el.style.transform = ''; el.classList.remove('armed'); delete el.dataset.swipe; }
    if (s.on && Math.abs(s.dx) > 70 && !selectMode) {
      if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) { /* ignore */ } }
      s.dead = true; s.ignoreClick = true; setTimeout(() => { s.ignoreClick = false; }, 400);
      if (s.dx < 0) setMenuOpen(true); else if (onLongPress) onLongPress();
    }
    s.on = false;
  };
  const avatarEl = () => (rowEl.current ? rowEl.current.querySelector('[data-avatar]') : null);
  useLayoutEffect(() => { if (typeof title === 'string') arriveAvatar(title, avatarEl()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const click = () => {
    if (sw.current.ignoreClick || sw.current.on) return;
    if (selectMode) return onToggle();
    if (typeof title === 'string') leaveAvatar(title, avatarEl());       // the photo glides to the chat header
    return onOpen();
  };
  return (
    <div ref={rowEl} className={`sc-row${pinned ? ' pinned' : ''}${selected ? ' picked' : ''}`} role="button" tabIndex={0} onClick={click} onKeyDown={(e) => { if (e.key === 'Enter') click(); }}
      onTouchStart={swStart} onTouchEnd={swEnd} onTouchMove={swMove} onTouchCancel={swEnd}
      onContextMenu={(e) => { if (onLongPress && !selectMode) { e.preventDefault(); onLongPress(); } }}>
      <span className="m-swipe-hint l" aria-hidden="true">Select</span><span className="m-swipe-hint r" aria-hidden="true">Options</span>
      {selectMode && <span className={`sc-check${selected ? ' on' : ''}`} aria-hidden="true">{selected && <BiCheck />}</span>}
      {avatar}
      <div className="sc-row-main">
        <h3 className="sc-row-name">
          <span className="t">{title}</span>
          {muted && <BiVolumeMute style={{ color: 'var(--sub)', flexShrink: 0 }} aria-label="Muted" />}
          {locked && <BiLock style={{ color: 'var(--accent)', flexShrink: 0 }} aria-label="Locked" />}
        </h3>
        <span className="sc-row-sub" style={subtitleHot ? { color: 'var(--online)' } : undefined}>{subtitle}</span>
      </div>
      <div className="sc-row-end">
        <span className={`sc-row-time${unread > 0 && !muted ? ' hot' : ''}`}>{time}</span>
        {unread > 0 && <span key={unread} className={`sc-badge${muted ? ' muted' : ''}`}>{unread > 99 ? '99+' : unread}</span>}
      </div>
      {!selectMode && <button type="button" className="sc-dots" aria-label="Chat options" onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen ? null : true); }}>
        <BiDotsVerticalRounded />
      </button>}
      {menuOpen && !selectMode && (
        <>
          <div onClick={(e) => { e.stopPropagation(); setMenuOpen(null); }} style={{ position: 'fixed', inset: 0, zIndex: 900 }} />
          <div className="sc-menu" onClick={(e) => e.stopPropagation()}>
            {menu.map(([label, fn, danger, keepOpen]) => (
              <button key={label} type="button" className={danger ? 'danger' : ''} onClick={() => { if (!keepOpen) setMenuOpen(null); fn(); }}>{label}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// the floating bottom navigation
function NavBar({ tab, setTab, badges, onReels }) {
  const items = [['chats', t('Messages'), BiChat], ['groups', t('Groups'), BiGroup], ['status', t('Status'), BiAperture], ['reels', 'Reels', BiMoviePlay], ['calls', t('Calls'), BiPhoneCall], ['profile', t('You'), BiUser]];
  return (
    <nav className="sc-nav" aria-label="Main">
      <div className="sc-nav-bar">
        {items.map(([key, label, Icon]) => (
          <button key={key} type="button" className="sc-nav-item" aria-current={tab === key ? 'page' : undefined} aria-label={label} onClick={() => (key === 'reels' ? onReels() : setTab(key))}>
            <Icon /><span className="lbl">{label}</span>
            {badges[key] && <span className="sc-dot" />}
          </button>
        ))}
      </div>
    </nav>
  );
}

function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [globalOpen, setGlobalOpen] = useState(false);
  const [searchResults, setSearchResults] = useState([]);

  const [activeTab, setActiveTab] = useState('chats');
  const tabIdx = ['chats', 'groups', 'status', 'calls', 'profile'].indexOf(activeTab);
  const lastTabIdx = useRef(tabIdx);
  const tabAnim = useRef('tab-in');
  if (lastTabIdx.current !== tabIdx) { tabAnim.current = tabIdx < lastTabIdx.current ? 'tab-in-l' : 'tab-in'; lastTabIdx.current = tabIdx; }
  const [showArchived, setShowArchived] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [activity, setActivity] = useState([]);
  const [showFind, setShowFind] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  // Kandy (and other screens) can open Home on a given tab
  useEffect(() => {
    const st = location.state;
    if (st && st.tab) { setActiveTab(st.tab); if (st.feedback) setShowFeedback(true); navigate('/home', { replace: true, state: null }); }
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const [findQuery, setFindQuery] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [muteFor, setMuteFor] = useState(null);
  const [rowMenu, setRowMenu] = useState(null);
  const [sel, setSel] = useState(null);                 // null = normal; array of row keys ('f12' friend / 'g5' group) = select mode
  const [callSel, setCallSel] = useState(null);         // same for the Calls tab (array of call ids)
  useBackClose(!!rowMenu, () => setRowMenu(null));

  const [me, setMe] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [friends, setFriends] = useState([]);
  const [groups, setGroups] = useState([]);
  const sigs = useRef({});
  // set state only when the server data really changed, so the 3-second refresh does not redraw the whole list
  const put = (k, v, set) => { const s = JSON.stringify(v); if (sigs.current[k] === s) return; sigs.current[k] = s; set(v); };
  const [calls, setCalls] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [notes, setNotes] = useState({ mine: null, friends: [] });
  const [noteOpen, setNoteOpen] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([]);

  const [appTheme, setAppThemeState] = useState(getAppTheme());
  const [notifPerm, setNotifPerm] = useState(notifyPermission());

  const loadingRef = useRef(false);
  const [firstLoad, setFirstLoad] = useState(true);
  const debounceRef = useRef(null);
  const tickRef = useRef(0);

  const T = resolveTheme(appTheme);
  const rowBg = T.light ? '#ffffff' : 'rgba(255,255,255,0.06)';
  const [modal, ask] = useModal(T);
  useEffect(() => { paintPage(T); }, [appTheme]);

  const currentUsername = me?.username || localStorage.getItem('username') || 'User';

  // ------------------------------------------------------------------ data
  const fetchStatuses = async () => {
    try {
      const res = await api.get('statuses/');
      if (Array.isArray(res?.data)) put('statuses', res.data, setStatuses);
    } catch (e) { /* ignore */ }
  };

  const fetchCalls = async () => {
    try {
      const res = await api.get('calls/');
      if (Array.isArray(res?.data)) put('calls', res.data, setCalls);
    } catch (e) { /* ignore */ }
  };

  const fetchBlocked = async () => {
    try {
      const res = await api.get('users/blocked/');
      if (Array.isArray(res?.data)) setBlockedUsers(res.data);
    } catch (e) { /* ignore */ }
  };

  const bodyRef = useRef(null);
  const pullState = usePullRefresh(bodyRef, () => refresh(), activeTab === 'chats' || activeTab === 'groups' || activeTab === 'calls');
  // frosted-glass top bar: the list scrolls under it (re-applied whenever the tab or selection bar changes)
  useEffect(() => {
    const body = bodyRef.current;
    const head = body && body.parentElement ? body.parentElement.querySelector(':scope > header.sc-top') : null;
    return glassify(head, body);
  }, [activeTab, sel, callSel]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const [usersRes, reqRes, ovRes, meData] = await Promise.all([
        api.get('users/'), api.get('requests/'), api.get('chats/overview/'), getMe(),
      ]);
      const allUsers = Array.isArray(usersRes.data) ? usersRes.data : [];
      const requests = Array.isArray(reqRes.data) ? reqRes.data : [];
      const overview = ovRes.data || { direct: [], groups: [] };
      const mine = allUsers.find((u) => u.id === meData.id) || meData;
      put('me', mine, setMe);
      pushLogin(meData.id);
      localStorage.setItem('username', mine.username);

      put('pending', requests
          .filter((r) => r.status === 'pending' && r.receiver === mine.id)
          .map((r) => ({ ...r, sender_profile_picture: allUsers.find((u) => u.id === r.sender)?.profile_picture })),
        setPendingRequests,
      );
      put('sent', requests.filter((r) => r.status === 'pending' && r.sender === mine.id), setSentRequests);

      const friendIds = [...new Set(
        requests.filter((r) => r.status === 'accepted').map((r) => (r.sender === mine.id ? r.receiver : r.sender)),
      )];
      const byFriend = {};
      (overview.direct || []).forEach((row) => { byFriend[row.friend_id] = row; });

      const list = friendIds
        .map((id) => allUsers.find((u) => u.id === id))
        .filter(Boolean)
        .map((u) => {
          const ov = byFriend[u.id] || null;
          return { ...u, ov, unread_count: ov ? ov.unread_count : (u.unread_count || 0) };
        });
      const stamp = (x) => (x.ov?.last_message ? new Date(x.ov.last_message.created_at).getTime() : 0);
      list.sort((a, b) => (Number(!!b.ov?.is_pinned) - Number(!!a.ov?.is_pinned)) || (stamp(b) - stamp(a)) || a.username.localeCompare(b.username));
      put('friends', list, setFriends);

      const g = [...(overview.groups || [])];
      const gstamp = (x) => (x.last_message ? new Date(x.last_message.created_at).getTime() : 0);
      g.sort((a, b) => (Number(b.is_pinned) - Number(a.is_pinned)) || (gstamp(b) - gstamp(a)));
      put('groups', g, setGroups);
    } catch (error) {
      console.error('Failed to load home data:', error);
    } finally {
      loadingRef.current = false;
      setFirstLoad(false);
    }
  };

  const fetchActivity = async () => {
    try { const r = await api.get('activity/'); setActivity(asList(r.data)); } catch (e) { /* ignore */ }
  };


  const fetchNotes = async () => {
    try {
      const res = await api.get('notes/');
      if (res?.data) put('notes', { mine: res.data.mine || null, friends: res.data.friends || [] }, setNotes);
    } catch (e) { /* ignore */ }
  };

  const scheduleRefresh = () => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(refresh, 250);
  };

  useEffect(() => {
    setActiveChat(null);
    refresh();
    fetchStatuses();
    fetchCalls();
    fetchNotes();
    fetchActivity();
    const interval = setInterval(() => {
      tickRef.current += 1;
      if (document.hidden) return;                    // app in the background: no polling
      // WebSocket connected -> only a slow safety refresh; otherwise poll every 3 s
      if (!isSocketOpen() || tickRef.current % 10 === 0) { refresh(); fetchStatuses(); fetchNotes(); }
    }, 3000);
    return () => { clearInterval(interval); clearTimeout(debounceRef.current); };
  }, []);

  useRealtime((evt) => {
    switch (evt.event) {
      case '_open':
        refresh(); fetchStatuses(); fetchCalls(); fetchNotes();
        break;
      case 'note':
        fetchNotes();
        break;
      case 'activity':
        fetchActivity();
        break;
      case 'banned':
        wipeSession(); window.location.replace('/');
        break;
      case 'message': case 'read': case 'group_read': case 'chat_updated':
      case 'friends_changed': case 'request': case 'presence': case 'blocklist':
        scheduleRefresh();
        if (evt.event === 'blocklist') fetchBlocked();
        break;
      case 'status': case 'status_view':
        fetchStatuses();
        break;
      case 'call_incoming': case 'call_accepted': case 'call_declined':
      case 'call_cancelled': case 'call_ended':
        fetchCalls();
        break;
      default:
        break;
    }
  });

  useEffect(() => {
    if (activeTab === 'calls') fetchCalls();
    if (activeTab === 'profile') fetchBlocked();
  }, [activeTab]);

  // ---------------------------------------------------------------- actions
  const handleSearch = (e) => setSearchQuery(e.target.value);

  // a request can carry ONE short hello (like Instagram's message request); leave it empty to send just the request
  const sendRequest = async (receiverId, name) => {
    let message = '';
    if (name) {
      const text = await ask({ type: 'prompt', title: `Add ${name}`, message: 'Say hi with your request (optional, one message only). They see it before they accept.', initial: '', maxLength: 200, okText: 'Send request' });
      if (text === null || text === undefined || text === false) return;
      message = String(text).trim();
    }
    try {
      await api.post('requests/', { receiver: receiverId, ...(message ? { message } : {}) });
      await refresh();
    } catch (error) {
      ask({ type: 'alert', title: errMsg(error, 'Request failed!') });
    }
  };

  const cancelRequest = async (req) => {
    try { await api.delete(`requests/${req.id}/`); await refresh(); } catch (error) { ask({ type: 'alert', title: errMsg(error, 'Could not cancel') }); }
  };

  // used by the QR scanner and the "Add" box: look the person up, then send a request
  const addByUsername = async (username) => {
    if (!username || username === me?.username) { ask({ type: 'alert', title: 'That is your own code' }); return; }
    try {
      const res = await api.get(`users/?search=${encodeURIComponent(username)}`);
      const list = Array.isArray(res.data) ? res.data : [];
      const user = list.find((u) => u.username.toLowerCase() === username.toLowerCase());
      if (!user) { ask({ type: 'alert', title: `No Chatzy ID named "${username}"` }); return; }
      if (friends.some((f) => f.id === user.id)) { ask({ type: 'alert', title: `${user.username} is already your friend` }); return; }
      await api.post('requests/', { receiver: user.id });
      refresh();
      ask({ type: 'alert', title: `Request sent to ${user.username}` });
    } catch (error) { ask({ type: 'alert', title: errMsg(error, 'Request failed') }); }
  };

  const handleRequestAction = async (reqId, action) => {
    try {
      await api.patch(`requests/${reqId}/`, { status: action });
      refresh();
      return true;
    } catch (error) { ask({ type: 'alert', title: errMsg(error, 'Failed') }); return false; }
  };

  const openFriend = (friend) => navigate(`/chat/${encodeURIComponent(friend.username)}`, { state: { friendId: friend.id } });
  const openGroup = (group) => navigate(`/chat/${encodeURIComponent(group.group_name)}`, { state: { chatId: group.chat_id } });

  const chatSetting = async (payload) => {
    try { await api.post('chats/settings/', payload); refresh(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const doBlock = async (friend) => {
    const ok = await ask({ type: 'confirm', title: `Block ${friend.username}?`, message: 'They cannot message or call you, and cannot see your online status.', danger: true, okText: 'Block' });
    if (!ok) return;
    try { await api.post('users/block/', { user_id: friend.id }); refresh(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const doUnblock = async (userId) => {
    try { await api.post('users/unblock/', { user_id: userId }); fetchBlocked(); refresh(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const doUnfriend = async (friend) => {
    const ok = await ask({ type: 'confirm', title: `Unfriend ${friend.username}?`, message: 'Chat will be hidden. You can send a request again later.', danger: true, okText: 'Unfriend' });
    if (!ok) return;
    try { await api.post('users/unfriend/', { user_id: friend.id }); refresh(); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selectedGroupMembers.length === 0) {
      ask({ type: 'alert', title: 'Please enter a group name and select at least one friend!' });
      return false;
    }
    try {
      await api.post('chats/create_group/', { group_name: groupName, participants: selectedGroupMembers });
      ask({ type: 'alert', title: `Group '${groupName}' created successfully! 🎉` });
      setGroupName('');
      setSelectedGroupMembers([]);
      setActiveTab('groups');
      refresh();
      return true;
    } catch (error) { ask({ type: 'alert', title: errMsg(error, 'Failed to create group.') }); return false; }
  };

  const toggleGroupMember = (friendId) => {
    setSelectedGroupMembers((prev) => (prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]));
  };

  const changeAppTheme = (key) => themeReveal(() => { setAppTheme(key); setAppThemeState(key); });

  const enableNotifications = async () => {
    const p = await requestNotifyPermission();
    setNotifPerm(p);
    if (p === 'denied') ask({ type: 'alert', title: 'Browser settings-la notification allow pannunga' });
  };

  const doLogout = async () => {
    const token = getToken();
    try { await api.post('auth/logout/'); } catch (e) { /* offline: still log out here */ }
    forgetAccount(token);
    pushLogout();
    disconnectSocket();
    clearMe();
    wipeSession();                                   // keeps phone settings and the list of other accounts
    const others = listAccounts();
    if (others.length) { switchAccount(others[0]); return; }      // another account is saved: carry on as that one
    navigate('/');
  };

  // permanent account delete (asks twice: a warning, then the password)
  const deleteAccount = async () => {
    const ok = await ask({
      type: 'confirm', danger: true, okText: 'Continue',
      title: 'Delete account permanently?',
      message: 'Your profile, chats, statuses and friends will be erased. This cannot be undone.',
    });
    if (!ok) return;
    const pw = await ask({
      type: 'prompt', danger: true, okText: 'Delete forever', inputType: 'password', inputMode: 'text',
      title: 'Enter your password to confirm', placeholder: 'Password',
    });
    if (!pw) return;
    try {
      await api.post('users/delete_account/', { password: pw });
    } catch (error) {
      await ask({ type: 'alert', title: errMsg(error, 'Could not delete account') });
      return;
    }
    await ask({ type: 'alert', title: 'Your account was deleted' });
    doLogout();
  };

  const hasNewMessage = friends.some((f) => f.unread_count > 0 && !f.ov?.is_muted);
  const groupUnread = groups.some((g) => g.unread_count > 0 && !g.is_muted);
  const missedCalls = calls.filter((c) => c.direction === 'incoming' && c.status === 'missed').length;

  // last message line of a chat row. My own message in a 1:1 chat gets a tick: one = sent, two = delivered, blue = seen.
  const lastText = (row, myId, withTick = false) => {
    const lm = row?.last_message;
    if (!lm) return null;
    if (lm.sender_id !== myId) return lm.preview;
    const tickStyle = { verticalAlign: '-3px', marginRight: 4, flexShrink: 0 };
    let tick = null;
    if (withTick) {
      if (lm.status === 'read') tick = <BsCheckAll size={17} color="#38bdf8" style={tickStyle} aria-label="Seen" />;
      else if (lm.status === 'delivered') tick = <BsCheckAll size={17} style={tickStyle} aria-label="Delivered" />;
      else tick = <BsCheck size={17} style={tickStyle} aria-label="Sent" />;
    }
    return <>{tick}You: {lm.preview}</>;
  };

  // ------------------------------------------------------------------- UI
  const ql = searchQuery.trim().toLowerCase();
  const byQuery = (name) => !ql || name.toLowerCase().includes(ql);
  const liveFriends = friends.filter((f) => !f.ov?.is_archived);
  const archivedFriends = friends.filter((f) => f.ov?.is_archived);
  const liveGroups = groups.filter((g) => !g.is_archived);
  const archivedGroups = groups.filter((g) => g.is_archived);
  const archivedCount = archivedFriends.length + archivedGroups.length;


  const buildMenu = (key, payload, o, extra = []) => {
    if (muteFor === key) {
      return [
        ['Mute 8 hours', () => { setMuteFor(null); chatSetting({ ...payload, mute_hours: 8 }); }],
        ['Mute 1 week', () => { setMuteFor(null); chatSetting({ ...payload, mute_hours: 168 }); }],
        ['Mute always', () => { setMuteFor(null); chatSetting({ ...payload, mute_hours: -1 }); }],
        ['‹ Back', () => setMuteFor(null), false, true],
      ];
    }
    return [
      [o.is_pinned ? 'Unpin' : 'Pin to top', () => chatSetting({ ...payload, is_pinned: !o.is_pinned })],
      o.is_muted ? ['Unmute', () => chatSetting({ ...payload, mute_hours: 0 })] : ['Mute…', () => setMuteFor(key), false, true],
      [o.is_archived ? 'Unarchive' : 'Archive', () => chatSetting({ ...payload, is_archived: !o.is_archived })],
      ...extra,
    ];
  };

  // ring around a friend's picture while they have a status: colour = new / seen / close friends
  const statusRing = (uid) => {
    const mine = statuses.filter((s) => s.user === uid);
    if (!mine.length) return undefined;
    const seen = mine.filter((s) => s.viewed_by_me).length;
    return { n: Math.min(mine.length, 30), seen: Math.min(seen, 30), close: mine.some((s) => s.privacy === 'close' && !s.viewed_by_me) };
  };
  // tap a friend's picture while they have a status: open the status straight away (the Status tab shows the viewer)
  const [jumpStatus, setJumpStatus] = useState(null);
  const returnTab = useRef(null);
  const openStatusOf = (e, uid) => { if (!statusRing(uid)) return; e.stopPropagation(); returnTab.current = activeTab; setJumpStatus(uid); setActiveTab('status'); };

  // select mode (long-press a chat): clear chats for me / unfriend many at once
  const startSel = (key) => { setRowMenu(null); setSel([key]); };
  const toggleSel = (key) => setSel((s) => { const n = (s || []).includes(key) ? s.filter((k) => k !== key) : [...(s || []), key]; return n.length ? n : null; });
  const selFriends = () => friends.filter((f) => (sel || []).includes(`f${f.id}`));
  const selChatIds = () => [
    ...selFriends().map((f) => f.ov?.chat_id),
    ...groups.filter((g) => (sel || []).includes(`g${g.chat_id}`)).map((g) => g.chat_id),
  ].filter(Boolean);
  const visibleKeys = () => [
    ...liveFriends.filter((f) => byQuery(f.username)).map((f) => `f${f.id}`),
    ...liveGroups.filter((g) => (activeTab === 'groups' || ql) && byQuery(g.group_name)).map((g) => `g${g.chat_id}`),
  ];
  const clearSelected = async () => {
    const ids = selChatIds();
    if (!ids.length) { setSel(null); return; }
    const ok = await ask({ type: 'confirm', title: `Clear ${ids.length} chat${ids.length > 1 ? 's' : ''}?`, message: 'Messages are cleared for you only. The other person keeps theirs.', danger: true, okText: 'Clear' });
    if (!ok) return;
    await Promise.all(ids.map((id) => api.post(`chats/${id}/clear_chat/`).catch(() => {})));
    setSel(null); refresh();
  };
  const unfriendSelected = async () => {
    const list = selFriends();
    if (!list.length) return;
    const ok = await ask({ type: 'confirm', title: `Unfriend ${list.length} ${list.length > 1 ? 'people' : list[0].username}?`, message: 'Their chats will be hidden. You can send a request again later.', danger: true, okText: 'Unfriend' });
    if (!ok) return;
    await Promise.all(list.map((f) => api.post('users/unfriend/', { user_id: f.id }).catch(() => {})));
    setSel(null); refresh();
  };

  // call history: delete picked rows, or everything
  const deleteSelectedCalls = async () => {
    const ids = callSel || [];
    if (!ids.length) return;
    const ok = await ask({ type: 'confirm', title: `Delete ${ids.length} call${ids.length > 1 ? 's' : ''}?`, message: 'Removed from your call history only.', danger: true, okText: 'Delete' });
    if (!ok) return;
    try { await api.post('calls/delete/', { ids }); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
    setCallSel(null); fetchCalls();
  };
  const clearAllCalls = async () => {
    const ok = await ask({ type: 'confirm', title: 'Clear all call history?', message: 'Removed from your call history only.', danger: true, okText: 'Clear all' });
    if (!ok) return;
    try { await api.post('calls/clear/'); } catch (e) { ask({ type: 'alert', title: errMsg(e, 'Failed') }); }
    setCallSel(null); fetchCalls();
  };
  const toggleCall = (id) => setCallSel((s) => { const n = (s || []).includes(id) ? s.filter((k) => k !== id) : [...(s || []), id]; return n.length ? n : null; });

  const friendRow = (friend) => {
    const ov = friend.ov;
    const typedText = lastText(ov, me?.id, true);
    const key = `f${friend.id}`;
    return (
      <ChatRow
        key={friend.id}
        avatar={<span onClick={(e) => openStatusOf(e, friend.id)} role={statusRing(friend.id) ? 'button' : undefined} aria-label={statusRing(friend.id) ? `View ${friend.username}'s status` : undefined} style={{ display: 'inline-flex' }}><Avatar src={friend.profile_picture} name={friend.username} size={52} online={friend.is_online} T={T} ring={statusRing(friend.id)} /></span>}
        title={<>{shownName(friend.username)}<Tick on={friend.is_verified} /></>}
        subtitle={ov?.is_locked ? 'Locked chat' : (getDraft(friend.username) ? <><span style={{ color: '#ff3b30' }}>Draft: </span>{getDraft(friend.username)}</> : typedText || (friend.is_online ? 'Online' : 'Say hi'))}
        subtitleHot={!typedText && friend.is_online}
        time={formatListTime(ov?.last_message?.created_at)}
        unread={friend.unread_count}
        pinned={ov?.is_pinned}
        muted={ov?.is_muted}
        locked={ov?.is_locked}
        selectMode={!!sel} selected={!!sel && sel.includes(key)} onToggle={() => toggleSel(key)} onLongPress={() => startSel(key)}
        onOpen={() => openFriend(friend)}
        menuOpen={rowMenu === key}
        setMenuOpen={(v) => { setMuteFor(null); setRowMenu(v ? key : null); }}
        menu={buildMenu(key, { friend_id: friend.id }, { is_pinned: ov?.is_pinned, is_muted: ov?.is_muted, is_archived: ov?.is_archived }, [
          [friend.is_blocked ? 'Unblock' : 'Block', () => (friend.is_blocked ? doUnblock(friend.id) : doBlock(friend)), !friend.is_blocked],
          ['Unfriend', () => doUnfriend(friend), true],
        ])}
      />
    );
  };

  const groupRow = (group) => {
    const key = `g${group.chat_id}`;
    return (
      <ChatRow
        key={group.chat_id}
        avatar={group.group_photo
          ? <Avatar src={group.group_photo} name={group.group_name} size={52} T={T} />
          : <div className="sc-ring" style={{ background: 'var(--raised)', padding: 0 }}><div style={{ width: 52, height: 52, display: 'grid', placeItems: 'center', border: 0, color: 'var(--accent)', fontSize: 24 }}><BiGroup /></div></div>}
        title={group.group_name}
        subtitle={group.is_locked ? 'Locked chat' : (lastText(group, me?.id) || `${group.member_count} members`)}
        time={formatListTime(group.last_message?.created_at)}
        unread={group.unread_count}
        pinned={group.is_pinned}
        muted={group.is_muted}
        locked={group.is_locked}
        selectMode={!!sel} selected={!!sel && sel.includes(key)} onToggle={() => toggleSel(key)} onLongPress={() => startSel(key)}
        onOpen={() => openGroup(group)}
        menuOpen={rowMenu === key}
        setMenuOpen={(v) => { setMuteFor(null); setRowMenu(v ? key : null); }}
        menu={buildMenu(key, { chat_id: group.chat_id }, group)}
      />
    );
  };

  const tabTitle = { chats: t('Messages'), groups: t('Groups'), status: t('Status'), calls: t('Calls'), profile: t('You') }[activeTab];
  const tabSub = {
    chats: `Hi ${currentUsername}`,
    groups: `${groups.length} group${groups.length === 1 ? '' : 's'}`,
    status: 'Disappears after 24 hours',
    calls: missedCalls ? `${missedCalls} missed` : 'Recent calls',
    profile: 'Your profile and settings',
  }[activeTab];
  const unreadActivity = activity.filter((a) => !a.is_read).length;
  const bellCount = pendingRequests.length + unreadActivity;
  const closeBell = () => {
    setShowRequests(false);
    if (unreadActivity) {
      setActivity((rows) => rows.map((a) => ({ ...a, is_read: true })));
      api.post('activity/read/').catch(() => {});
    }
  };
  const badges = { chats: hasNewMessage, groups: groupUnread, calls: missedCalls > 0 };

  return (
    <div className={`home-shell ${T.light ? 't-light' : ''}`} style={themeVars(T)}>
      <style>{THEME_CSS}</style>
      {modal}

      <div className="sc-card">
        {(sel || callSel) && (
          <header className="sc-top sc-selbar">
            <button type="button" className="sc-iconbtn" aria-label="Cancel selection" onClick={() => { setSel(null); setCallSel(null); }}><BiX /></button>
            <b className="sc-selcount">{(sel || callSel).length} selected</b>
            <div className="sc-top-actions">
              <button type="button" className="sc-iconbtn" aria-label="Select all" onClick={() => (sel ? setSel(visibleKeys()) : setCallSel(calls.filter((c) => !['ringing', 'ongoing'].includes(c.status)).map((c) => c.id)))}><BiCheckCircle /></button>
              {sel && selFriends().length > 0 && <button type="button" className="sc-iconbtn" aria-label="Unfriend selected" onClick={unfriendSelected}><BiUserMinus /></button>}
              <button type="button" className="sc-iconbtn" style={{ color: '#ff6b7d' }} aria-label="Delete selected" onClick={sel ? clearSelected : deleteSelectedCalls}><BiTrash /></button>
            </div>
          </header>
        )}
        {!sel && !callSel && <header className="sc-top">
          <span className="sc-wordmark" aria-label="Chatzy"><span className="w1">Chatzy</span></span>
          <div className="sc-top-actions">
            <button type="button" className="sc-iconbtn" style={{ position: 'relative' }} aria-label={`Notifications${bellCount ? ` (${bellCount})` : ''}`} onClick={() => setShowRequests(true)}>
              <BiBell />
              {bellCount > 0 && <span key={bellCount} className="sc-badge" style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, fontSize: 11 }}>{bellCount}</span>}
            </button>
            <button type="button" className="sc-iconbtn" aria-label="Find people" onClick={() => { setFindQuery(''); setShowFind(true); }}><BiUserPlus /></button>
          </div>
        </header>}
        <button type="button" className="sc-kandy-fab" aria-label="Ask Kandy, the AI friend" onClick={() => navigate('/kandy')}><span className="kf-orb" /><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg></button>
        <button type="button" className="sc-feedback-fab" aria-label="Send feedback" onClick={() => setShowFeedback(true)}><BiMessageSquareDetail /></button>

        <h1 className="sc-title">{tabTitle}<small>{tabSub}</small></h1>

        <PullIndicator pull={pullState.pull} busy={pullState.busy} />
        <div key={activeTab} ref={bodyRef} className={`sc-body hide-scroll ${tabAnim.current}`}>

          {/* ------------------------------------------------ CHATS */}
          {activeTab === 'chats' && (
            <>
              <label className="sc-search">
                <BiSearch style={{ fontSize: 20 }} />
                <input type="text" placeholder={t('Search friends and chats')} value={searchQuery}
                  onChange={handleSearch} aria-label="Search chats" />
                <button type="button" onClick={() => setGlobalOpen(true)} style={{ border: 0, background: 'transparent', color: 'var(--accent)', fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>In messages</button>
              </label>
              {globalOpen && <GlobalSearch T={T} onClose={() => setGlobalOpen(false)} onOpen={(r) => { setGlobalOpen(false); navigate(`/chat/${encodeURIComponent(r.name)}`, { state: r.is_group ? { chatId: r.chat_id } : {} }); }} />}

              {!ql && <NotesStrip T={T} me={me} notes={notes} friends={friends} onEditMine={() => setNoteOpen(true)} onLiked={fetchNotes} onError={(m) => ask({ type: 'alert', title: m })} />}

              {(!ql || 'kandy ai'.includes(ql)) && !sel && (
                <div className="sc-row" role="button" tabIndex={0} onClick={() => navigate('/kandy')} onKeyDown={(e) => { if (e.key === 'Enter') navigate('/kandy'); }}>
                  <KandyOrb size={52} />
                  <div className="sc-row-main"><h3 className="sc-row-name"><span className="t">Kandy</span><span className="sc-badge" style={{ position: 'static', minWidth: 0, height: 18, padding: '0 7px', fontSize: 10.5 }}>AI</span></h3><span className="sc-row-sub">Your AI friend. Ask me anything</span></div>
                  <BiChevronRight style={{ fontSize: 22, color: 'var(--sub)' }} />
                </div>
              )}

              {!ql && archivedCount > 0 && (
                <div className="sc-row" role="button" tabIndex={0} onClick={() => setShowArchived((v) => !v)} onKeyDown={(e) => { if (e.key === 'Enter') setShowArchived((v) => !v); }}>
                  <span className="sc-iconbtn" style={{ width: 52, height: 52, borderRadius: 20 }}><BiArchive /></span>
                  <div className="sc-row-main"><h3 className="sc-row-name"><span className="t">Archived</span></h3><span className="sc-row-sub">{archivedCount} chat{archivedCount > 1 ? 's' : ''} tucked away</span></div>
                  <BiChevronRight style={{ fontSize: 22, color: 'var(--sub)', transform: showArchived ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }} />
                </div>
              )}
              {!ql && showArchived && (<>{archivedFriends.map(friendRow)}{archivedGroups.map(groupRow)}</>)}

              {liveFriends.filter((f) => byQuery(f.username)).map(friendRow)}
              {ql && liveGroups.filter((g) => byQuery(g.group_name)).map(groupRow)}

              {ql && liveFriends.filter((f) => byQuery(f.username)).length > 0 && (
                <button type="button" className="sc-btn ghost" style={{ width: '100%', margin: '8px 0' }} onClick={() => { setFindQuery(searchQuery.trim()); setShowFind(true); }}><BiUserPlus /> Search "{searchQuery.trim()}" in all people</button>
              )}
              {ql && liveFriends.filter((f) => byQuery(f.username)).length === 0 && liveGroups.filter((g) => byQuery(g.group_name)).length === 0 && (
                <div className="sc-empty">
                  <b>No chat named "{searchQuery.trim()}"</b>
                  <button type="button" className="sc-btn" style={{ marginTop: 12 }} onClick={() => { setFindQuery(searchQuery.trim()); setShowFind(true); }}><BiUserPlus /> Find "{searchQuery.trim()}" in people</button>
                </div>
              )}

              {firstLoad && friends.length === 0 && !ql && <SkelRows />}
              {!firstLoad && friends.length === 0 && !ql && (
                <div className="sc-empty">
                  <Logo size={72} style={{ margin: '0 auto' }} />
                  <b>No chats yet</b>
                  Add a friend with their Chatzy ID or QR code to start chatting.
                  <div style={{ marginTop: 16 }}><button type="button" className="sc-btn" onClick={() => { setFindQuery(''); setShowFind(true); }}><BiUserPlus /> Find people</button></div>
                </div>
              )}
            </>
          )}

          {/* ------------------------------------------------ GROUPS */}
          {activeTab === 'groups' && (
            <>
              <button type="button" className="sc-btn ghost" style={{ width: '100%', margin: '2px 0 8px' }} onClick={() => setShowNewGroup(true)}><BiPlus /> New group</button>
              {liveGroups.map(groupRow)}
              {liveGroups.length === 0 && (
                <div className="sc-empty"><BiGroup style={{ fontSize: 40, color: 'var(--accent)' }} /><b>No groups yet</b>Create one and add your friends.
                  <div style={{ marginTop: 16 }}><button type="button" className="sc-btn" onClick={() => setShowNewGroup(true)}><BiPlus /> New group</button></div>
                </div>
              )}
            </>
          )}

          {/* ------------------------------------------------ STATUS */}
          {activeTab === 'status' && (
            <StatusTab T={T} rowBg="var(--surface)" me={me} currentUsername={currentUsername} friends={friends} statuses={statuses} refreshStatuses={fetchStatuses}
              openUserId={jumpStatus} onOpened={() => setJumpStatus(null)} onViewerClosed={() => { if (returnTab.current) { setActiveTab(returnTab.current); returnTab.current = null; } }} />
          )}

          {/* ------------------------------------------------ CALLS */}
          {activeTab === 'calls' && (
            <>
              {calls.length > 0 && !callSel && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 4px 6px', fontSize: 12.5, color: 'var(--sub)' }}>
                  <span>Press and hold a call to select</span>
                  <button type="button" onClick={clearAllCalls} style={{ border: 0, background: 'transparent', color: '#ff6b7d', fontWeight: 700, fontSize: 12.5 }}>Clear all</button>
                </div>
              )}
              {calls.length === 0 ? (
                <div className="sc-empty"><BiPhoneCall style={{ fontSize: 40, color: 'var(--accent)' }} /><b>No calls yet</b>Open a chat and tap the phone icon.</div>
              ) : calls.map((c) => {
                const missed = c.status === 'missed' || c.status === 'declined';
                const outgoingCall = c.direction === 'outgoing';
                const label = c.status === 'completed' ? formatDuration(c.duration) || 'Completed'
                  : c.status === 'ringing' ? 'Ringing…' : c.status === 'ongoing' ? 'Ongoing' : (c.status === 'declined' ? 'Declined' : 'Missed');
                const bad = missed && !outgoingCall;
                return (
                  <div key={c.id} className={`sc-row${callSel && callSel.includes(c.id) ? ' picked' : ''}`} style={{ cursor: 'default' }}
                    onClick={() => { if (callSel) toggleCall(c.id); }}
                    onContextMenu={(e) => { e.preventDefault(); if (!callSel && !['ringing', 'ongoing'].includes(c.status)) setCallSel([c.id]); }}
                    onTouchStart={(e) => { if (callSel || ['ringing', 'ongoing'].includes(c.status)) return; const tm = setTimeout(() => setCallSel([c.id]), 550); e.currentTarget.ontouchend = () => clearTimeout(tm); e.currentTarget.ontouchmove = () => clearTimeout(tm); }}>
                    {callSel && <span className={`sc-check${callSel.includes(c.id) ? ' on' : ''}`} aria-hidden="true">{callSel.includes(c.id) && <BiCheck />}</span>}
                    <Avatar name={c.peer_name} size={48} T={T} />
                    <div className="sc-row-main">
                      <h3 className="sc-row-name" style={bad ? { color: '#ff7d8c' } : undefined}><span className="t">{c.peer_name}</span></h3>
                      <span className="sc-row-sub" style={{ display: 'flex', alignItems: 'center', gap: 5, color: bad ? '#ff7d8c' : undefined }}>
                        {outgoingCall ? <BiPhoneOutgoing /> : <BiPhoneIncoming />}{c.call_type === 'video' ? 'Video' : 'Voice'} · {label} · {formatListTime(c.started_at)}
                      </span>
                    </div>
                    {!callSel && <button type="button" className="sc-iconbtn" aria-label="Voice call" onClick={() => startCall({ friendId: c.peer_id, name: c.peer_name, callType: 'audio' })}><BiPhoneCall /></button>}
                    {!callSel && <button type="button" className="sc-iconbtn" aria-label="Video call" onClick={() => startCall({ friendId: c.peer_id, name: c.peer_name, callType: 'video' })}><BiVideo /></button>}
                  </div>
                );
              })}
            </>
          )}

          {/* ------------------------------------------------ YOU */}
          {activeTab === 'profile' && (
            <ProfileHub
              T={T} me={me} currentUsername={currentUsername} ask={ask} refresh={refresh}
              appTheme={appTheme} changeAppTheme={changeAppTheme}
              notifPerm={notifPerm} enableNotifications={enableNotifications}
              blockedUsers={blockedUsers} doUnblock={doUnblock}
              deleteAccount={deleteAccount} doLogout={doLogout} onAddUser={addByUsername}
            />
          )}
        </div>

        <NavBar tab={activeTab} setTab={(t) => { setRowMenu(null); setSel(null); setCallSel(null); setActiveTab(t); }} badges={badges} onReels={() => navigate('/reels')} />
      </div>

      {showRequests && (
        <RequestsSheet T={T} pending={pendingRequests} sent={sentRequests} onClose={closeBell}
          activity={activity}
          onMessage={(r) => { closeBell(); openFriend({ id: r.sender, username: r.sender_name }); }}
          onAccept={(r) => handleRequestAction(r.id, 'accepted')} onDecline={(r) => handleRequestAction(r.id, 'declined')} onCancel={cancelRequest} />
      )}
      {showFeedback && <FeedbackSheet T={T} onClose={() => setShowFeedback(false)} ask={ask} />}
      {showFind && (
        <FindPeopleSheet T={T} me={me} friends={friends} pending={pendingRequests} sent={sentRequests} initialQuery={findQuery}
          onAdd={(u) => sendRequest(u.id, u.username)} onCancel={cancelRequest} onAccept={(r) => handleRequestAction(r.id, 'accepted')}
          onUnfriend={doUnfriend} onOpenQr={() => setShowQr(true)} onClose={() => setShowFind(false)} />
      )}
      {noteOpen && <NoteSheet T={T} current={notes.mine} onClose={() => setNoteOpen(false)} onSaved={fetchNotes} />}
      {showQr && <QrSheet T={T} me={me} onClose={() => setShowQr(false)} onAddUser={(u) => { setShowQr(false); addByUsername(u); }} />}

      {showNewGroup && (
        <Sheet T={T} title="New group" onClose={() => setShowNewGroup(false)}>
          <label className="sc-label">Group name</label>
          <input className="sc-field" placeholder="Weekend plan" value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={60} />
          <label className="sc-label">Add friends ({selectedGroupMembers.length} selected)</label>
          <div className="sc-set-group">
            {friends.length === 0 && <p style={{ margin: 0, padding: 16, color: 'var(--sub)' }}>Add a friend first.</p>}
            {friends.map((friend) => (
              <button key={friend.id} type="button" className="sc-set" onClick={() => toggleGroupMember(friend.id)} aria-pressed={selectedGroupMembers.includes(friend.id)}>
                <Avatar src={friend.profile_picture} name={friend.username} size={38} T={T} />
                <span className="txt"><b>{friend.username}</b></span>
                <span className="sc-iconbtn" style={{ width: 28, height: 28, fontSize: 18, background: selectedGroupMembers.includes(friend.id) ? 'var(--accent)' : 'var(--raised)', color: '#fff' }}>{selectedGroupMembers.includes(friend.id) && <BiCheck />}</span>
              </button>
            ))}
          </div>
          <button type="button" className="sc-btn" style={{ width: '100%' }} onClick={async () => { if (await handleCreateGroup()) setShowNewGroup(false); }}>Create group</button>
        </Sheet>
      )}
    </div>
  );
}

export default Home;
