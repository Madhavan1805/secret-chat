import React from 'react';

// Kandy's avatar: a soft swirling orb. Small on purpose: Home imports it without pulling in the whole chat screen.
export function KandyOrb({ size = 40, active = false }) {
  return (
    <span aria-hidden="true" className={active ? 'm-orb-on' : undefined} style={{ display: 'inline-block', flexShrink: 0, width: size, height: size, borderRadius: '50%', position: 'relative', overflow: 'hidden', background: 'conic-gradient(from 200deg, #4f8cff, #a35cff, #ff6a9a, #ffb15c, #4f8cff)' }}>
      <span style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 35% 28%, rgba(255,255,255,.75), rgba(255,255,255,0) 55%)', filter: 'blur(3px)' }} />
    </span>
  );
}
