import { flushSync } from 'react-dom';

const reduced = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = null;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; }, true);

// Change the theme with a circle of the new colours that grows from where you tapped.
// Browsers without View Transitions (older WebViews) just switch instantly.
export function themeReveal(apply) {
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc || !doc.startViewTransition || reduced()) { apply(); return; }
  const x = last ? last.x : window.innerWidth / 2, y = last ? last.y : window.innerHeight / 2;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  try {
    const t = doc.startViewTransition(() => { flushSync(apply); });
    t.ready.then(() => {
      doc.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
  } catch (e) { apply(); }
}
