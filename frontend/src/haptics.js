// A tiny tick under the finger on every button, on phones that can vibrate. Switch off with:
//   localStorage.setItem('haptics', '0')
let on = true;
try { on = localStorage.getItem('haptics') !== '0'; } catch (e) { /* default on */ }

if (typeof window !== 'undefined' && navigator.vibrate) {
  window.addEventListener('pointerdown', (e) => {
    if (!on || e.pointerType === 'mouse') return;
    const b = e.target && e.target.closest ? e.target.closest('button, .sc-nav-item') : null;
    if (b && !b.disabled && !b.classList.contains('mm-emoji')) { try { navigator.vibrate(6); } catch (err) { /* ignore */ } }
  }, { capture: true, passive: true });
}
