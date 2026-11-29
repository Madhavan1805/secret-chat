// Kandy: the built-in AI friend. Talks to /api/kandy/ (the Groq key lives on the server, never in the app).
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { BiArrowBack, BiSend, BiMicrophone, BiStop, BiVolumeFull, BiVolumeMute, BiTrash } from 'react-icons/bi';
import api from './api';
import { errMsg } from './config';
import { THEME_CSS, resolveTheme, getAppTheme, themeVars, paintPage } from './theme';

const SUGGESTIONS = ['Hi Kandy, ena panra?', 'Oru joke sollu', 'Tamil la pesu', 'Explain AI in simple words'];
const isTamil = (s) => /[஀-௿]/.test(s || '');
const keyFor = () => { try { return `kandy_chat_v1:${localStorage.getItem('username') || 'me'}`; } catch (e) { return 'kandy_chat_v1:me'; } };
const load = () => { try { const v = JSON.parse(localStorage.getItem(keyFor()) || '[]'); return Array.isArray(v) ? v.slice(-60) : []; } catch (e) { return []; } };
const save = (m) => { try { localStorage.setItem(keyFor(), JSON.stringify(m.slice(-60))); } catch (e) { /* storage full or blocked */ } };
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function KandyOrb({ size = 40 }) {
  return <span className="kd-orb" style={{ width: size, height: size }} aria-hidden="true" />;
}

