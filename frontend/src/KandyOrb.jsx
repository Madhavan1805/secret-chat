import React from 'react';

// Kandy's avatar: a soft swirling orb. Small on purpose: Home imports it without pulling in the whole chat screen.
const MOODS = {
  thinking: { bg: 'conic-gradient(from 200deg, #38bdf8, #6366f1, #22d3ee, #818cf8, #38bdf8)', cls: 'm-orb-think' },
  happy: { bg: 'conic-gradient(from 200deg, #ff6a9a, #ffb15c, #ffd84d, #ff8bd0, #ff6a9a)', cls: 'm-orb-happy' },
  error: { bg: 'conic-gradient(from 200deg, #ff5a5f, #c0264b, #ff8a65, #e11d48, #ff5a5f)', cls: 'm-orb-err' },
};
const CALM = 'conic-gradient(from 200deg, #4f8cff, #a35cff, #ff6a9a, #ffb15c, #4f8cff)';

// mood: 'thinking' (cool, slow pulse) | 'happy' (pink, hops) | 'error' (red, shakes once) | none (the usual swirl; `active` makes it breathe)
export function KandyOrb({ size = 40, active = false, mood }) {
  const m = MOODS[mood];
  return (
    <span aria-hidden="true" className={m ? m.cls : (active ? 'm-orb-on' : undefined)} style={{ display: 'inline-block', flexShrink: 0, width: size, height: size, borderRadius: '50%', position: 'relative', overflow: 'hidden', background: m ? m.bg : CALM }}>
      <span style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 35% 28%, rgba(255,255,255,.75), rgba(255,255,255,0) 55%)', filter: 'blur(3px)' }} />
    </span>
  );
}
