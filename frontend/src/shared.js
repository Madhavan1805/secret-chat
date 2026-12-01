// Shared-element glide: a friend's photo flies from the chat row to the chat header (and back on the way out).
// The two screens never exist together, so the departing screen leaves its photo's position here
// and the arriving screen animates from it. Stale positions (older than 1.5 s) are ignored.
let saved = null;

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };

export function leaveAvatar(key, el) {
  try { if (el && key) saved = { key: String(key).toLowerCase(), rect: rectOf(el), at: Date.now() }; } catch (e) { /* decoration only */ }
}

export function arriveAvatar(key, el) {
  try {
    if (!el || !key || !saved || reduced()) return;
    const s = saved;
    if (s.key !== String(key).toLowerCase() || Date.now() - s.at > 1500) return;
    saved = null;
    const to = rectOf(el);
    if (!to.width || !s.rect.width) return;
    const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')) || 1;
    el.style.position = el.style.position || 'relative';
    el.animate([
      { transformOrigin: 'top left', transform: `translate(${(s.rect.left - to.left) / z}px, ${(s.rect.top - to.top) / z}px) scale(${s.rect.width / to.width})`, zIndex: 50 },
      { transformOrigin: 'top left', transform: 'none', zIndex: 50 },
    ], { duration: 460, easing: 'cubic-bezier(.16,1,.3,1)' });
  } catch (e) { /* decoration only */ }
}
