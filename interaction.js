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
  const icon = control.querySelector('.brand-mark, .keycap, .product-logo, .hero-logo, .guide-logo');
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

const copyChatGPTHomepage = document.querySelector('#copy-chatgpt-homepage');
if (copyChatGPTHomepage) {
  const homepage = document.querySelector('#chatgpt-homepage');
  const status = document.querySelector('#chatgpt-copy-status');
  copyChatGPTHomepage.hidden = false;
  copyChatGPTHomepage.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(homepage.textContent);
      status.textContent = 'ChatGPT link copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(homepage);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Link selected. Use Copy on your device.';
    }
  });
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted && motion.matches) document.querySelector('main')?.animate([{ opacity: .55 }, { opacity: 1 }], 220);
});

const homeBack = document.querySelector('#home-back');
if (homeBack) {
  const updateBackAvailability = () => { homeBack.disabled = !(window.navigation?.canGoBack ?? (history.length > 1)); };
  homeBack.addEventListener('click', () => {
    if (window.navigation?.canGoBack) window.navigation.back();
    else if (!window.navigation && history.length > 1) history.back();
  });
  window.addEventListener('hashchange', updateBackAvailability);
  window.addEventListener('pageshow', updateBackAvailability);
  updateBackAvailability();
}
