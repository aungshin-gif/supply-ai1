const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const activeLights = new WeakMap();

document.addEventListener('click', (event) => {
  if (!motion.matches) return;
  const control = event.target.closest('a[href], button:not(:disabled), summary, label.pricing-stock-toggle');
  if (!control) return;
  const target = control.querySelector('.brand-mark, .keycap, .product-logo') ?? control;
  activeLights.get(target)?.cancel();
  activeLights.set(target, target.animate([
    { filter: 'brightness(1.16) drop-shadow(0 0 6px #f5ae20) drop-shadow(0 0 2px #fffdf4)' },
    { filter: 'none' },
  ], { duration: 340, easing: 'ease-out' }));
}, { capture: true });
