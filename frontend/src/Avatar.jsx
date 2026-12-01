import React from 'react';
import { getPicUrl } from './config';

// ring: undefined | 'new' | 'seen' | 'close'  - one solid ring
//       or { n, seen, close } - WhatsApp style: one arc per status (n arcs, the first `seen` of them already watched)
function SegRing({ size, n, seen, close }) {
  const sw = 3, r = size / 2 - sw / 2 - 0.5, c = size / 2;
  const gap = n > 1 ? Math.min(14, 120 / n) : 0;                 // degrees between arcs
  const span = 360 / n;
  const pt = (deg) => { const a = ((deg - 90) * Math.PI) / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const unseenColor = close ? '#3DDC97' : 'var(--accent)';
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const color = i < seen ? 'rgba(150,150,165,.6)' : unseenColor;
        if (n === 1) return <circle key={i} cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={sw} />;
        const [x1, y1] = pt(i * span + gap / 2);
        const [x2, y2] = pt((i + 1) * span - gap / 2);
        return <path key={i} d={`M${x1} ${y1} A${r} ${r} 0 ${span - gap > 180 ? 1 : 0} 1 ${x2} ${y2}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />;
      })}
    </svg>
  );
}

export default function Avatar({ name, src, size = 40, T, online, emoji, ring }) {
  const pic = getPicUrl(src);
  const seg = ring && typeof ring === 'object';
  const inner = ring ? size - (seg ? 10 : 8) : size;
  const face = pic ? (
    <img src={pic} alt="" loading="lazy" decoding="async" style={{ width: inner, height: inner, borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
  ) : (
    <div
      className="d-flex align-items-center justify-content-center"
      style={{ width: inner, height: inner, borderRadius: '50%', background: T.mine, color: T.mineText, fontSize: inner * 0.42, fontWeight: 700, fontFamily: 'var(--font-display)' }}
    >
      {emoji || (name ? name.charAt(0).toUpperCase() : '?')}
    </div>
  );
  return (
    <div className="position-relative flex-shrink-0" data-avatar="" style={{ width: size, height: size }}>
      {seg ? (
        <>
          <SegRing size={size} n={ring.n} seen={ring.seen} close={ring.close} />
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{face}</div>
        </>
      ) : ring ? <div className={`sc-ring ${ring === 'new' ? '' : ring}`}><div>{face}</div></div> : face}
      {online && (
        <span className="sc-online" style={{ position: 'absolute', right: 0, bottom: 0, width: Math.max(10, size * 0.27), height: Math.max(10, size * 0.27), borderRadius: '50%', background: 'var(--online, #3DDC97)', border: `2px solid ${T.bg}` }} />
      )}
    </div>
  );
}