export default function Kandy() {
  const navigate = useNavigate();
  const T = resolveTheme(getAppTheme());
  const [msgs, setMsgs] = useState(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [speakOn, setSpeakOn] = useState(() => { try { return localStorage.getItem('kandy_speak') === '1'; } catch (e) { return false; } });
  const [listening, setListening] = useState(false);
  const [micLang, setMicLang] = useState(() => { try { return localStorage.getItem('kandy_mic') || 'en-IN'; } catch (e) { return 'en-IN'; } });
  const endRef = useRef(null);
  const recRef = useRef(null);
  const taRef = useRef(null);

  useEffect(() => { paintPage(T); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { save(msgs); }, [msgs]);
  useEffect(() => { endRef.current && endRef.current.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  useEffect(() => () => { try { recRef.current && recRef.current.abort(); window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }, []);

  const grow = () => { const el = taRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; };
  useEffect(grow, [text]);

  const say = useCallback((reply) => {
    const synth = window.speechSynthesis;
    if (!synth || !reply) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(reply);
    const want = isTamil(reply) ? 'ta' : 'en';
    const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(want));
    if (!v && want === 'ta') return;   // no Tamil voice installed: stay silent rather than mis-pronounce
    if (v) { u.voice = v; u.lang = v.lang; }
    synth.speak(u);
  }, []);

  const send = async (raw) => {
    const q = (raw ?? text).trim();
    if (!q || busy) return;
    setErr(''); setText('');
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    const next = [...msgs, { role: 'user', content: q }];
    setMsgs(next); setBusy(true);
    try {
      const res = await api.post('kandy/', { messages: next.slice(-12) });
      const reply = (res.data && res.data.reply) || '';
      setMsgs((m) => [...m, { role: 'assistant', content: reply }]);
      if (speakOn) say(reply);
    } catch (e) {
      setErr(errMsg(e, "Kandy can't reach her brain right now."));
    } finally { setBusy(false); }
  };

  const dictate = () => {
    if (!SR) { setErr('This browser has no voice typing. Try Chrome or Edge.'); return; }
    if (listening) { recRef.current && recRef.current.stop(); return; }
    const rec = new SR();
    rec.lang = micLang; rec.interimResults = true; rec.continuous = false;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finalText += t; else interim += t; }
      setText((finalText + interim).trim());
    };
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setErr('Microphone is blocked. Allow it in your browser settings.'); };
    rec.onend = () => { setListening(false); recRef.current = null; if (finalText.trim()) send(finalText); };
    recRef.current = rec; setListening(true); setErr('');
    try { rec.start(); } catch (e) { setListening(false); }
  };

  const toggleSpeak = () => { const v = !speakOn; setSpeakOn(v); try { localStorage.setItem('kandy_speak', v ? '1' : '0'); } catch (e) { /* ignore */ } if (!v) { try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } } };
  const toggleLang = () => { const v = micLang === 'en-IN' ? 'ta-IN' : 'en-IN'; setMicLang(v); try { localStorage.setItem('kandy_mic', v); } catch (e) { /* ignore */ } };
  const clear = () => { if (msgs.length && window.confirm('Clear this chat with Kandy?')) { setMsgs([]); setErr(''); } };

  return (
    <div className={`kd-root ${T.light ? 't-light' : ''}`} style={themeVars(T)}>
      <style>{THEME_CSS}</style>
      <style>{KD_CSS}</style>
      <header className="kd-head">
        <button type="button" className="sc-iconbtn" aria-label="Back" onClick={() => navigate('/home')}><BiArrowBack /></button>
        <KandyOrb size={40} />
        <div className="kd-title"><b>Kandy</b><small>{busy ? 'typing…' : 'AI friend'}</small></div>
        <button type="button" className={`sc-iconbtn${speakOn ? ' on' : ''}`} aria-label={speakOn ? 'Turn voice replies off' : 'Turn voice replies on'} aria-pressed={speakOn} onClick={toggleSpeak}>{speakOn ? <BiVolumeFull /> : <BiVolumeMute />}</button>
        <button type="button" className="sc-iconbtn" aria-label="Clear chat" onClick={clear}><BiTrash /></button>
      </header>

      <main className="kd-list hide-scroll" aria-live="polite">
        {msgs.length === 0 && (
          <div className="kd-hello">
            <KandyOrb size={84} />
            <h2>Hello, I'm Kandy</h2>
            <p>Un AI friend. Edhu venaalum kelu machan, Tamil-lum English-lum pesuven.</p>
            <div className="kd-chips">{SUGGESTIONS.map((s) => <button key={s} type="button" className="kd-chip" onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`kd-msg ${m.role === 'user' ? 'me' : 'bot'}`}>
            {m.role !== 'user' && <KandyOrb size={26} />}
            <div className="kd-bubble">{m.content}</div>
          </div>
        ))}
        {busy && <div className="kd-msg bot"><KandyOrb size={26} /><div className="kd-bubble kd-dots" aria-label="Kandy is typing"><i /><i /><i /></div></div>}
        {err && <div className="kd-err" role="alert">{err} <button type="button" onClick={() => setErr('')}>Dismiss</button></div>}
        <div ref={endRef} />
      </main>

      <footer className="kd-bar">
        <button type="button" className="kd-lang" onClick={toggleLang} aria-label={`Voice typing language: ${micLang === 'ta-IN' ? 'Tamil' : 'English'}. Tap to switch`}>{micLang === 'ta-IN' ? 'த' : 'EN'}</button>
        <textarea ref={taRef} rows={1} value={text} placeholder="Ask Kandy anything" aria-label="Message Kandy"
          onChange={(e) => setText(e.target.value.slice(0, 1000))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button type="button" className={`sc-iconbtn${listening ? ' on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak'} onClick={dictate}>{listening ? <BiStop /> : <BiMicrophone />}</button>
        <button type="button" className="kd-send" aria-label="Send" disabled={!text.trim() || busy} onClick={() => send()}><BiSend /></button>
      </footer>
    </div>
  );
}

const KD_CSS = `
.kd-root { position: fixed; top: var(--app-top, 0px); left: 0; width: 100%; height: var(--app-height, 100dvh); display: flex; flex-direction: column; background: var(--bg); color: var(--text); font-family: var(--font-body); }
.kd-root > * { width: 100%; max-width: 720px; margin-left: auto; margin-right: auto; }
.kd-head { display: flex; align-items: center; gap: 10px; padding: calc(10px + var(--safe-top, 0px)) 12px 10px; border-bottom: 1px solid var(--line); flex-shrink: 0; }
.kd-title { flex: 1; min-width: 0; line-height: 1.15; }
.kd-title b { display: block; font-family: var(--font-display); font-size: 18px; letter-spacing: -.01em; }
.kd-title small { color: var(--sub); font-size: 12.5px; }
.kd-orb { display: inline-block; flex-shrink: 0; border-radius: 50%; position: relative; overflow: hidden; background: conic-gradient(from 200deg, #4f8cff, #a35cff, #ff6a9a, #ffb15c, #4f8cff); }
.kd-orb::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 35% 28%, rgba(255,255,255,.75), rgba(255,255,255,0) 55%); filter: blur(3px); }
.kd-list { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 14px 6px; display: flex; flex-direction: column; gap: 10px; }
.kd-msg { display: flex; align-items: flex-end; gap: 8px; }
.kd-msg.me { justify-content: flex-end; }
.kd-bubble { max-width: 82%; padding: 10px 14px; border-radius: 20px; font-size: 15.5px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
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
@media (prefers-reduced-motion: reduce) { .kd-dots i { animation: none; opacity: .7; } }
`;
