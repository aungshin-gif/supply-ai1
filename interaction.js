const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const activeLights = new WeakMap();

document.addEventListener('click', (event) => {
  if (!motion.matches) return;
  const control = event.target.closest('a[href], button:not(:disabled), summary, label.pricing-stock-toggle');
  if (!control) return;
  const icon = control.querySelector('.brand-mark, .keycap, .product-logo, .hero-logo, .guide-logo');
  const target = icon ?? control;
  activeLights.get(target)?.cancel();
  activeLights.set(target, target.animate([
    { scale: icon ? 0.94 : 1, filter: 'brightness(1.16) drop-shadow(0 0 6px #f5ae20)' },
    { scale: icon ? 1.08 : 1, offset: 0.28 },
    { scale: 1, filter: 'none' },
  ], { duration: 340, easing: 'ease-out' }));
}, { capture: true });
