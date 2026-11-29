import React, { useCallback, useEffect, useState } from 'react';
import api from './api';
import { errMsg, formatListTime } from './config';
import { Avatar, Tags, KV, dt, dd, seen } from './AdminParts';

const FILTERS = [['all', 'All'], ['reported', 'Reported'], ['banned', 'Banned'], ['verified', 'Verified']];

// ------------------------------------------------------------------ list of every account
export function UsersTab({ ask, onChanged, openId, setOpenId }) {
  const [users, setUsers] = useState([]);
  const [count, setCount] = useState(0);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => api.get('admin-api/users/', { params: { q, filter } })
    .then((r) => { setUsers(r.data.users); setCount(r.data.count); setLoading(false); })
    .catch((e) => { setLoading(false); ask({ type: 'alert', title: errMsg(e, 'Could not load users') }); }), [q, filter, ask]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  if (openId) return <UserDetail id={openId} ask={ask} onBack={() => { setOpenId(null); load(); }} onChanged={() => { load(); onChanged(); }} />;
  return (
    <>
      <input className="adm-search" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
      <div className="adm-chips">
        {FILTERS.map(([k, l]) => <button key={k} type="button" className={`adm-chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <p className="adm-sub" style={{ margin: '0 4px 8px' }}>{loading ? 'Loading…' : `${count} account${count === 1 ? '' : 's'}${count > users.length ? ` (showing ${users.length})` : ''}`}</p>
      {users.map((u) => (
        <button key={u.id} type="button" className="adm-user" onClick={() => setOpenId(u.id)}>
          <Avatar u={u} />
          <span style={{ minWidth: 0, flex: 1 }}>
            <span className="nm">{u.username} <Tags u={u} /></span>
            <span className="meta" style={{ display: 'block' }}>{u.is_online ? <span className="on">● Online</span> : seen(u)} · joined {dd(u.date_joined)}</span>
          </span>
          <span className="adm-sub">›</span>
        </button>
      ))}
      {!loading && !users.length && <p className="adm-empty">No accounts match.</p>}
    </>
  );
}

// ------------------------------------------------------------------ one account: everything + every action
function UserDetail({ id, ask, onBack, onChanged }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get(`admin-api/users/${id}/`).then((r) => setD(r.data)).catch((e) => ask({ type: 'alert', title: errMsg(e, 'Could not load') })), [id, ask]);
  useEffect(() => { load(); }, [load]);

  // every action opens its own page inside the panel (form or confirm), shows the result there, and has a Back button
  const [act, setAct] = useState(null);
  const go = (def) => setAct(def);
  const confirmCall = (url, title, message, okText, danger, okMsg, body = {}) => go({ url, title, desc: message, okText: okText || 'Confirm', danger, doneMsg: okMsg || 'Done', body });
  
  if (!d) return <><button type="button" className="adm-back" onClick={onBack}>‹ Users</button><p className="adm-empty">Loading…</p></>;

  const warn = () => go({ url: 'admin-api/users/warn/', title: `Warn ${d.username}`, desc: 'They get this as a message from the official ChatzyTeam account and as a phone notification.', field: 'text', placeholder: 'Write the warning', okText: 'Send warning', doneMsg: 'Warning sent', map: (v) => ({ text: v }) });
  const sendMessage = () => go({ url: 'admin-api/users/message/', title: `Message ${d.username}`, desc: 'Sent to their chat from your account. You do not need to be friends, and they can reply.', field: 'text', placeholder: 'Write a message', okText: 'Send message', doneMsg: 'Message sent', map: (v) => ({ content: v }) });
  const setPassword = () => go({ url: 'admin-api/users/password/', title: `New password for ${d.username}`, desc: 'At least 6 characters. They are signed out everywhere and must log in with this. Tell it to them privately.', field: 'password', placeholder: 'New password', okText: 'Set password', doneMsg: 'Password changed', min: 6, map: (v) => ({ password: v }) });
  const ban = () => go({ url: 'admin-api/users/ban/', title: `Ban ${d.username}`, desc: 'Choose how long. They are signed out and see your reason.', field: 'ban', okText: 'Ban', danger: true, doneMsg: `${d.username} is banned` });
  const remove = () => go({ url: 'admin-api/users/delete/', title: `Delete ${d.username} for good?`, desc: 'Their account, chats, messages and media are removed. This cannot be undone.', okText: 'Delete account', danger: true, doneMsg: 'Account deleted', leave: true });

  if (act) {
    return <ActionPage act={act} id={id} onBack={() => { const leave = act.leave && act.finished; setAct(null); if (leave) onBack(); else { load(); onChanged(); } }} markDone={() => { act.finished = true; }} />;
  }

  const mine = d.admin_source === 'env';
  const A = ({ icon, label, onClick, danger, hide }) => (hide ? null : <button type="button" className={`adm-act${danger ? ' danger' : ''}`} disabled={busy} onClick={onClick}><i>{icon}</i>{label}</button>);

  return (
    <>
      <button type="button" className="adm-back" onClick={onBack}>‹ Users</button>
      <div className="adm-hero">
        <Avatar u={d} big />
        <h3>{d.username}</h3>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}><Tags u={d} /></div>
        <p className="adm-sub" style={{ margin: '8px 0 0' }}>{d.bio || '—'}</p>
        <p className="adm-sub" style={{ margin: '2px 0 0' }}>{d.is_online ? '● Online now' : seen(d)}</p>
      </div>

      {d.is_banned && (
        <div className="adm-card" style={{ border: '1px solid #e5484d' }}>
          <p><b>🚫 Banned</b> {d.banned_until ? `until ${dt(d.banned_until)}` : 'permanently'}</p>
          <p className="adm-sub">{d.ban_reason ? `Reason: ${d.ban_reason}` : 'No reason given'}</p>
        </div>
      )}

      <div className="adm-acts">
        <A icon="💬" label="Message" onClick={sendMessage} hide={d.is_admin} />
        <A icon="⚠️" label="Warn" onClick={warn} hide={d.is_admin} />
        <A icon="✓" label={d.is_verified ? 'Remove tick' : 'Verify'} onClick={() => confirmCall('admin-api/users/verify/', d.is_verified ? `Remove the tick from ${d.username}?` : `Verify ${d.username}?`, 'The blue tick shows next to their name.', d.is_verified ? 'Remove tick' : 'Verify', false, d.is_verified ? 'Tick removed' : 'Verified', { verified: !d.is_verified })} />
        <A icon="🛡" label={d.is_admin ? 'Remove admin' : 'Make admin'} onClick={() => confirmCall('admin-api/users/admin/',
          d.is_admin ? `Remove admin from ${d.username}?` : `Make ${d.username} an admin?`,
          d.is_admin ? '' : 'They can see this panel, ban people and delete accounts.', d.is_admin ? 'Remove' : 'Make admin', false, null, { make: !d.is_admin })} />
        <A icon="📵" label="Sign out" onClick={() => confirmCall('admin-api/users/logout/', `Sign ${d.username} out?`, 'Logged out on every phone. They can log in again.', 'Sign out', false, 'Signed out everywhere')} />
        <A icon="🔑" label="New password" onClick={setPassword} hide={d.is_admin} />
        <A icon="🖼" label="Remove photo" onClick={() => confirmCall('admin-api/users/photo/', 'Remove profile photo?', '', 'Remove')} hide={d.is_admin || !d.profile_picture} />
        <A icon="🧹" label="Clear note + status" onClick={() => confirmCall('admin-api/users/clear/', 'Clear note, mood and statuses?', 'Their note, mood and all statuses are removed.', 'Clear')} hide={d.is_admin} />
        {d.is_banned
          ? <A icon="♻️" label="Unban" onClick={() => confirmCall('admin-api/users/unban/', `Unban ${d.username}?`, '', 'Unban')} />
          : <A icon="🚫" label="Ban" danger onClick={ban} hide={d.is_admin} />}
        <A icon="🗑" label="Delete account" danger onClick={remove} hide={d.is_admin} />
      </div>
      {d.is_admin && <p className="adm-sub" style={{ margin: '4px 4px 0' }}>{mine ? 'Admin set in the ADMIN_USERNAMES variable on Railway. Admins cannot be banned or deleted here.' : 'Admins cannot be banned or deleted here.'}</p>}

      <p className="adm-h">Activity</p>
      <div className="adm-nums">
        <div className="adm-num"><b>{d.messages_sent}</b><span>Sent</span></div>
        <div className="adm-num"><b>{d.messages_received}</b><span>Received</span></div>
        <div className="adm-num"><b>{d.chats}</b><span>Chats</span></div>
        <div className="adm-num"><b>{d.friends}</b><span>Friends</span></div>
        <div className="adm-num"><b>{d.groups.length}</b><span>Groups</span></div>
        <div className="adm-num"><b>{d.statuses}</b><span>Statuses</span></div>
      </div>

      <p className="adm-h">Account</p>
      <div className="adm-card">
        <KV k="User ID" v={`#${d.id}`} />
        <KV k="Email" v={d.email} />
        <KV k="Phone" v={d.phone_number} />
        <KV k="Joined" v={dt(d.date_joined)} />
        <KV k="Last login" v={dt(d.last_login)} />
        <KV k="Last seen" v={d.is_online ? 'Online now' : dt(d.last_seen)} />
        <KV k="2-step verification" v={d.two_factor ? 'On' : 'Off'} />
        <KV k="Birthday" v={d.birthday} />
        <KV k="Mood" v={d.mood} />
        <KV k="Away auto-reply" v={d.auto_reply} />
        <KV k="Stickers made" v={d.stickers} />
        <KV k="Feedback sent" v={d.feedback} />
      </div>

      <p className="adm-h">Privacy settings</p>
      <div className="adm-card">
        <KV k="Last seen" v={d.privacy.last_seen} />
        <KV k="Profile photo" v={d.privacy.photo} />
        <KV k="Read receipts" v={d.privacy.read_receipts ? 'On' : 'Off'} />
      </div>

      <p className="adm-h">Logged-in devices ({d.sessions.length})</p>
      <div className="adm-card">
        {d.sessions.map((s, i) => (
          <div key={i} className="adm-log"><b>{s.device}</b><br /><span className="adm-sub">IP {s.ip || '?'} · last used {dt(s.last_used)} · since {dd(s.created)}</span></div>
        ))}
        {!d.sessions.length && <p className="adm-sub" style={{ margin: 0 }}>Not logged in anywhere.</p>}
      </div>

      {d.groups.length > 0 && (
        <>
          <p className="adm-h">Groups</p>
          <div className="adm-card"><p style={{ margin: 0 }}>{d.groups.map((g) => g.name).join(' · ')}</p></div>
        </>
      )}

      <p className="adm-h">Reports ({d.reports_received} against · {d.reports_made} made)</p>
      <div className="adm-card">
        {d.reports_in.map((r) => (
          <div key={r.id} className="adm-log"><b>{r.reason}</b> by {r.by} · {formatListTime(r.at)}{r.resolved ? ' · resolved' : ''}{r.details ? <><br /><span className="adm-sub">{r.details}</span></> : null}</div>
        ))}
        {!d.reports_in.length && <p className="adm-sub" style={{ margin: 0 }}>No reports against this account.</p>}
      </div>

      <p className="adm-h">Admin history</p>
      <div className="adm-card">
        {d.log.map((l, i) => <div key={i} className="adm-log"><b>{l.action}</b> by {l.admin} · {dt(l.at)}{l.detail ? <><br /><span className="adm-sub">{l.detail}</span></> : null}</div>)}
        {!d.log.length && <p className="adm-sub" style={{ margin: 0 }}>Nothing yet.</p>}
      </div>
    </>
  );
}


// ------------------------------------------------------------------ one admin action as its own page
function ActionPage({ act, id, onBack, markDone }) {
  const [val, setVal] = useState('');
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const [state, setState] = useState('idle');          // idle | busy | done | error
  const [msg, setMsg] = useState('');
  const need = act.field === 'text' || act.field === 'password';
  const ready = !need || (act.min ? val.length >= act.min : val.trim().length > 0);

  const submit = async () => {
    setState('busy'); setMsg('');
    let body = act.body || {};
    if (act.map) body = act.map(act.field === 'password' ? val : val.trim());
    if (act.field === 'ban') body = { days: Number(days), reason: reason.trim() };
    try {
      await api.post(act.url, { user_id: id, ...body });
      markDone(); setState('done'); setMsg(act.doneMsg || 'Done');
    } catch (e) { setState('error'); setMsg(errMsg(e, 'Could not do that. Try again.')); }
  };

  return (
    <>
      <button type="button" className="adm-back" onClick={onBack}>‹ Back</button>
      <div className="adm-card">
        <h3 style={{ margin: '0 0 6px', fontSize: 19 }}>{act.title}</h3>
        {act.desc && <p className="adm-sub">{act.desc}</p>}
        {state !== 'done' && need && (
          <input className="adm-input" style={{ marginTop: 8 }} autoFocus maxLength={act.field === 'password' ? 40 : 500}
            placeholder={act.placeholder} value={val} onChange={(e) => setVal(e.target.value)} aria-label={act.title} />
        )}
        {state !== 'done' && act.field === 'ban' && (
          <>
            <div className="adm-chips" style={{ marginTop: 8 }}>
              {[['1', '1 day'], ['7', '7 days'], ['30', '30 days'], ['0', 'Permanent']].map(([k, l]) => (
                <button key={k} type="button" className={`adm-chip${days === k ? ' on' : ''}`} onClick={() => setDays(k)}>{l}</button>
              ))}
            </div>
            <input className="adm-input" placeholder="Reason (shown to them)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
          </>
        )}
        {state === 'done' && <p style={{ color: '#30c060', fontWeight: 700, margin: '10px 0 0' }}>✓ {msg}</p>}
        {state === 'error' && <p style={{ color: '#ff6b70', margin: '10px 0 0' }}>{msg}</p>}
        <div className="adm-row">
          {state !== 'done' && <button type="button" className={`adm-btn${act.danger ? ' danger' : ''}`} disabled={state === 'busy' || !ready} onClick={submit}>{state === 'busy' ? 'Please wait…' : act.okText}</button>}
          <button type="button" className="adm-btn ghost" onClick={onBack}>{state === 'done' ? 'Done' : 'Cancel'}</button>
        </div>
      </div>
    </>
  );
}
