// A short burst of confetti. Pure DOM + CSS animation, removes itself, and does nothing for reduced motion.
const COLORS = ['#FF8795', '#E03A50', '#ffb15c', '#4f8cff', '#a35cff', '#3ddc97', '#ffd84d'];
export function confetti(x, y, count = 42) {
  try {
    if (typeof document === 'undefined' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const root = document.createElement('div');
    root.className = 'm-confetti';
    const cx = x == null ? window.innerWidth / 2 : x, cy = y == null ? window.innerHeight * 0.4 : y;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 190;
      p.style.cssText = `left:${cx}px;top:${cy}px;background:${COLORS[i % COLORS.length]};--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v - 90}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 60}ms;${i % 3 === 0 ? 'border-radius:50%;' : ''}`;
      root.appendChild(p);
    }
    document.body.appendChild(root);
    setTimeout(() => root.remove(), 1700);
  } catch (e) { /* decoration only */ }
}
