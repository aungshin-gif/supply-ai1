const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const activePresses = new WeakMap();

function press(target, frames, duration) {
  activePresses.get(target)?.cancel();
  activePresses.set(target, target.animate(frames, { duration, easing: 'ease-out' }));
}

document.addEventListener('click', (event) => {
  if (!motion.matches) return;
  const control = event.target.closest('a[href], button:not(:disabled), summary, label.pricing-stock-toggle');
  if (!control) return;
  const icon = control.querySelector('.brand-mark, .keycap, .product-logo, .hero-logo, .guide-logo, .pricing-logo, .telegram-logo, .pay-logo');
  press(control, [
    { scale: .97, filter: 'brightness(1.08)' },
    { scale: 1.018, offset: .38 },
    { scale: 1, filter: 'none' },
  ], 250);
  if (icon) press(icon, [
    { scale: .94, filter: 'drop-shadow(0 0 6px #f5ae20)' },
    { scale: 1.1, offset: .34 },
    { scale: 1, filter: 'none' },
  ], 300);
}, { capture: true });

document.addEventListener('click', (event) => {
  const back = event.target.closest('a[data-back]');
  if (!back || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!window.navigation?.canGoBack) return;
  event.preventDefault();
  window.navigation.back();
});

const guideLinks = [...document.querySelectorAll('.guide-nav a')];
if (guideLinks.length) {
  const showGuide = () => {
    const current = guideLinks.find(link => link.hash === location.hash) ?? guideLinks[0];
    for (const link of guideLinks) {
      const selected = link === current;
      document.querySelector(link.hash).hidden = !selected;
      if (selected) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };
  for (const link of guideLinks) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.replaceState(history.state, '', link.hash);
      showGuide();
    });
  }
  window.addEventListener('hashchange', showGuide);
  showGuide();
}

for (const button of document.querySelectorAll('[data-copy]')) {
  const link = document.getElementById(button.dataset.copy);
  const status = button.closest('.guide-link').querySelector('.copy-status');
  let reset;
  button.hidden = false;
  button.addEventListener('click', async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(link.textContent);
      button.textContent = 'Copied ✓';
      status.textContent = 'Link copied.';
      status.classList.add('copy-done');
      reset = setTimeout(() => {
        button.textContent = 'Copy link';
        status.textContent = '';
      }, 2000);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(link);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.classList.remove('copy-done');
      status.textContent = 'Link selected. Use Copy on your device.';
    }
  });
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted && motion.matches) document.querySelector('main')?.animate([{ opacity: .55 }, { opacity: 1 }], 220);
});
