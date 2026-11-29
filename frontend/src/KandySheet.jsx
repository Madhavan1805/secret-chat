// "Ask Kandy" inside any chat: summarise, suggest replies, rewrite your draft, translate.
// Only the messages already on your screen are sent, and only when you tap a button.
import React, { useState, useMemo } from 'react';
import { Sheet } from './ui';
import api from './api';
import { errMsg } from './config';
import { KandyOrb } from './KandyOrb';

const STYLES = [['friendly', 'Friendly'], ['formal', 'Formal'], ['funny', 'Funny'], ['short', 'Shorter'], ['fix', 'Fix spelling']];
const LANGS = [['ta', 'தமிழ்'], ['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['ml', 'മലയാളം'], ['kn', 'ಕನ್ನಡ']];

export default function KandySheet({ T, messages, meId, draft, onUseText, onClose }) {
  const [busy, setBusy] = useState('');
  const [out, setOut] = useState(null);     // { kind: 'summary'|'replies'|'text', value }
  const [err, setErr] = useState('');
  const [lang, setLang] = useState('ta');

  const transcript = useMemo(() => (messages || [])
    .filter((m) => m && m.message_type === 'text' && !m.is_deleted && !m.masked && typeof m.content === 'string'
      && m.content.trim() && !m.content.startsWith('[') && !m.time_lock)
    .slice(-40)
    .map((m) => ({ from: m.sender === meId ? 'me' : (m.sender_name || 'friend'), text: m.content })), [messages, meId]);

  const run = async (key, body, kind) => {
    setBusy(key); setErr(''); setOut(null);
    try {
      const res = await api.post('kandy/', body);
      setOut(kind === 'replies' ? { kind, value: res.data.replies || [] } : { kind, value: res.data.reply || '' });
    } catch (e) { setErr(errMsg(e, "Kandy can't reach her brain right now.")); }
    setBusy('');
  };

  const hasDraft = !!(draft && draft.trim());
  return (
    <Sheet T={T} title="Ask Kandy" onClose={onClose} right={<span style={{ marginLeft: 'auto', display: 'grid', placeItems: 'center' }}><KandyOrb size={30} /></span>}>
      <div style={{ padding: '4px 16px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section>
          <div className="sc-section" style={{ margin: '4px 0 8px' }}>About this chat</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="sc-btn" disabled={!transcript.length || !!busy} onClick={() => run('summary', { task: 'summary', transcript }, 'summary')}>{busy === 'summary' ? 'Reading…' : 'Summarise chat'}</button>
            <button type="button" className="sc-btn ghost" disabled={!transcript.length || !!busy} onClick={() => run('replies', { task: 'replies', transcript }, 'replies')}>{busy === 'replies' ? 'Thinking…' : 'Suggest replies'}</button>
          </div>
          {!transcript.length && <p style={{ color: 'var(--sub)', fontSize: 13.5, margin: '8px 0 0' }}>No text messages here yet.</p>}
        </section>

        <section>
          <div className="sc-section" style={{ margin: '4px 0 8px' }}>Your message</div>
          {!hasDraft && <p style={{ color: 'var(--sub)', fontSize: 13.5, margin: '0 0 8px' }}>Type a message in the chat first, then come back here to polish or translate it.</p>}
          {hasDraft && <p style={{ margin: '0 0 8px', padding: '8px 12px', borderRadius: 12, background: 'var(--raised)', fontSize: 14, overflowWrap: 'anywhere' }}>{draft.slice(0, 300)}</p>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {STYLES.map(([k, label]) => (
              <button key={k} type="button" className="sc-btn ghost" disabled={!hasDraft || !!busy} onClick={() => run(`s${k}`, { task: 'rewrite', text: draft, style: k }, 'text')}>{busy === `s${k}` ? '…' : label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
            <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Translate to" style={{ background: 'var(--raised)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 12, padding: '9px 10px', font: 'inherit' }}>
              {LANGS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <button type="button" className="sc-btn ghost" disabled={!hasDraft || !!busy} onClick={() => run('tr', { task: 'translate', text: draft, to: lang }, 'text')}>{busy === 'tr' ? '…' : 'Translate'}</button>
          </div>
        </section>

        {err && <div role="alert" style={{ color: '#ff6b61', fontSize: 14 }}>{err}</div>}

        {out && out.kind === 'summary' && <div style={{ background: 'var(--raised)', borderRadius: 14, padding: '12px 14px', whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 15 }}>{out.value}</div>}
        {out && out.kind === 'replies' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {out.value.length === 0 && <span style={{ color: 'var(--sub)' }}>No suggestions this time. Try again.</span>}
            {out.value.map((r, i) => (
              <button key={i} type="button" onClick={() => { onUseText(r); onClose(); }} style={{ textAlign: 'left', border: '1px solid var(--line)', background: 'var(--raised)', color: 'var(--text)', borderRadius: 14, padding: '11px 14px', font: 'inherit', fontSize: 15, cursor: 'pointer' }}>{r}</button>
            ))}
            <small style={{ color: 'var(--sub)' }}>Tap one to put it in your message box. Nothing is sent until you press send.</small>
          </div>
        )}
        {out && out.kind === 'text' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ background: 'var(--raised)', borderRadius: 14, padding: '12px 14px', whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 15 }}>{out.value}</div>
            <button type="button" className="sc-btn" onClick={() => { onUseText(out.value); onClose(); }}>Use this in my message</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
