import React, { useEffect, useRef, useState } from 'react';

// Pull a scrolled-to-top list down and let go to refresh. The Chatzy seal spins while it loads.
export function usePullRefresh(ref, onRefresh, enabled = true) {
  const [pull, setPull] = useState(0);         // 0..1 how far it is pulled
  const [busy, setBusy] = useState(false);
  const cb = useRef(onRefresh); cb.current = onRefresh;
  const st = useRef({ y: 0, x: 0, on: false, d: 0, busy: false });
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return undefined;
    const s = st.current;
    const start = (e) => { s.on = el.scrollTop <= 0 && !s.busy; s.y = e.touches[0].clientY; s.x = e.touches[0].clientX; s.d = 0; };
    const move = (e) => {
      if (!s.on) return;
      const dy = e.touches[0].clientY - s.y, dx = Math.abs(e.touches[0].clientX - s.x);
      if (dy <= 0 || dx > dy || el.scrollTop > 0) { if (s.d) { s.d = 0; setPull(0); } if (dy <= 0) s.on = false; return; }
      s.d = dy; setPull(Math.min(1, dy / 90));
    };
    const end = async () => {
      if (!s.on) return;
      s.on = false;
      if (s.d >= 90 && !s.busy) {
        s.busy = true; setBusy(true); setPull(1);
        try { await cb.current(); } catch (e) { /* ignore */ }
        setTimeout(() => { s.busy = false; setBusy(false); setPull(0); }, 350);
      } else setPull(0);
      s.d = 0;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [ref, enabled]);
  return { pull, busy };
}

export function PullIndicator({ pull, busy }) {
  if (!pull && !busy) return null;
  return (
    <div className={`m-pull${busy ? ' busy' : ''}`} style={{ '--p': pull }} aria-hidden="true">
      <span className="m-pull-seal" />
    </div>
  );
}
