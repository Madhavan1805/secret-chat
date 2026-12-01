import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BsCheck, BsCheckAll } from 'react-icons/bs';
import { BiStar, BiReply, BiShare, BiCopy, BiBell, BiEdit, BiPin, BiCheckDouble, BiInfoCircle, BiTrash } from 'react-icons/bi';
import MessageMenu from './MessageMenu';
import { Seal } from './ui';
import AudioPlayer from './AudioPlayer';
import MediaViewer, { downloadFile } from './MediaViewer';
import EmojiPicker from './EmojiPicker';
import { DEFAULT_REACTIONS, getCustomReactions, addCustomReaction, removeCustomReaction, getQuickReaction } from './reactions';
import { burstAt, rainAll } from './fx';
import { getPicUrl, formatSize, formatTime } from './config';
import { useBackClose } from './backClose';
import { AlbumCard, eventWhen } from './PlusUI2';
import { LiveCard, GameCard, ChecklistCard } from './PlusUI3';
import { CapsuleLocked, WhisperLocked, TimeLocked, MsgTags, ExpenseCard } from './PlusUI';

const URL_RE = /(https?:\/\/[^\s]+)/g;
const MENTION_RE = /(@[\w.\-]+)/g;
const EDIT_MS = 5 * 60 * 1000;
const LONG_CHARS = 450;          // longer texts are cut short with "Read more"
const LONG_LINES = 10;

export const STICKER_PREFIX = '[STICKER]';
export const GIF_PREFIX = '[GIF]';

const renderText = (text, mentionNames) =>
  (text || '').split(URL_RE).map((part, i) => {
    if (/^https?:\/\//.test(part)) {
      return <a key={i} href={part} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline', wordBreak: 'break-all' }}>{part}</a>;
    }
    return (
      <span key={i}>
        {part.split(MENTION_RE).map((seg, j) => (
          /^@[\w.\-]+$/.test(seg) && mentionNames && mentionNames.has(seg.slice(1).toLowerCase())
            ? <b key={j} style={{ background: 'rgba(255,255,255,0.18)', borderRadius: 6, padding: '0 4px' }}>{seg}</b>
            : <span key={j}>{seg}</span>
        ))}
      </span>
    );
  });

function PollCard({ poll, onVote }) {
  const total = poll.options.reduce((a, o) => a + o.votes, 0) || 0;
  return (
    <div style={{ minWidth: 220 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, marginBottom: 2 }}>{poll.question}</div>
      {poll.event_at && <div style={{ fontSize: 13, marginBottom: 2 }}>📅 {eventWhen(poll.event_at)}{poll.event_place ? ` · 📍 ${poll.event_place}` : ''}</div>}
      <div style={{ fontSize: 11.5, opacity: 0.75, marginBottom: 8 }}>
        {poll.event_at ? `${poll.total_voters} replied` : poll.closed ? 'Poll closed' : (poll.multiple ? 'Choose one or more' : 'Choose one')} · {poll.total_voters} {poll.total_voters === 1 ? 'vote' : 'votes'}
      </div>
      {poll.options.map((o) => {
        const pct = total ? Math.round((o.votes / total) * 100) : 0;
        return (
          <button
            key={o.id} type="button" disabled={poll.closed}
            onClick={(e) => { e.stopPropagation(); if (onVote) onVote(o.id); }}
            style={{
              position: 'relative', overflow: 'hidden', display: 'block', width: '100%', textAlign: 'left', marginBottom: 6, padding: '9px 12px',
              border: o.voted_by_me ? '1.5px solid currentColor' : '1.5px solid rgba(255,255,255,0.22)', borderRadius: 12, background: 'rgba(0,0,0,0.16)', color: 'inherit', fontSize: 14,
            }}
          >
            <span style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${pct}%`, background: 'rgba(255,255,255,0.18)', transition: 'width .35s' }} />
            <span style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span>{o.voted_by_me ? '✓ ' : ''}{o.text}</span>
              <b>{o.votes}</b>
            </span>
            {poll.event_at && o.names && o.names.length > 0 && <span style={{ position: 'relative', display: 'block', fontSize: 11.5, opacity: 0.8, marginTop: 2 }}>{o.names.join(', ')}</span>}
          </button>
        );
      })}
    </div>
  );
}

// the status a reply was sent about: tap it to see that status full screen
function StatusCard({ st, onOpen }) {
  const src = getPicUrl(st.media_file);
  return (
    <button
      type="button"
      aria-label={`Open ${st.owner}'s status`}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
      className="d-flex gap-2 mb-1 p-1 pe-2 align-items-center text-start w-100"
      style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 12, border: 0, borderLeft: '3px solid currentColor', color: 'inherit', cursor: 'pointer' }}
    >
      {src && st.media_type === 'image' && <img src={src} alt="" style={{ width: 46, height: 46, objectFit: 'cover', borderRadius: 8 }} />}
      {src && st.media_type === 'video' && <video src={src} muted playsInline preload="metadata" style={{ width: 46, height: 46, objectFit: 'cover', borderRadius: 8, pointerEvents: 'none' }} />}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11.5, fontWeight: 700 }}>Status · {st.owner}</div>
        <div className="text-truncate" style={{ fontSize: 12, opacity: 0.8, maxWidth: 170 }}>{st.caption || (st.media_type === 'text' ? 'Text status' : 'Photo / video')}</div>
      </div>
    </button>
  );
}

