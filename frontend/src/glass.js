// Frosted-glass top bar: the content scrolls UNDER the header and shows through it, blurred.
// The header stays where it is; the scroller is pulled up behind it by exactly the header's height
// and padded by the same amount, so nothing moves on screen. Returns a cleanup function.
export function glassify(header, scroller) {
  try {
    if (!header || !scroller || typeof ResizeObserver === 'undefined') return () => {};
    if (!(window.CSS && CSS.supports && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')))) return () => {};
    if (Math.abs(scroller.getBoundingClientRect().top - header.getBoundingClientRect().bottom) > 2) return () => {};   // something sits between them: leave the layout alone
    const cs = getComputedStyle(scroller);
    const basePad = parseFloat(cs.paddingTop) || 0, baseMargin = parseFloat(cs.marginTop) || 0;
    const prev = { m: scroller.style.marginTop, p: scroller.style.paddingTop, pos: header.style.position, z: header.style.zIndex };
    header.classList.add('glass-top');
    header.style.position = 'relative'; header.style.zIndex = '6';
    const apply = () => {
      const h = header.offsetHeight;
      if (!h) return;
      scroller.style.marginTop = `${baseMargin - h}px`;
      scroller.style.paddingTop = `${basePad + h}px`;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(header);
    return () => {
      ro.disconnect();
      header.classList.remove('glass-top');
      header.style.position = prev.pos; header.style.zIndex = prev.z;
      scroller.style.marginTop = prev.m; scroller.style.paddingTop = prev.p;
    };
  } catch (e) { return () => {}; }
}
