// More page-level effects, same style as fx.js: draw straight onto the page, clean up after themselves,
// do nothing for people who asked their phone for reduced motion.
//   fireworks()                  rockets of sparks over the whole screen (New Year, Diwali, Pongal)
//   flyEmoji(emoji, rect, el)    a reaction flies from the emoji bar and lands on the message
//   dust(el)                     a message crumbles into dust and blows away; resolves when it is gone
import { burstAt } from './fx';

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const zoomNow = () => { try { const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')); return z > 0 ? z : 1; } catch (e) { return 1; } };
const layer = () => { const el = document.createElement('div'); el.className = 'fx-layer'; document.body.appendChild(el); return el; };
const rand = (a, b) => a + Math.random() * (b - a);
const COLORS = ['#ff4f87', '#ffd84d', '#4f8cff', '#3ddc97', '#a35cff', '#ff8a3d', '#ffffff'];

export function fireworks() {
  if (reduced()) return;
  const z = zoomNow(), box = layer();
  const w = window.innerWidth / z, h = window.innerHeight / z;
  for (let b = 0; b < 5; b += 1) {
    setTimeout(() => {
      const cx = rand(w * 0.15, w * 0.85), cy = rand(h * 0.15, h * 0.5), hue = COLORS[(b * 2) % COLORS.length];
      for (let i = 0; i < 26; i += 1) {
        const s = document.createElement('i');
        s.className = 'fx2-spark';
        s.style.left = `${cx}px`; s.style.top = `${cy}px`;
        s.style.background = i % 3 === 0 ? COLORS[(i + b) % COLORS.length] : hue;
        box.appendChild(s);
        const a = (i / 26) * Math.PI * 2 + rand(-0.12, 0.12), v = rand(60, 120);
        s.animate([
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          { transform: `translate(${Math.cos(a) * v}px, ${Math.sin(a) * v}px) scale(.9)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${Math.cos(a) * v * 1.15}px, ${Math.sin(a) * v * 1.15 + 70}px) scale(.2)`, opacity: 0 },
        ], { duration: 1100, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
      }
    }, b * 260);
  }
  setTimeout(() => box.remove(), 2800);
}

export function flyEmoji(emoji, fromRect, toEl) {
  try {
    if (reduced() || !fromRect || !toEl) return;
    const bub = toEl.querySelector('.sc-bubble') || toEl;
    const to = bub.getBoundingClientRect();
    if (!to.width) return;
    const z = zoomNow();
    const fx = (fromRect.left + fromRect.width / 2) / z, fy = (fromRect.top + fromRect.height / 2) / z;
    const tx = (to.left + Math.min(to.width - 14, 34)) / z, ty = (to.bottom - 4) / z;
    const box = layer();
    const s = document.createElement('span');
    s.textContent = emoji;
    s.style.cssText = 'position:absolute;left:0;top:0;margin:-16px 0 0 -16px;font-size:30px;line-height:1;will-change:transform';
    box.appendChild(s);
    const mx = (fx + tx) / 2, my = Math.min(fy, ty) - 70;
    const a = s.animate([
      { transform: `translate(${fx}px, ${fy}px) scale(1)` },
      { transform: `translate(${mx}px, ${my}px) scale(1.9)`, offset: 0.5 },
      { transform: `translate(${tx}px, ${ty}px) scale(1)` },
    ], { duration: 640, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    a.onfinish = () => { box.remove(); burstAt(emoji, tx * z, ty * z, 5); };
    setTimeout(() => box.remove(), 1500);
  } catch (e) { /* decoration only */ }
}

export function dust(el) {
  return new Promise((resolve) => {
    try {
      if (!el || reduced()) return resolve();
      const b = el.querySelector('.sc-bubble') || el;
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height) return resolve();
      const z = zoomNow(), box = layer();
      const L = r.left / z, T = r.top / z, W = r.width / z, H = r.height / z;
      const color = getComputedStyle(b).backgroundColor;
      const n = Math.max(26, Math.min(80, Math.round((W * H) / 240)));
      for (let i = 0; i < n; i += 1) {
        const p = document.createElement('i');
        const size = rand(4, 9), x = rand(0, W), y = rand(0, H);
        p.style.cssText = `position:absolute;left:${L + x}px;top:${T + y}px;width:${size}px;height:${size}px;border-radius:${Math.random() < 0.5 ? '50%' : '2px'};background:${color && color !== 'rgba(0, 0, 0, 0)' ? color : '#999'};opacity:0;will-change:transform`;
        box.appendChild(p);
        p.animate([
          { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1, filter: 'blur(0px)' },
          { transform: `translate(${rand(50, 150)}px, ${rand(-110, 10)}px) rotate(${rand(-200, 200)}deg) scale(.3)`, opacity: 0, filter: 'blur(2px)' },
        ], { duration: rand(650, 1000), delay: (x / W) * 380, easing: 'cubic-bezier(.3,.1,.5,1)', fill: 'both' });
      }
      b.animate([
        { opacity: 1, filter: 'blur(0px)', transform: 'none' },
        { opacity: 0, filter: 'blur(5px)', transform: 'translateX(16px) scale(.96)' },
      ], { duration: 560, easing: 'ease-in', fill: 'forwards' });
      setTimeout(resolve, 680);
      setTimeout(() => box.remove(), 1700);
    } catch (e) { resolve(); }
  });
}
