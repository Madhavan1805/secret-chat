// Kandy: the built-in AI friend. Talks to /api/kandy/ (the Groq key lives on the server, never in the app).
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { BiArrowBack, BiSend, BiMicrophone, BiMicrophoneOff, BiStop, BiVolumeFull, BiVolumeMute, BiTrash, BiX, BiImageAlt, BiPaperclip, BiDotsVerticalRounded, BiPlus, BiHistory, BiFile, BiTime, BiCheck } from 'react-icons/bi';
import api from './api';
import { errMsg } from './config';
import { KandyOrb } from './KandyOrb';
import { THEME_CSS, resolveTheme, getAppTheme, setAppTheme, themeVars, paintPage } from './theme';
import { setUiScale } from './uiScale';
import { confetti } from './confetti';

const SUGGESTIONS = ['Hi Kandy, ena panra?', 'Oru joke sollu', 'Tamil la pesu', '/imagine a cat astronaut on the moon'];
const IMAGINE = /^\s*(?:\/imagine|imagine|draw|\/draw)\s+(.{3,300})$/i;
// free image generator that needs no key; the picture is fetched straight from it by the phone
const imageUrl = (prompt) => `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`;
// Kandy's voice: the server turns the text into an mp3 (works in the APK and has Tamil); the phone's own voice is the fallback
let curAudio = null;
const stopAudio = () => { if (curAudio) { try { curAudio.pause(); } catch (e) { /* ignore */ } curAudio = null; } };
const sayServer = async (reply) => {
  const r = await api.post('kandy/speak/', { text: reply }, { responseType: 'blob', timeout: 25000 });
  const url = URL.createObjectURL(r.data);
  stopAudio();
  const a = new Audio(url);
  curAudio = a;
  await new Promise((resolve, reject) => {
    const done = () => { URL.revokeObjectURL(url); if (curAudio === a) curAudio = null; resolve(true); };
    a.onended = done;
    a.onpause = done;
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error('audio')); };
    a.play().catch(reject);
  });
  return true;
};
const sayAsync = async (reply) => {
  if (!reply) return false;
  try { return await sayServer(reply); } catch (e) { /* fall back to the phone's own voice */ }
  return saySynth(reply);
};
const saySynth = (reply) => new Promise((resolve) => {
  const synth = window.speechSynthesis;
  if (!synth || !reply) return resolve(false);
  synth.cancel();
  const u = new SpeechSynthesisUtterance(reply);
  const want = isTamil(reply) ? 'ta' : 'en';
  const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(want));
  if (!v && want === 'ta') return resolve(false);   // no Tamil voice installed: show the text instead
  if (v) { u.voice = v; u.lang = v.lang; }
  const guard = setTimeout(() => { synth.cancel(); resolve(true); }, Math.min(60000, 4000 + reply.length * 120));
  u.onend = u.onerror = () => { clearTimeout(guard); resolve(true); };
  synth.speak(u);
});
const isTamil = (s) => /[஀-௿]/.test(s || '');
// Chat history, like ChatGPT / Gemini: many conversations, each with a title taken from the first question.
const uname = () => { try { return localStorage.getItem('username') || 'me'; } catch (e) { return 'me'; } };
const oldKey = () => `kandy_chat_v1:${uname()}`;
const convKey = () => `kandy_convs_v2:${uname()}`;
const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const titleOf = (msgs) => {
  const u = (msgs || []).find((m) => m.role === 'user');
  const t = ((u && u.content) || 'New chat').replace(/\s+/g, ' ').trim();
  return t.length > 42 ? `${t.slice(0, 40)}…` : t;
};
const loadConvs = () => {
  try {
    const v = JSON.parse(localStorage.getItem(convKey()) || 'null');
    if (v && Array.isArray(v.list)) return v;
  } catch (e) { /* fall through */ }
  let first = [];
  try { const o = JSON.parse(localStorage.getItem(oldKey()) || '[]'); if (Array.isArray(o)) first = o.slice(-60); } catch (e) { /* none */ }
  const id = newId();
  return { active: id, list: first.length ? [{ id, title: titleOf(first), t: Date.now(), msgs: first }] : [] };
};
const saveConvs = (state) => {
  const trim = { ...state, list: state.list.slice(0, 40).map((c) => ({ ...c, msgs: c.msgs.slice(-60) })) };
  try { localStorage.setItem(convKey(), JSON.stringify(trim)); } catch (e) { /* storage full or blocked */ }
};
const ago = (t) => {
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
// pictures are shrunk before they are sent (about 1000 px, JPEG): fast, and small enough for the server
const shrinkImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => {
    const draw = (max, q) => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    };
    const data = draw(1024, 0.8);
    const thumb = draw(120, 0.6);
    URL.revokeObjectURL(url);
    resolve({ data, thumb });
  };
  im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
  im.src = url;
});
// ---- actions: Kandy proposes, the user confirms anything that sends, calls or schedules ----
const SIZE_VAL = { smallest: 0.8, small: 0.9, default: 1, large: 1.1, largest: 1.2 };
const MODE_NAME = { default: 'Wax & Ink (dark)', midnight: 'Midnight', light: 'Light', classic: 'Classic' };
const PAGE_NAME = { home: 'Messages', groups: 'Groups', status: 'Status', calls: 'Calls', reels: 'Reels', kandy: 'Kandy', profile: 'Your profile', settings: 'Settings', feedback: 'Feedback', whatsnew: "What's new" };
const NEEDS_CONFIRM = new Set(['send_message', 'start_call', 'schedule_message', 'remind']);
const localIso = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, '0'), o = -d.getTimezoneOffset(), a = Math.abs(o);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${o >= 0 ? '+' : '-'}${p(Math.floor(a / 60))}:${p(a % 60)}`;
};
const whenText = (iso) => { try { return new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return iso; } };
const describe = (a) => ({
  send_message: `Send to ${a.name}: "${a.text}"`,
  start_call: `${a.call_type === 'video' ? 'Video' : 'Voice'} call ${a.name}`,
  schedule_message: `Send to ${a.name} on ${whenText(a.at)}: "${a.text}"`,
  remind: `Remind you on ${whenText(a.at)}: ${a.text}`,
  open_chat: `Open chat with ${a.name}`,
  open_page: `Open ${PAGE_NAME[a.page] || a.page}`,
  set_theme: `Switch theme to ${MODE_NAME[a.mode] || a.mode}`,
  set_display_size: `Set display size to ${a.size}`,
  catch_up: 'Catch you up on unread messages',
  show_scheduled: 'Show your scheduled messages and reminders',
  admin_stats: 'Show app stats',
}[a.type] || 'Do this');
const TEXT_EXT = /\.(txt|md|csv|json|log|xml|html|css|js|jsx|ts|py|java|c|cpp|sql|yaml|yml|ini)$/i;
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function Kandy() {
  const navigate = useNavigate();
  const T = resolveTheme(getAppTheme());
  const [convs, setConvs] = useState(loadConvs);
  const [msgs, setMsgs] = useState(() => { const c = loadConvs(); const a = c.list.find((x) => x.id === c.active); return a ? a.msgs : []; });
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [attach, setAttach] = useState(null);                 // { kind: 'image'|'file', name, data?, thumb?, text? } waiting to be sent
  const fileRef = useRef(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [speakOn, setSpeakOn] = useState(() => { try { return localStorage.getItem('kandy_speak') !== '0'; } catch (e) { return true; } });   // voice replies are on until the user turns them off
  const [listening, setListening] = useState(false);
  const [micLang, setMicLang] = useState(() => { try { return localStorage.getItem('kandy_mic') || 'en-IN'; } catch (e) { return 'en-IN'; } });
  const [live, setLive] = useState(false);
  const [sched, setSched] = useState(null);      // list of scheduled items when the panel is open
  const [liveState, setLiveState] = useState('listening');   // listening | thinking | speaking | paused
  const [caption, setCaption] = useState('');
  const friendsRef = useRef([]);
  const endRef = useRef(null);
  const recRef = useRef(null);
  const taRef = useRef(null);
  const msgsRef = useRef(msgs);
  const liveRef = useRef(false);
  const pausedRef = useRef(false);
  const langRef = useRef(micLang);
  msgsRef.current = msgs; langRef.current = micLang;

  useEffect(() => { paintPage(T); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Kandy needs to know your friends so she can open chats, send messages and call
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [u, r, me] = await Promise.all([api.get('users/'), api.get('requests/'), api.get('users/me/').catch(() => null)]);
        const myId = me && me.data && me.data.id;
        const ids = new Set((r.data || []).filter((x) => x.status === 'accepted').map((x) => (x.sender === myId ? x.receiver : x.sender)));
        if (!off) friendsRef.current = (u.data || []).filter((x) => ids.has(x.id)).map((x) => ({ id: x.id, name: x.username }));
      } catch (e) { /* Kandy still chats; she just can't act on friends */ }
    })();
    return () => { off = true; };
  }, []);
  // keep the open conversation inside the history list (and save it)
  useEffect(() => {
    setConvs((c) => {
      const has = c.list.some((x) => x.id === c.active);
      let list = c.list;
      if (has) list = c.list.map((x) => (x.id === c.active ? { ...x, msgs, t: msgs.length ? Date.now() : x.t, title: msgs.length ? titleOf(msgs) : x.title } : x));
      else if (msgs.length) list = [{ id: c.active, title: titleOf(msgs), t: Date.now(), msgs }, ...c.list];
      const next = { ...c, list: [...list].sort((a, b) => b.t - a.t) };
      saveConvs(next);
      return next;
    });
  }, [msgs]);
  useEffect(() => { endRef.current && endRef.current.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  useEffect(() => () => {
    liveRef.current = false;
    try { recRef.current && recRef.current.abort(); window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  }, []);

  const grow = () => { const el = taRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; };
  useEffect(grow, [text]);

  const stopVoice = () => { stopAudio(); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } };

  // One turn: add the user's line, get Kandy's answer (or a picture), add it. Returns the spoken-friendly reply text.
  const ask = async (q, { voice = false, att = null } = {}) => {
    const prev = msgsRef.current;
    const img = att ? null : IMAGINE.exec(q);
    const userMsg = { role: 'user', content: q, ...(att ? { attach: { kind: att.kind, name: att.name, thumb: att.thumb } } : {}) };
    if (img) {
      const reply = { role: 'assistant', content: `Here's "${img[1].trim()}"`, image: imageUrl(img[1].trim()) };
      setMsgs([...prev, userMsg, reply]);
      return reply.content;
    }
    const next = [...prev, userMsg];
    setMsgs(next); setBusy(true); setErr('');
    try {
      const history = next.filter((m) => !m.image).slice(-12).map((m) => ({ role: m.role, content: m.content }));
      const body = { messages: history, voice };
      if (att && att.kind === 'image') body.image = att.data;
      if (att && att.kind === 'file') body.attachment = { name: att.name, text: att.text };
      if (!att) { body.actions = true; body.friends = friendsRef.current.map((f) => f.name); body.now = localIso(); }
      const res = await api.post('kandy/', body);
      const reply = (res.data && res.data.reply) || '';
      const action = !att && res.data && res.data.action ? res.data.action : null;
      const idx = next.length;
      setMsgs((m) => [...m, { role: 'assistant', content: reply, ...(action ? { action, astate: NEEDS_CONFIRM.has(action.type) ? 'pending' : 'running' } : {}) }]);
      if (action && !NEEDS_CONFIRM.has(action.type)) setTimeout(() => runAction(idx, action), 700);
      return reply;
    } catch (e) {
      setErr(errMsg(e, "Kandy can't reach her brain right now."));
      return '';
    } finally { setBusy(false); }
  };

  const mark = (idx, astate, anote) => setMsgs((m) => m.map((x, i) => (i === idx ? { ...x, astate, anote } : x)));
  const addBot = (content) => setMsgs((m) => [...m, { role: 'assistant', content }]);
  const friendOf = (name) => friendsRef.current.find((f) => f.name.toLowerCase() === String(name).toLowerCase());
  const runAction = async (idx, a) => {
    mark(idx, 'running');
    try {
      switch (a.type) {
        case 'open_chat': { const f = friendOf(a.name); if (!f) throw new Error('Friend not found'); endLive(); navigate(`/chat/${encodeURIComponent(f.name)}`, { state: { friendId: f.id } }); return; }
        case 'open_page': {
          endLive();
          if (a.page === 'reels') navigate('/reels');
          else if (a.page === 'kandy') { mark(idx, 'done', 'You are already here'); return; }
          else navigate('/home', { state: { tab: { home: 'chats', groups: 'groups', status: 'status', calls: 'calls', profile: 'profile', settings: 'profile', whatsnew: 'profile', feedback: 'profile' }[a.page] || 'chats', feedback: a.page === 'feedback' } });
          return;
        }
        case 'set_theme': { setAppTheme(a.mode); paintPage(resolveTheme(a.mode)); window.dispatchEvent(new Event('storage')); mark(idx, 'done', `Theme: ${MODE_NAME[a.mode]}. Open Home to see it everywhere.`); return; }
        case 'set_display_size': { setUiScale(SIZE_VAL[a.size]); mark(idx, 'done', `Display size: ${a.size}`); return; }
        case 'send_message': {
          const f = friendOf(a.name); if (!f) throw new Error('Friend not found');
          const fd = new FormData(); fd.append('receiver', f.id); fd.append('content', a.text);
          await api.post('messages/', fd); mark(idx, 'done', `Sent to ${a.name}`); return;
        }
        case 'start_call': {
          const f = friendOf(a.name); if (!f) throw new Error('Friend not found');
          window.dispatchEvent(new CustomEvent('chat:start-call', { detail: { friendId: f.id, name: f.name, callType: a.call_type } }));
          mark(idx, 'done', `Calling ${a.name}…`); return;
        }
        case 'schedule_message': {
          const f = friendOf(a.name); if (!f) throw new Error('Friend not found');
          await api.post('scheduled/', { kind: 'message', receiver: f.id, text: a.text, at: a.at }); mark(idx, 'done', `Scheduled for ${whenText(a.at)}`); confetti(); return;
        }
        case 'remind': await api.post('scheduled/', { kind: 'reminder', text: a.text, at: a.at }); mark(idx, 'done', `Reminder set for ${whenText(a.at)}`); confetti(); return;
        case 'catch_up': { const r = await api.post('kandy/catchup/'); mark(idx, 'done'); addBot(r.data.reply); if (speakOn && r.data.reply) sayAsync(r.data.reply); return; }
        case 'show_scheduled': {
          const r = await api.get('scheduled/'); mark(idx, 'done');
          addBot(r.data.length ? r.data.map((s) => `• ${whenText(s.send_at)}: ${s.kind === 'reminder' ? 'Reminder' : `To ${s.to}`} - ${s.text}`).join('\n') : 'Nothing is scheduled.');
          setSched(r.data); return;
        }
        case 'admin_stats': {
          const d = (await api.get('admin-api/stats/')).data; mark(idx, 'done');
          addBot(`Users ${d.total} · online ${d.online} · new today ${d.new_today}\nMessages today ${d.messages_today} · active 24h ${d.active_24h}\nOpen reports ${d.open_reports} · open feedback ${d.open_feedback} · banned ${d.banned}`); return;
        }
        default: mark(idx, 'error', 'Unknown action');
      }
    } catch (e) { mark(idx, 'error', errMsg(e, 'That did not work.')); }
  };
  const cancelSched = async (id) => {
    try { await api.delete(`scheduled/${id}/`); setSched((s) => (s || []).filter((x) => x.id !== id)); } catch (e) { setErr(errMsg(e, 'Could not cancel that.')); }
  };
  const openSched = async () => {
    setMenu(false);
    try { const r = await api.get('scheduled/'); setSched(r.data); } catch (e) { setErr(errMsg(e, 'Could not load scheduled items.')); }
  };

  const send = async (raw) => {
    const q = (raw ?? text).trim() || (attach ? (attach.kind === 'image' ? 'What is in this picture? Explain it.' : 'Explain what this file says.') : '');
    if (!q || busy) return;
    const att = attach;
    setText(''); setAttach(null); stopVoice();
    const reply = await ask(q, { att });
    if (reply && speakOn) sayAsync(reply);
  };

  // ---- voice typing (one phrase -> send) ----
  const listenOnce = (lang, onText) => new Promise((resolve, reject) => {
    const rec = new SR();
    rec.lang = lang; rec.interimResults = true; rec.continuous = false;
    let finalText = '', interim = '', code = '';
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finalText += t; else interim += t; }
      onText && onText((finalText + interim).trim());
    };
    rec.onerror = (e) => { code = e.error; };
    rec.onend = () => { recRef.current = null; (code && code !== 'no-speech' && code !== 'aborted') ? reject(new Error(code)) : resolve((finalText || interim).trim()); };
    recRef.current = rec;
    try { rec.start(); } catch (e) { reject(e); }
  });
  const micMessage = (c) => (c === 'not-allowed' || c === 'service-not-allowed' ? 'Microphone is blocked. Allow it in your browser settings.'
    : c === 'audio-capture' ? 'No microphone found.' : c === 'network' ? 'Voice needs an internet connection in this browser.' : `The microphone stopped (${c}).`);

  const dictate = async () => {
    if (!SR) { setErr('This browser has no voice typing. Try Chrome or Edge.'); return; }
    if (listening) { recRef.current && recRef.current.stop(); return; }
    stopVoice(); setListening(true); setErr('');
    let heard = '';
    try { heard = await listenOnce(micLang, setText); } catch (e) { setErr(micMessage(e.message)); }
    setListening(false);
    if (heard) { setText(''); const reply = await ask(heard); if (reply && speakOn) sayAsync(reply); }
  };

  // ---- Live: hands-free voice conversation (listen -> think -> speak -> listen ...) ----
  const endLive = () => {
    liveRef.current = false; setLive(false); setCaption('');
    try { recRef.current && recRef.current.abort(); } catch (e) { /* ignore */ }
    stopVoice();
  };
  const startLive = async () => {
    if (!SR) { setErr('Live voice needs Chrome or Edge.'); return; }
    if (liveRef.current) return;
    liveRef.current = true; pausedRef.current = false; setLive(true); setErr(''); stopVoice();
    let misses = 0;
    while (liveRef.current) {
      if (pausedRef.current) { setLiveState('paused'); await new Promise((r) => setTimeout(r, 300)); continue; }
      setLiveState('listening'); setCaption('');
      let heard = '';
      try { heard = await listenOnce(langRef.current, setCaption); }
      catch (e) { setErr(micMessage(e.message)); break; }
      if (!liveRef.current) break;
      if (!heard) { misses += 1; if (misses >= 6) { setErr('I could not hear anything, so Live stopped.'); break; } await new Promise((r) => setTimeout(r, 250)); continue; }
      misses = 0;
      setLiveState('thinking'); setCaption(heard);
      const reply = await ask(heard, { voice: true });
      if (!liveRef.current) break;
      if (reply) { setLiveState('speaking'); setCaption(reply); await sayAsync(reply); }
      else if (err) await new Promise((r) => setTimeout(r, 800));
    }
    liveRef.current = false; setLive(false); setCaption(''); stopVoice();
  };
  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    if (pausedRef.current) { try { recRef.current && recRef.current.abort(); } catch (e) { /* ignore */ } stopVoice(); setLiveState('paused'); }
  };
  const interrupt = () => { if (liveState === 'speaking') stopVoice(); };   // tap the orb to cut Kandy off

  const toggleSpeak = () => { const v = !speakOn; setSpeakOn(v); try { localStorage.setItem('kandy_speak', v ? '1' : '0'); } catch (e) { /* ignore */ } if (!v) stopVoice(); };
  const toggleLang = () => { const v = micLang === 'en-IN' ? 'ta-IN' : 'en-IN'; setMicLang(v); try { localStorage.setItem('kandy_mic', v); } catch (e) { /* ignore */ } };
  // ---- history ----
  const newChat = () => {
    stopVoice(); setMenu(false); setDrawer(false); setErr(''); setAttach(null); setText('');
    if (!msgsRef.current.length) return;
    setConvs((c) => { const n = { ...c, active: newId() }; saveConvs(n); return n; });
    setMsgs([]);
  };
  const openConv = (id) => {
    const c = convs.list.find((x) => x.id === id);
    if (!c) return;
    stopVoice(); setDrawer(false); setErr(''); setAttach(null);
    setConvs((cur) => { const n = { ...cur, active: id }; saveConvs(n); return n; });
    setMsgs(c.msgs);
  };
  const deleteConv = (id) => {
    if (!window.confirm('Delete this chat?')) return;
    const isActive = convs.active === id;
    setConvs((cur) => { const n = { ...cur, list: cur.list.filter((x) => x.id !== id), active: isActive ? newId() : cur.active }; saveConvs(n); return n; });
    if (isActive) setMsgs([]);
  };
  const clearAll = () => {
    if (!window.confirm('Delete all your chats with Kandy?')) return;
    setMenu(false); setDrawer(false);
    setConvs(() => { const n = { active: newId(), list: [] }; saveConvs(n); return n; });
    setMsgs([]);
  };

  // ---- attach a picture or a text file ----
  const pickFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    try {
      if (f.type.startsWith('image/')) { const { data, thumb } = await shrinkImage(f); setAttach({ kind: 'image', name: f.name, data, thumb }); }
      else if (f.type.startsWith('text/') || TEXT_EXT.test(f.name) || f.type === 'application/json') {
        if (f.size > 2000000) { setErr('That file is too big. Send a smaller one.'); return; }
        const t = (await f.text()).replace(/\u0000/g, '');
        if (!t.trim()) { setErr('That file is empty.'); return; }
        setAttach({ kind: 'file', name: f.name, text: t.slice(0, 12000) });
      } else setErr('I can read pictures and text files (txt, csv, json, code). PDF and Word are not supported yet.');
    } catch (x) { setErr('Could not open that file.'); }
  };

  return (
    <div className={`kd-root ${T.light ? 't-light' : ''}`} style={themeVars(T)}>
      <style>{THEME_CSS}</style>
      <style>{KD_CSS}</style>
      <header className="kd-head">
        <button type="button" className="sc-iconbtn" aria-label="Back" onClick={() => { endLive(); navigate('/home'); }}><BiArrowBack /></button>
        <KandyOrb size={40} mood={err ? 'error' : busy ? 'thinking' : undefined} />
        <div className="kd-title"><b>Kandy</b><small>{busy ? 'typing…' : 'AI friend'}</small></div>
        <button type="button" className="kd-livebtn" onClick={startLive} aria-label="Start live voice conversation"><KandyOrb size={20} /> Live</button>
        <button type="button" className={`sc-iconbtn${speakOn ? ' on' : ''}`} aria-label={speakOn ? 'Turn voice replies off' : 'Turn voice replies on'} aria-pressed={speakOn} onClick={toggleSpeak}>{speakOn ? <BiVolumeFull /> : <BiVolumeMute />}</button>
        <div style={{ position: 'relative' }}>
          <button type="button" className="sc-iconbtn" aria-label="Menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><BiDotsVerticalRounded /></button>
          {menu && (
            <>
              <div className="kd-scrim" onClick={() => setMenu(false)} />
              <div className="kd-menu" role="menu">
                <button type="button" role="menuitem" onClick={newChat}><BiPlus /> New chat</button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setDrawer(true); }}><BiHistory /> Chat history</button>
                <button type="button" role="menuitem" onClick={openSched}><BiTime /> Scheduled</button>
                <button type="button" role="menuitem" className="danger" onClick={clearAll}><BiTrash /> Delete all chats</button>
              </div>
            </>
          )}
        </div>
      </header>

      {sched && (
        <>
          <div className="kd-scrim dim" onClick={() => setSched(null)} />
          <aside className="kd-drawer kd-sched" aria-label="Scheduled">
            <div className="kd-dr-top"><b>Scheduled</b><button type="button" className="sc-iconbtn" aria-label="Close" onClick={() => setSched(null)}><BiX /></button></div>
            <div className="kd-dr-list hide-scroll">
              {sched.length === 0 && <p className="kd-dr-empty">Nothing yet. Say "remind me at 6 pm to call amma" or "send Ravi good morning at 7 am tomorrow".</p>}
              {sched.map((s) => (
                <div key={s.id} className="kd-dr-item">
                  <div className="kd-dr-open"><span className="t">{s.kind === 'reminder' ? 'Reminder' : `To ${s.to}`}: {s.text}</span><span className="s">{whenText(s.send_at)}</span></div>
                  <button type="button" className="kd-dr-del" aria-label="Cancel this" onClick={() => cancelSched(s.id)}><BiTrash /></button>
                </div>
              ))}
            </div>
          </aside>
        </>
      )}

      {drawer && (
        <>
          <div className="kd-scrim dim" onClick={() => setDrawer(false)} />
          <aside className="kd-drawer" aria-label="Chat history">
            <div className="kd-dr-top"><b>Chats</b><button type="button" className="sc-iconbtn" aria-label="Close history" onClick={() => setDrawer(false)}><BiX /></button></div>
            <button type="button" className="kd-newchat" onClick={newChat}><BiPlus /> New chat</button>
            <div className="kd-dr-list hide-scroll">
              {convs.list.length === 0 && <p className="kd-dr-empty">Your chats with Kandy will show here.</p>}
              {convs.list.map((c) => (
                <div key={c.id} className={`kd-dr-item${c.id === convs.active ? ' on' : ''}`}>
                  <button type="button" className="kd-dr-open" onClick={() => openConv(c.id)}><span className="t">{c.title}</span><span className="s">{ago(c.t)} · {c.msgs.length} messages</span></button>
                  <button type="button" className="kd-dr-del" aria-label={`Delete ${c.title}`} onClick={() => deleteConv(c.id)}><BiTrash /></button>
                </div>
              ))}
            </div>
          </aside>
        </>
      )}

      <main className="kd-list hide-scroll" aria-live="polite">
        {msgs.length === 0 && (
          <div className="kd-hello">
            <KandyOrb size={84} />
            <h2>Hello, I'm Kandy</h2>
            <p>Un AI friend. Edhu venaalum kelu machan. Tap Live to talk, or type /imagine to get a picture.</p>
            <div className="kd-chips">{SUGGESTIONS.map((s) => <button key={s} type="button" className="kd-chip" onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`kd-msg ${m.role === 'user' ? 'me' : 'bot'}`}>
            {m.role !== 'user' && <KandyOrb size={26} />}
            <div className="kd-bubble">
              {m.image && <KandyImage src={m.image} alt={m.content} />}
              {m.attach && (m.attach.thumb ? <img className="kd-att-img" src={m.attach.thumb} alt={m.attach.name || 'Picture'} /> : <div className="kd-att-file"><BiFile /> {m.attach.name}</div>)}
              {m.content}
              {m.action && (
                <div className={`kd-act ${m.astate || ''}`}>
                  <div className="kd-act-t">{describe(m.action)}</div>
                  {m.astate === 'pending' && (
                    <div className="kd-act-b">
                      <button type="button" className="ok" onClick={() => runAction(i, m.action)}><BiCheck /> Confirm</button>
                      <button type="button" onClick={() => mark(i, 'cancelled')}>Cancel</button>
                    </div>
                  )}
                  {m.astate === 'running' && <div className="kd-act-s">Working…</div>}
                  {m.astate === 'done' && <div className="kd-act-s ok"><BiCheck /> {m.anote || 'Done'}</div>}
                  {m.astate === 'cancelled' && <div className="kd-act-s">Cancelled</div>}
                  {m.astate === 'error' && <div className="kd-act-s bad">{m.anote}</div>}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="kd-msg bot"><KandyOrb size={26} /><div className="kd-bubble kd-dots" aria-label="Kandy is typing"><i /><i /><i /></div></div>}
        {err && <div className="kd-err" role="alert">{err} <button type="button" onClick={() => setErr('')}>Dismiss</button></div>}
        <div ref={endRef} />
      </main>

      {!live && attach && (
        <div className="kd-attach">
          {attach.kind === 'image' ? <img src={attach.thumb} alt="" /> : <span className="f"><BiFile /></span>}
          <span className="n">{attach.name}</span>
          <button type="button" className="sc-iconbtn" aria-label="Remove attachment" onClick={() => setAttach(null)}><BiX /></button>
        </div>
      )}
      {!live && <footer className="kd-bar">
        <input ref={fileRef} type="file" accept="image/*,.txt,.md,.csv,.json,.log,.xml,.html,.css,.js,.jsx,.ts,.py,.java,.c,.cpp,.sql,.yaml,.yml" hidden onChange={pickFile} />
        <button type="button" className="sc-iconbtn" aria-label="Attach a picture or file" onClick={() => fileRef.current && fileRef.current.click()}><BiPaperclip /></button>
        <button type="button" className="kd-lang" onClick={toggleLang} aria-label={`Voice language: ${micLang === 'ta-IN' ? 'Tamil' : 'English'}. Tap to switch`}>{micLang === 'ta-IN' ? 'த' : 'EN'}</button>
        <textarea ref={taRef} rows={1} value={text} placeholder={attach ? 'Ask about this…' : 'Ask Kandy, or /imagine a picture'} aria-label="Message Kandy"
          onChange={(e) => setText(e.target.value.slice(0, 1000))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button type="button" className={`sc-iconbtn${listening ? ' on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak'} onClick={dictate}>{listening ? <BiStop /> : <BiMicrophone />}</button>
        <button type="button" className="kd-send" aria-label="Send" disabled={(!text.trim() && !attach) || busy} onClick={() => send()}><BiSend /></button>
      </footer>}

      {live && (
        <div className="kd-live" data-state={liveState} role="region" aria-label="Live conversation with Kandy">
          <button type="button" className="kd-live-orb" onClick={interrupt} aria-label={liveState === 'speaking' ? 'Tap to interrupt Kandy' : 'Kandy'}>
            <i className="kd-ring" /><i className="kd-ring r2" /><KandyOrb size={64} mood={err ? 'error' : liveState === 'speaking' ? 'happy' : liveState === 'thinking' ? 'thinking' : undefined} active={liveState === 'listening'} />
          </button>
          <div className="kd-live-mid">
            <div className="kd-live-state">{{ listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking · tap orb to interrupt', paused: 'Mic paused' }[liveState]}</div>
            <p className="kd-live-caption">{caption}</p>
            {err && <div className="kd-err" role="alert">{err}</div>}
          </div>
          <div className="kd-live-actions">
            <button type="button" className="kd-live-btn" onClick={toggleLang} aria-label="Switch language">{micLang === 'ta-IN' ? 'த' : 'EN'}</button>
            <button type="button" className={`kd-live-btn${liveState === 'paused' ? ' on' : ''}`} onClick={togglePause} aria-label={liveState === 'paused' ? 'Resume' : 'Mute microphone'}>{liveState === 'paused' ? <BiMicrophoneOff /> : <BiMicrophone />}</button>
            <button type="button" className="kd-live-btn end" onClick={endLive} aria-label="End live conversation"><BiX /></button>
          </div>
        </div>
      )}
    </div>
  );
}

function KandyImage({ src, alt }) {
  const [state, setState] = useState('loading');   // loading | ok | failed
  if (state === 'failed') return <div className="kd-imgfail"><BiImageAlt /> The picture could not load. Try again in a moment.</div>;
  return (
    <div className={`kd-img${state === 'loading' ? ' loading' : ''}`}>
      <img src={src} alt={alt} onLoad={() => setState('ok')} onError={() => setState('failed')} />
    </div>
  );
}

const KD_CSS = `
.kd-root, .kd-root * { box-sizing: border-box; }
.kd-root { position: fixed; top: var(--app-top, 0px); left: 0; width: 100%; height: var(--app-height, 100dvh); display: flex; flex-direction: column; background: var(--bg); color: var(--text); font-family: var(--font-body); }
.kd-root > *:not(.kd-live) { width: 100%; max-width: 720px; margin-left: auto; margin-right: auto; }
.kd-head { display: flex; align-items: center; gap: 10px; padding: calc(10px + var(--safe-top, 0px)) 12px 10px; border-bottom: 1px solid var(--line); flex-shrink: 0; }
.kd-title { flex: 1; min-width: 0; line-height: 1.15; }
.kd-title b { display: block; font-family: var(--font-display); font-size: 18px; letter-spacing: -.01em; }
.kd-title small { color: var(--sub); font-size: 12.5px; }
.kd-list { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 14px 6px; display: flex; flex-direction: column; gap: 10px; }
.kd-msg { display: flex; align-items: flex-end; gap: 8px; }
.kd-msg.me { justify-content: flex-end; }
.kd-bubble { max-width: 82%; padding: 10px 14px; border-radius: 20px; font-size: 15.5px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.kd-act { margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: color-mix(in srgb, var(--text) 8%, transparent); border: 1px solid var(--line); animation: kd-actin .45s cubic-bezier(.2,1.3,.4,1) both; }
.kd-act.pending { border-color: var(--accent, #E03A50); box-shadow: 0 0 0 0 rgba(224,58,80,.4); animation: kd-actin .45s cubic-bezier(.2,1.3,.4,1) both, kd-actglow 1.8s ease-out 2; }
.kd-act-t { font-weight: 600; font-size: 14px; }
.kd-act-b { display: flex; gap: 8px; margin-top: 10px; }
.kd-act-b button { flex: 1; border: 1px solid var(--line); background: transparent; color: var(--text); padding: 9px 12px; border-radius: 12px; font: inherit; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: transform .15s; }
.kd-act-b button:active { transform: scale(.95); }
.kd-act-b button.ok { background: linear-gradient(135deg, #FF8795, #E03A50 55%, #8E1230); color: #fff; border-color: transparent; }
.kd-act-s { margin-top: 6px; font-size: 13px; opacity: .8; display: flex; align-items: center; gap: 6px; }
.kd-act-s.ok { color: #2fbf71; opacity: 1; animation: kd-actin .4s both; }
.kd-act-s.bad { color: #ff6b6b; opacity: 1; }
.kd-act.cancelled { opacity: .6; }
@keyframes kd-actin { from { opacity: 0; transform: translateY(8px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes kd-actglow { 0% { box-shadow: 0 0 0 0 rgba(224,58,80,.45); } 100% { box-shadow: 0 0 0 12px rgba(224,58,80,0); } }
@media (prefers-reduced-motion: reduce) { .kd-act, .kd-act-s.ok { animation: none; } }
.kd-msg.me .kd-bubble { background: var(--mine); color: var(--mine-text); border-bottom-right-radius: 6px; }
.kd-msg.bot .kd-bubble { background: var(--other); color: var(--text); border-bottom-left-radius: 6px; }
.kd-dots { display: flex; gap: 5px; align-items: center; padding: 14px 16px; }
.kd-dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--sub); animation: kd-b 1s infinite ease-in-out; }
.kd-dots i:nth-child(2) { animation-delay: .15s; } .kd-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes kd-b { 0%, 60%, 100% { opacity: .35; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-3px); } }
.kd-hello { margin: auto; text-align: center; padding: 24px 12px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.kd-hello h2 { margin: 10px 0 0; font-family: var(--font-display); font-size: 26px; letter-spacing: -.02em; }
.kd-hello p { margin: 0 0 12px; color: var(--sub); max-width: 320px; font-size: 14.5px; line-height: 1.45; }
.kd-chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.kd-chip { border: 1px solid var(--line); background: var(--raised); color: var(--text); border-radius: 18px; padding: 9px 14px; font-size: 14px; cursor: pointer; }
.kd-chip:active { transform: scale(.97); }
.kd-err { align-self: center; max-width: 92%; background: rgba(255, 59, 48, .14); color: #ff6b61; border-radius: 14px; padding: 8px 12px; font-size: 13.5px; text-align: center; }
.kd-err button { border: 0; background: transparent; color: inherit; text-decoration: underline; font-size: inherit; cursor: pointer; }
.kd-bar { display: flex; align-items: flex-end; gap: 8px; padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px)); flex-shrink: 0; }
.kd-bar textarea { flex: 1; min-width: 0; resize: none; border: 1px solid transparent; outline: 0; border-radius: 22px; padding: 11px 16px; background: var(--raised); color: var(--text); font: inherit; font-size: 15.5px; line-height: 1.35; max-height: 140px; }
.kd-bar textarea:focus { border-color: var(--accent); }
.kd-bar textarea::placeholder { color: var(--sub); }
.kd-lang { flex-shrink: 0; width: 40px; height: 40px; border: 1px solid var(--line); border-radius: 50%; background: transparent; color: var(--sub); font-weight: 700; font-size: 13px; cursor: pointer; }
.kd-send { flex-shrink: 0; width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--seal); color: #fff; font-size: 20px; display: grid; place-items: center; cursor: pointer; }
.kd-send:disabled { opacity: .4; cursor: default; }
.kd-bar .sc-iconbtn, .kd-bar .kd-lang { margin-bottom: 2px; }

.kd-livebtn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); background: var(--raised); color: var(--text); border-radius: 20px; padding: 7px 12px 7px 9px; font-weight: 600; font-size: 13.5px; cursor: pointer; }
.kd-img { width: min(100%, 300px); aspect-ratio: 1; border-radius: 14px; overflow: hidden; background: var(--raised); margin-bottom: 8px; }
.kd-img.loading { animation: kd-pulse 1.2s infinite ease-in-out; }
.kd-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.kd-imgfail { display: flex; align-items: center; gap: 6px; color: var(--sub); font-size: 13.5px; margin-bottom: 6px; }
@keyframes kd-pulse { 50% { opacity: .55; } }
.kd-scrim { position: fixed; inset: 0; z-index: 30; }
.kd-scrim.dim { background: rgba(0,0,0,.5); animation: kd-fade .2s both; }
@keyframes kd-fade { from { opacity: 0; } }
.kd-menu { position: absolute; right: 0; top: 46px; z-index: 31; min-width: 200px; padding: 6px; border-radius: 16px; background: var(--raised); border: 1px solid var(--line); box-shadow: 0 14px 34px rgba(0,0,0,.45); animation: kd-fade .15s both; }
.kd-menu button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 12px; border: 0; border-radius: 10px; background: transparent; color: var(--text); font: inherit; font-size: 15px; text-align: left; cursor: pointer; }
.kd-menu button:active, .kd-menu button:hover { background: rgba(127,127,127,.16); }
.kd-menu button.danger { color: #ff6b7d; }
.kd-drawer { position: fixed; top: var(--app-top, 0px); left: 0; bottom: 0; z-index: 31; width: min(82vw, 320px); display: flex; flex-direction: column; padding: calc(12px + var(--safe-top, 0px)) 12px 12px; background: var(--panel, var(--bg)); border-right: 1px solid var(--line); animation: kd-slide .25s var(--ease) both; }
@keyframes kd-slide { from { transform: translateX(-100%); } }
.kd-dr-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; font-size: 18px; }
.kd-newchat { display: flex; align-items: center; justify-content: center; gap: 8px; height: 46px; border: 0; border-radius: 23px; background: linear-gradient(135deg, #7a5cff, #ff6a9a); color: #fff; font: inherit; font-weight: 700; cursor: pointer; margin-bottom: 12px; }
.kd-dr-list { flex: 1; min-height: 0; overflow-y: auto; }
.kd-dr-empty { color: var(--sub); text-align: center; margin-top: 30px; font-size: 14px; }
.kd-dr-item { display: flex; align-items: center; border-radius: 14px; }
.kd-dr-item.on { background: var(--raised); }
.kd-dr-open { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 10px 10px; border: 0; background: transparent; color: var(--text); font: inherit; cursor: pointer; }
.kd-dr-open .t { font-weight: 600; font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kd-dr-open .s { font-size: 12px; color: var(--sub); }
.kd-dr-del { flex: none; width: 36px; height: 36px; border: 0; background: transparent; color: var(--sub); font-size: 18px; border-radius: 50%; cursor: pointer; }
.kd-attach { display: flex; align-items: center; gap: 10px; margin: 0 12px 2px; padding: 8px 8px 8px 10px; border-radius: 16px; background: var(--raised); border: 1px solid var(--line); flex-shrink: 0; }
.kd-attach img { width: 44px; height: 44px; border-radius: 10px; object-fit: cover; }
.kd-attach .f { width: 44px; height: 44px; border-radius: 10px; display: grid; place-items: center; font-size: 24px; background: rgba(127,127,127,.18); }
.kd-attach .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
.kd-att-img { display: block; max-width: 160px; max-height: 160px; border-radius: 12px; margin-bottom: 6px; }
.kd-att-file { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 10px; background: rgba(255,255,255,.16); margin-bottom: 6px; font-size: 13.5px; }
.kd-live { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 14px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--line); border-radius: 26px 26px 0 0; background: linear-gradient(135deg, color-mix(in srgb, #7a5cff 20%, var(--panel, var(--bg))), color-mix(in srgb, #ff6a9a 16%, var(--panel, var(--bg)))); box-shadow: 0 -10px 30px rgba(0,0,0,.28); animation: kd-dock .35s var(--ease) both; }
@keyframes kd-dock { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
.kd-live-orb { position: relative; flex: none; width: 64px; height: 64px; border: 0; background: transparent; padding: 0; cursor: pointer; border-radius: 50%; display: grid; place-items: center; }
.kd-ring { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(255,255,255,.55); opacity: 0; pointer-events: none; }
.kd-live[data-state='listening'] .kd-ring { animation: kd-ripple 2s infinite ease-out; }
.kd-live[data-state='listening'] .kd-ring.r2 { animation-delay: 1s; }
.kd-live[data-state='speaking'] .kd-ring { animation: kd-ripple .9s infinite ease-out; }
.kd-live[data-state='speaking'] .kd-ring.r2 { animation-delay: .45s; }
@keyframes kd-ripple { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(1.75); opacity: 0; } }
.kd-live[data-state='listening'] .kd-live-orb > span { animation: kd-breathe 2.4s infinite ease-in-out; }
.kd-live[data-state='thinking'] .kd-live-orb > span { animation: kd-spin 1.6s infinite linear; }
.kd-live[data-state='speaking'] .kd-live-orb > span { animation: kd-talk .9s infinite ease-in-out; }
.kd-live[data-state='paused'] .kd-live-orb { opacity: .45; }
.kd-live-mid { flex: 1; min-width: 0; }
.kd-live-state { font-family: var(--font-display); font-weight: 700; font-size: 15px; }
.kd-live-caption { margin: 2px 0 0; max-height: 3.1em; overflow: hidden; color: var(--sub); font-size: 13.5px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.kd-live-actions { flex: none; display: flex; gap: 8px; }
.kd-live-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--line); background: var(--raised); color: var(--text); font-size: 19px; font-weight: 700; display: grid; place-items: center; cursor: pointer; }
.kd-live-btn.on { background: var(--accent); color: #fff; }
.kd-live-btn.end { background: #e5384f; border-color: transparent; color: #fff; }
@media (prefers-reduced-motion: reduce) { .kd-dots i, .kd-live-orb > span, .kd-ring, .kd-img.loading { animation: none !important; } }
`;