function StatusPeek({ st, onClose }) {
  useBackClose(true, onClose);
  const src = getPicUrl(st.media_file);
  const [gone, setGone] = useState(!src);          // file missing or expired
  return createPortal(
    <div
      role="dialog"
      aria-label={`${st.owner}'s status`}
      onClick={onClose}
      style={{ position: 'fixed', top: 'var(--app-top, 0px)', left: 0, width: '100%', height: 'var(--app-height, 100dvh)', zIndex: 30000, background: '#000', display: 'flex', flexDirection: 'column' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 'calc(var(--safe-top, 0px) + 12px) 14px 10px', color: '#fff', flexShrink: 0 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="text-truncate" style={{ fontWeight: 700, fontSize: 15 }}>{st.owner}'s status</div>
          {st.created_at && <div style={{ fontSize: 12, opacity: 0.65 }}>{formatTime(st.created_at)}</div>}
        </div>
        <button type="button" aria-label="Close status" onClick={onClose} style={{ border: 0, background: 'rgba(255,255,255,0.16)', color: '#fff', width: 38, height: 38, borderRadius: '50%', fontSize: 20, lineHeight: 1 }}>✕</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        {gone ? (
          <div style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', padding: 24 }}>This status is no longer available.</div>
        ) : st.media_type === 'video' ? (
          <video src={src} autoPlay playsInline controls loop onClick={(e) => e.stopPropagation()} onError={() => setGone(true)} style={{ maxWidth: '100%', maxHeight: '100%' }} />
        ) : (
          <img src={src} alt="Status" onError={() => setGone(true)} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        )}
        {!gone && st.caption && (
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 16px calc(env(safe-area-inset-bottom) + 16px)', background: 'linear-gradient(transparent, rgba(0,0,0,0.75))', color: '#fff', textAlign: 'center', fontSize: 15, whiteSpace: 'pre-wrap', wordBreak: 'break-word', pointerEvents: 'none' }}>{st.caption}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function MessageBubbleInner({
  msg, isMe, isGroup, T, replyMsg, highlighted, pinned,
  onReply, onDelete, onReact, onPin, onForward, onEdit, onCopy, onSeenBy, onOpenViewOnce,
  onStar, onInfo, onVote, mentionNames, meId, onRemind, onSettle, onAlbumChanged, onAsk, onBalances, onCapsuleOpened, onRain, onUnlockTime, onShowReactions,
}) {
  const [menu, setMenu] = useState(false);
  const bornAt = useRef(Date.now());                          // reactions that arrive after this pop in
  const [heldChip, setHeldChip] = useState(-1);               // reaction chip being held
  const rainFired = useRef(false);
  const rowRef = useRef(null);
  const [viewer, setViewer] = useState(false);
  const zoomFrom = useRef(null);
  const [bigHeart, setBigHeart] = useState(null);
  const heartTimer = useRef(null);
  const [statusOpen, setStatusOpen] = useState(false);       // tapped the status a reply was about
  const [picker, setPicker] = useState(false);               // "+" -> pick any emoji as a reaction
  const [expanded, setExpanded] = useState(false);         // long text: "Read more"
  useBackClose(menu, () => setMenu(false));
  useBackClose(picker, () => setPicker(false));
  const [custom, setCustom] = useState(getCustomReactions);   // my own saved reactions
  const touch = useRef({ x: 0, y: 0, timer: null, last: 0 });
  const likedAt = useRef(0);
  const rainTimer = useRef(null);

  // ---------------------------------------------------------------- system line
  if (msg.message_type === 'system') {
    return (
      <div id={`msg-${msg.id}`} className="sc-note">{msg.content}</div>
    );
  }

  const content = msg.content || '';
  const isViewOnce = content.startsWith('[VIEW_ONCE]');
  const isLong = content.length > LONG_CHARS || content.split('\n').length > LONG_LINES;
  const isAudio = !!msg.voice_note || msg.message_type === 'audio';
  const isVideo = !!msg.file_url && msg.message_type === 'video';
  const isImage = !!msg.file_url && msg.message_type === 'image';
  const isDoc = !!msg.file_url && msg.message_type === 'document';
  const isLocation = msg.message_type === 'location';
  const isPoll = msg.message_type === 'poll' && !!msg.poll;
  const isExpense = msg.message_type === 'expense' && !!msg.expense;
  const isAlbum = msg.message_type === 'album' && !!msg.album;
  const isLive = msg.message_type === 'live' && !!msg.live;
  const isChecklist = msg.message_type === 'checklist' && !!msg.checklist;
  const isGame = msg.message_type === 'game' && !!msg.game;
  const isSticker = content.startsWith(STICKER_PREFIX);
  const isGif = content.startsWith(GIF_PREFIX);
  const previewText = (isViewOnce || msg.masked) ? 'Private message'
    : (isSticker || isGif) ? 'Sticker'
      : content && msg.message_type === 'text' ? content
        : msg.message_type === 'text' ? '' : (msg.file_name || ({ image: 'Photo', video: 'Video', audio: 'Voice message', document: 'Document', location: 'Location', poll: 'Poll' })[msg.message_type] || '');
  const canEdit = isMe && msg.message_type === 'text' && !isViewOnce && !isSticker && !isGif && !msg.is_screenshot
    && Date.now() - new Date(msg.created_at).getTime() < EDIT_MS;

  const openMenu = () => { if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } } setMenu(true); };

  // ------------------------------------------------ gestures (own refs => no stale state)
  const start = (e) => {
    const t = e.touches[0];
    clearTimeout(touch.current.timer);
    touch.current.x = t.clientX;
    touch.current.y = t.clientY;
    touch.current.timer = setTimeout(openMenu, 550);       // long press
  };
  const bubbleEl = useRef(null);
  const move = (e) => {
    const t = e.touches[0];
    const dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      clearTimeout(touch.current.timer);
    }
    // the bubble follows your finger to the right; a reply arrow appears and pops when you pass the line
    const el = bubbleEl.current, row = rowRef.current;
    if (el && row && dx > 10 && Math.abs(dy) < 30) {
      const d = Math.min(dx * 0.6, 72);
      el.style.transition = 'none'; el.style.transform = `translateX(${d}px)`;
      row.style.setProperty('--sw', String(Math.min(1, d / 40)));
      row.classList.toggle('m-reply-armed', d > 36);
      row.classList.add('m-replying');
    }
  };
  const resetSwipe = () => {
    const el = bubbleEl.current, row = rowRef.current;
    if (el) { el.style.transition = 'transform .3s cubic-bezier(.2,1.25,.4,1)'; el.style.transform = ''; setTimeout(() => { if (el) el.style.transition = ''; }, 320); }
    if (row) { row.classList.remove('m-replying', 'm-reply-armed'); row.style.removeProperty('--sw'); }
  };
  const end = (e) => {
    clearTimeout(touch.current.timer);
    resetSwipe();
    const t = e.changedTouches[0];
    if (t.clientX - touch.current.x > 60 && Math.abs(t.clientY - touch.current.y) < 30) { onReply(msg); return; }
    const still = Math.abs(t.clientX - touch.current.x) < 10 && Math.abs(t.clientY - touch.current.y) < 10;
    if (still && !menu) {                                  // two quick taps = react with my quick reaction
      const now = Date.now();
      if (now - touch.current.last < 320) { touch.current.last = 0; doubleLike(t.clientX, t.clientY); } else touch.current.last = now;
    }
  };

  // double-tap: send my quick reaction (it only adds, never removes) and pop it on screen
  const doubleLike = (x, y) => {
    if (msg.masked || isViewOnce || msg.is_screenshot || Date.now() - likedAt.current < 600) return;
    likedAt.current = Date.now();
    const quick = getQuickReaction();
    burstAt(quick, x, y);
    setBigHeart(quick); clearTimeout(heartTimer.current); heartTimer.current = setTimeout(() => setBigHeart(null), 900);
    if (!msg.reactions || msg.reactions[String(meId)] !== quick) onReact(msg, quick);
  };

  // tap-hold on a reaction: it rains over this screen and over the other person's chat screen too
  const rainFrom = (emoji) => { rainAll(emoji); if (onRain) onRain(msg, emoji); };
  const holdStart = (emoji, i) => { clearTimeout(rainTimer.current); rainFired.current = false; setHeldChip(i); rainTimer.current = setTimeout(() => { rainFired.current = true; setHeldChip(-1); rainFrom(emoji); }, 480); };
  const holdEnd = () => { clearTimeout(rainTimer.current); setHeldChip(-1); };

  // hold an emoji in the menu: react with it (only adds, never removes mine), pop it, and rain it on both screens
  const fireReaction = (emoji, x, y) => {
    setMenu(false);
    burstAt(emoji, x, y, 12);
    if (!msg.reactions || msg.reactions[String(meId)] !== emoji) onReact(msg, emoji);
    rainFrom(emoji);
  };

  // ---------------------------------------------------------------- ticks / seen
  const renderMeta = () => {
    if (!isMe || msg.is_screenshot) return null;
    if (isGroup) {
      const n = (msg.read_by || []).length;
      return n > 0
        ? <span onClick={() => onSeenBy(msg)} style={{ cursor: 'pointer', fontSize: 11 }}> 👁 {n}</span>
        : <BsCheck size={14} />;
    }
    // the tick changes with a little pop: one grey tick -> two grey -> two blue
    if (msg.status === 'read') return <span key="r" className="m-tick read"><BsCheckAll size={15} color="#38bdf8" /></span>;
    if (msg.status === 'delivered') return <span key="d" className="m-tick"><BsCheckAll size={15} /></span>;
    return <span key="s" className="m-tick"><BsCheck size={14} /></span>;
  };

  const act = (fn) => () => { setMenu(false); fn(); };

  return (
    <div
      id={`msg-${msg.id}`}
      ref={rowRef}
      className={`d-flex flex-column ${isMe ? 'align-items-end' : 'align-items-start'} mb-2 position-relative`}
      style={{ transition: 'background .4s', background: highlighted ? 'rgba(250,204,21,0.25)' : 'transparent', borderRadius: 8 }}
    >
      <span className="m-reply-ico" aria-hidden="true">↩</span>
      {bigHeart && <span className="m-bigheart" aria-hidden="true">{bigHeart}</span>}
      {isGroup && !isMe && <small style={{ color: T.accent, fontSize: 11, marginLeft: 6 }}>{msg.sender_name}</small>}

      <div
        ref={bubbleEl}
        className={`sc-bubble ${isMe ? 'mine' : 'theirs'}${isSticker ? ' sticker' : ''} position-relative`}
        onContextMenu={(e) => { e.preventDefault(); openMenu(); }}
        onDoubleClick={(e) => doubleLike(e.clientX, e.clientY)}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
      >
        {pinned && <div style={{ fontSize: 10, opacity: 0.8 }}>📌 Pinned</div>}
        {msg.forwarded && <div style={{ fontSize: 11, opacity: 0.75, fontStyle: 'italic' }}>↪ Forwarded</div>}
        <MsgTags msg={msg} isMe={isMe} />

        {replyMsg && (
          <div className="mb-1 px-2 py-1 rounded" style={{ background: 'rgba(0,0,0,0.18)', borderLeft: `3px solid ${T.accent}`, fontSize: 12 }}>
            <b>{replyMsg.sender_name}</b>
            <div className="text-truncate" style={{ maxWidth: 200 }}>{replyMsg.content || replyMsg.file_name || '📎 Attachment'}</div>
          </div>
        )}

        {msg.masked ? (
          msg.masked === 'capsule' ? <CapsuleLocked msg={msg} onOpened={onCapsuleOpened} />
            : msg.masked === 'timelock' ? <TimeLocked msg={msg} onOpen={onUnlockTime} />
              : <WhisperLocked msg={msg} />
        ) : isViewOnce ? (
          <button
            type="button"
            disabled={isMe}
            onClick={() => !isMe && onOpenViewOnce(msg)}
            className="sc-sealed"
          >
            <Seal size={34} seed={5} />
            {isMe ? 'Sealed photo sent' : 'Tap to break the seal'}
          </button>
        ) : (
          <>
            {isImage && (
              <img
                src={getPicUrl(msg.file_url)} alt="" loading="lazy" decoding="async" onClick={(e) => { zoomFrom.current = e.currentTarget.getBoundingClientRect(); setViewer(true); }}
                style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 10, display: 'block', cursor: 'zoom-in' }}
              />
            )}
            {isVideo && (
              <div className="position-relative" style={{ cursor: 'pointer' }} onClick={() => setViewer(true)}>
                <video src={getPicUrl(msg.file_url)} preload="metadata" playsInline muted style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 10, display: 'block', pointerEvents: 'none' }} />
                <span
                  className="position-absolute top-50 start-50 translate-middle d-flex align-items-center justify-content-center"
                  style={{ width: 46, height: 46, borderRadius: '50%', background: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 20 }}
                >▶</span>
              </div>
            )}
            {isAudio && <AudioPlayer src={getPicUrl(msg.voice_note || msg.file_url)} isMe={isMe} T={T} />}
            {isDoc && (
              <a href={getPicUrl(msg.file_url)} target="_blank" rel="noreferrer"
                 onClick={(e) => { e.preventDefault(); downloadFile(getPicUrl(msg.file_url), msg.file_name); }}
                 className="d-flex align-items-center gap-2 text-decoration-none" style={{ color: 'inherit', minWidth: 180 }}>
                <span style={{ fontSize: 28 }}>📄</span>
                <span className="flex-grow-1" style={{ minWidth: 0 }}>
                  <div className="fw-bold text-truncate" style={{ maxWidth: 170 }}>{msg.file_name || 'Document'}</div>
                  <small style={{ opacity: 0.75 }}>{formatSize(msg.file_size)}</small>
                </span>
                <span>⬇</span>
              </a>
            )}
            {isPoll && <PollCard poll={msg.poll} onVote={onVote} />}
            {isChecklist && <ChecklistCard msg={msg} onChanged={onAlbumChanged} ask={onAsk} />}
            {isLive && <LiveCard msg={msg} meId={meId} onChanged={onAlbumChanged} />}
            {isGame && <GameCard msg={msg} meId={meId} onChanged={onAlbumChanged} ask={onAsk} />}
            {isAlbum && <AlbumCard album={msg.album} onChanged={onAlbumChanged} ask={onAsk} />}
            {isExpense && <ExpenseCard exp={msg.expense} meId={meId} onSettle={onSettle} onBalances={onBalances} />}
            {msg.status_preview && <StatusCard st={msg.status_preview} onOpen={() => setStatusOpen(true)} />}
            {isSticker && <div style={{ fontSize: 76, lineHeight: 1.1 }}>{content.slice(STICKER_PREFIX.length)}</div>}
            {isGif && <img src={content.slice(GIF_PREFIX.length)} alt="GIF" style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 12, display: 'block' }} />}
            {content && !isAudio && !isPoll && !isExpense && !isAlbum && !isLive && !isGame && !isChecklist && !isSticker && !isGif && (() => {
              const clamp = isLong && !isLocation && !expanded;
              return (
                <>
                  <div style={{ whiteSpace: 'pre-wrap', marginTop: isImage || isVideo || isDoc ? 6 : 0, ...(clamp ? { display: '-webkit-box', WebkitLineClamp: LONG_LINES, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : null) }}>
                    {isLocation ? <a href={content} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>📍 Shared location</a> : renderText(content, mentionNames)}
                  </div>
                  {isLong && !isLocation && (
                    <button type="button" onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
                            style={{ display: 'block', marginTop: 4, padding: 0, border: 0, background: 'transparent', color: 'inherit', fontWeight: 700, fontSize: 13.5, textDecoration: 'underline', opacity: 0.9 }}>
                      {expanded ? 'Show less' : 'Read more'}
                    </button>
                  )}
                </>
              );
            })()}
          </>
        )}

        <div className="d-flex justify-content-end align-items-center gap-1" style={{ fontSize: 10, opacity: 0.8, marginTop: 2 }}>
          {msg.is_starred && <BiStar size={12} />}
          {msg.edited_at && <span>edited</span>}
          <span>{formatTime(msg.created_at)}</span>
          {renderMeta()}
          <button type="button" aria-label="Message options" onClick={openMenu} className="btn p-0 border-0" style={{ fontSize: 12, color: 'inherit', lineHeight: 1 }}>⌄</button>
        </div>
      </div>

      {viewer && (isImage || isVideo) && (
        <MediaViewer from={zoomFrom.current} src={getPicUrl(msg.file_url)} type={isVideo ? 'video' : 'image'} name={msg.file_name} onClose={() => setViewer(false)} />
      )}

      {statusOpen && msg.status_preview && <StatusPeek st={msg.status_preview} onClose={() => setStatusOpen(false)} />}

      {picker && createPortal(
        <div
          onClick={() => setPicker(false)}
          style={{ position: 'fixed', top: 'var(--app-top, 0px)', left: 0, width: '100%', height: 'var(--app-height, 100dvh)', zIndex: 30000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 380 }}>
            {custom.length > 0 && (
              <div className="mb-2 p-2" style={{ background: T.light ? '#fff' : (T.raised || '#261C33'), border: `1px solid ${T.accent}`, borderRadius: 14, color: T.light ? '#1f2937' : '#fff' }}>
                <div className="small mb-1" style={{ opacity: 0.7 }}>My reactions (tap ✕ to remove)</div>
                <div className="d-flex flex-wrap gap-2">
                  {custom.map((e) => (
                    <span key={e} className="d-inline-flex align-items-center gap-1 px-2 rounded-pill" style={{ background: 'rgba(128,128,128,0.2)', fontSize: 18 }}>
                      {e}
                      <button type="button" className="btn p-0 border-0" style={{ fontSize: 12, color: 'inherit', lineHeight: 1 }} onClick={() => setCustom(removeCustomReaction(e))}>✕</button>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="text-center small mb-1" style={{ color: '#fff' }}>Pick an emoji. It is saved in your reactions and sent now.</div>
            <EmojiPicker
              T={T}
              onPick={(e) => { setCustom(addCustomReaction(e)); setPicker(false); onReact(msg, e); }}
            />
          </div>
        </div>,
        document.body,
      )}

      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
        <div className="d-flex gap-1 px-2 rounded-pill shadow-sm" style={{ marginTop: -8, fontSize: 13, background: 'var(--raised)', border: '1px solid var(--line)', zIndex: 1, padding: '1px 6px' }}>
          {Object.entries(msg.reactions).map(([uid, e], i) => (
            <span key={`${uid}-${e}`} role="button" aria-label={`Hold to rain ${e}`}
              className={`rx-chip ${heldChip === i ? 'rx-hold' : ''} ${Date.now() - bornAt.current > 1500 ? 'rx-pop' : ''}`}
              style={{ cursor: 'pointer', userSelect: 'none', WebkitTouchCallout: 'none', padding: '2px 1px' }}
              onTouchStart={(ev) => { ev.stopPropagation(); holdStart(e, i); }} onTouchEnd={holdEnd} onTouchMove={holdEnd} onTouchCancel={holdEnd}
              onClick={(ev) => { ev.stopPropagation(); if (!rainFired.current && onShowReactions) onShowReactions(msg); }}
              onMouseDown={() => holdStart(e, i)} onMouseUp={holdEnd} onMouseLeave={holdEnd} onContextMenu={(ev) => { ev.preventDefault(); ev.stopPropagation(); }}>{e}</span>
          ))}
        </div>
      )}

      {menu && (
        <MessageMenu
          targetId={msg.id}
          isMe={isMe}
          preview={previewText}
          showReactions={!isViewOnce && !msg.is_screenshot}
          reactions={[...DEFAULT_REACTIONS, ...custom]}
          mine={msg.reactions ? msg.reactions[String(meId)] : ''}
          onReact={(e) => { setMenu(false); onReact(msg, e); }}
          onFire={fireReaction}
          onMore={() => { setMenu(false); setPicker(true); }}
          onClose={() => setMenu(false)}
          items={[
            { label: 'Reply', icon: <BiReply />, fn: act(() => onReply(msg)), show: true },
            { label: 'Forward', icon: <BiShare />, fn: act(() => onForward(msg)), show: !isViewOnce && !msg.is_screenshot && !isPoll && !isExpense && !isAlbum && !isLive && !isGame && !isChecklist && !msg.masked },
            { label: 'Copy', icon: <BiCopy />, fn: act(() => onCopy(msg)), show: !!content && !isViewOnce && !isPoll && !isExpense && !isAlbum && !isLive && !isGame && !isChecklist && !msg.masked },
            { label: 'Remind us', icon: <BiBell />, fn: act(() => onRemind && onRemind(msg)), show: !!onRemind && !isViewOnce && !msg.masked && !msg.is_screenshot },
            { label: msg.is_starred ? 'Unstar' : 'Star', icon: <BiStar />, fn: act(() => onStar && onStar(msg)), show: !!onStar && !isViewOnce },
            { label: 'Edit', icon: <BiEdit />, fn: act(() => onEdit(msg)), show: canEdit },
            { label: pinned ? 'Unpin' : 'Pin', icon: <BiPin />, fn: act(() => onPin(msg)), show: !isViewOnce },
            { label: 'Seen by', icon: <BiCheckDouble />, fn: act(() => onSeenBy(msg)), show: isMe && isGroup },
            { label: 'Info', icon: <BiInfoCircle />, fn: act(() => onInfo && onInfo(msg)), show: !!onInfo && isMe && !isGroup && !msg.is_screenshot },
            { label: 'Delete', icon: <BiTrash />, fn: act(() => onDelete(msg)), show: true, danger: true },
          ].filter((x) => x.show)}
        />
      )}
    </div>
  );
}


// Typing in the box re-renders the whole chat. A bubble only needs to redraw when its own data changes
// (the handler functions are rebuilt every render, so they are not compared).
const sigCache = new WeakMap();
const sigOf = (o) => {
  if (!o || typeof o !== 'object') return o;
  let v = sigCache.get(o);
  if (v === undefined) { v = JSON.stringify(o); sigCache.set(o, v); }
  return v;
};
const DATA_PROPS = ['isMe', 'isGroup', 'highlighted', 'pinned', 'meId', 'T', 'mentionNames'];
export default React.memo(MessageBubbleInner, (a, b) => {
  if (a.msg !== b.msg && sigOf(a.msg) !== sigOf(b.msg)) return false;
  if (a.replyMsg !== b.replyMsg && sigOf(a.replyMsg) !== sigOf(b.replyMsg)) return false;
  return DATA_PROPS.every((k) => a[k] === b[k] || (typeof a[k] === 'object' && sigOf(a[k]) === sigOf(b[k])));
});
